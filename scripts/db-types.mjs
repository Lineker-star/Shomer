// Generate TypeScript types from the hosted (linked) project (NO Docker) into packages/db.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const r = spawnSync(
  "pnpm",
  ["--silent", "supabase", "gen", "types", "typescript", "--remote", "--schema", "public"],
  {
    encoding: "utf8",
    shell: true,
    maxBuffer: 64 * 1024 * 1024,
  },
);
if (r.status !== 0 || !r.stdout.includes("export type Database")) {
  console.error(r.stderr || r.stdout);
  console.error("db:types failed; the existing types file was left untouched.");
  process.exit(1);
}
const start = r.stdout.indexOf("export type Json");
writeFileSync("packages/db/src/database.types.ts", r.stdout.slice(start >= 0 ? start : 0));
console.log("Wrote packages/db/src/database.types.ts");
