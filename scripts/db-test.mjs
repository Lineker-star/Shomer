// Database/RLS tests run with Vitest against the hosted shomer-dev project (NO Docker).
import { spawnSync } from "node:child_process";

const r = spawnSync("pnpm", ["--filter", "@shomer/db", "test:db"], {
  stdio: "inherit",
  shell: true,
});
process.exit(r.status ?? 1);
