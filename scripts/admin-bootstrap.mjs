// One-time bootstrap of the FIRST super_admin. Uses the service-role key locally.
//   pnpm admin:bootstrap --email you@example.com
// Refuses to run if a super_admin already exists. No default credentials anywhere:
// the user must already exist (create it in the Supabase dashboard: Authentication -> Add user, or sign up in the app).
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const envFile = "apps/web/.env.local";
if (existsSync(envFile)) process.loadEnvFile(envFile);

function fail(msg) {
  console.error(`admin:bootstrap refused: ${msg}`);
  process.exit(1);
}

const idx = process.argv.indexOf("--email");
const email = idx >= 0 ? process.argv[idx + 1]?.trim().toLowerCase() : undefined;
if (!email || !email.includes("@")) fail("usage: pnpm admin:bootstrap --email you@example.com");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key)
  fail(
    "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in apps/web/.env.local.",
  );

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const existing = await db
  .from("user_roles")
  .select("id")
  .eq("role", "super_admin")
  .is("revoked_at", null)
  .limit(1);
if (existing.error) fail(`cannot read user_roles: ${existing.error.message}`);
if (existing.data.length > 0)
  fail("a super_admin already exists. Roles are managed by existing super_admins.");

let user;
for (let page = 1; !user; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
  if (error) fail(`cannot list users: ${error.message}`);
  user = data.users.find((u) => u.email?.toLowerCase() === email);
  if (data.users.length < 200) break;
}
if (!user)
  fail(
    `no user with email ${email}. Create the user first (Supabase dashboard -> Authentication -> Add user).`,
  );

const grant = await db.from("user_roles").insert({ user_id: user.id, role: "super_admin" });
if (grant.error) fail(`could not grant role: ${grant.error.message}`);
await db.from("admin_audit_logs").insert({
  action: "admin.bootstrap",
  entity_type: "user",
  entity_id: user.id,
  details: { via: "scripts/admin-bootstrap.mjs" },
});
console.log(`${email} is now super_admin. Enable MFA for this account before going to production.`);
