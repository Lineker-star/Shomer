// Rebuild the hosted shomer-dev database from migrations + seed (NO Docker).
// SAFETY: refuses unless the linked project ref equals SHOMER_DEV_PROJECT_REF (apps/web/.env.local or the environment).
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const envFile = "apps/web/.env.local";
if (existsSync(envFile)) process.loadEnvFile(envFile);

const expected = process.env.SHOMER_DEV_PROJECT_REF;
const refFile = "supabase/.temp/project-ref";

function refuse(msg) {
  console.error(`db:reset:dev refused: ${msg}`);
  process.exit(1);
}

if (!expected)
  refuse("set SHOMER_DEV_PROJECT_REF (the shomer-dev project ref) in apps/web/.env.local.");
if (!existsSync(refFile)) refuse("project not linked. Run: pnpm supabase link --project-ref <ref>");
const linked = readFileSync(refFile, "utf8").trim();
if (linked !== expected) refuse("the linked Supabase project is not the shomer-dev project.");
if ((process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").indexOf(expected) === -1) {
  refuse("NEXT_PUBLIC_SUPABASE_URL does not match SHOMER_DEV_PROJECT_REF.");
}

console.log(`Resetting hosted dev project ${expected} (migrations + seed)...`);
const r = spawnSync("pnpm", ["supabase", "db", "reset", "--remote", "--yes"], {
  stdio: "inherit",
  shell: true,
});
process.exit(r.status ?? 1);
