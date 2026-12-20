// Placeholder guard. Phase 1 implements the real reset (supabase db reset --linked, or a pg-based script).
// Safety rule: refuse unless the linked project is the shomer-dev project.
import { readFileSync, existsSync } from "node:fs";

const refFile = "supabase/.temp/project-ref";
const expected = process.env.SHOMER_DEV_PROJECT_REF;

if (!expected) {
  console.error("Refusing: set SHOMER_DEV_PROJECT_REF to the shomer-dev project ref.");
  process.exit(1);
}
if (!existsSync(refFile)) {
  console.error("Refusing: project not linked. Run `pnpm supabase link --project-ref <ref>`.");
  process.exit(1);
}
const linked = readFileSync(refFile, "utf8").trim();
if (linked !== expected) {
  console.error("Refusing: linked project is not the shomer-dev project.");
  process.exit(1);
}
console.log("Guard passed. Reset logic is implemented in Phase 1 (nothing to reset yet).");
