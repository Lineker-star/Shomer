// Reports missing/extra keys per locale versus English. Usage: node scripts/i18n-report.mjs [--strict]
// --strict exits 1 if a locale marked "complete" is missing keys.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dir = new URL("../packages/i18n/messages/", import.meta.url);
const flatten = (o, p = "") =>
  Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === "object" ? flatten(v, `${p}${k}.`) : [`${p}${k}`],
  );
const load = (f) => JSON.parse(readFileSync(new URL(f, dir), "utf8"));

const base = new Set(flatten(load("en.json")));
const complete = new Set(["en", "fr"]);
let failed = false;
console.log("locale      keys  missing  extra  status");
for (const f of readdirSync(dir)
  .filter((x) => x.endsWith(".json"))
  .sort()) {
  const code = f.replace(".json", "");
  const keys = new Set(flatten(load(f)));
  const missing = [...base].filter((k) => !keys.has(k));
  const extra = [...keys].filter((k) => !base.has(k));
  const status = complete.has(code) ? "complete" : "draft";
  console.log(
    `${code.padEnd(10)} ${String(keys.size).padStart(5)} ${String(missing.length).padStart(8)} ${String(extra.length).padStart(6)}  ${status}`,
  );
  if (extra.length) failed = true;
  if (complete.has(code) && missing.length) {
    failed = true;
    console.log(`  missing: ${missing.join(", ")}`);
  }
}
if (process.argv.includes("--strict") && failed) process.exit(1);
