import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@shomer/db";
import { getEnv } from "@/env";
import { getSession, type Session } from "../session";
import { userClient } from "../supabase-server";

export type Role = Database["public"]["Enums"]["app_role"];
export const ALL_ROLES: Role[] = [
  "super_admin",
  "content_admin",
  "rights_manager",
  "kids_reviewer",
  "translator",
  "support_agent",
  "finance",
  "analyst",
  "partner",
];
/** Roles that may open /admin at all. `partner` belongs to the Release 2 partner portal. */
export const STAFF_ROLES: Role[] = ALL_ROLES.filter((r) => r !== "partner");

export interface AdminCtx {
  session: Session;
  roles: Role[];
  db: SupabaseClient<Database>;
  has: (...r: Role[]) => boolean;
}

export const getMyRoles = cache(async (): Promise<Role[]> => {
  const session = await getSession();
  const db = await userClient();
  if (!session || !db) return [];
  const { data } = await db
    .from("user_roles")
    .select("role")
    .eq("user_id", session.userId)
    .is("revoked_at", null);
  return (data ?? []).map((r) => r.role);
});

/** Staff sessions must be MFA-verified (aal2) in production (SPEC 16). Returns true when satisfied or not required. */
export async function mfaSatisfied(db: SupabaseClient<Database>): Promise<boolean> {
  if (getEnv().APP_ENV !== "production") return true;
  const { data } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.currentLevel === "aal2";
}

/**
 * The gate for every admin page and action. All decisions are made here, on the server:
 * signed in -> has one of the allowed roles -> MFA satisfied. RLS then enforces the same rules in the database.
 */
export async function requireAdmin(
  locale: string,
  allowed: Role[] = STAFF_ROLES,
  opts: { skipMfa?: boolean } = {},
): Promise<AdminCtx> {
  const session = await getSession();
  if (!session) redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/admin`)}`);
  const db = (await userClient())!;
  const roles = await getMyRoles();
  const permitted = roles.some((r) => allowed.includes(r));
  if (!permitted) redirect(`/${locale}/admin/forbidden`);
  if (!opts.skipMfa && !(await mfaSatisfied(db))) redirect(`/${locale}/admin/security?required=1`);
  return { session, roles, db, has: (...r) => r.some((x) => roles.includes(x)) };
}

/** Which admin modules each role sees (navigation only; every action re-checks on the server). */
export const MODULE_ROLES: Record<string, Role[]> = {
  dashboard: STAFF_ROLES,
  search: STAFF_ROLES,
  upload: ["super_admin", "content_admin"],
  titles: ["super_admin", "content_admin", "rights_manager", "kids_reviewer", "translator"],
  rights: ["super_admin", "rights_manager"],
  kids: ["super_admin", "kids_reviewer"],
  editorial: ["super_admin", "content_admin"],
  plans: ["super_admin", "finance"],
  transactions: ["super_admin", "finance"],
  vouchers: ["super_admin", "finance"],
  promos: ["super_admin", "finance"],
  support: ["super_admin", "support_agent"],
  audit: ["super_admin"],
  settings: ["super_admin"],
  partners: ["super_admin", "content_admin"],
  live: ["super_admin", "content_admin"],
  users: ["super_admin"],
  security: STAFF_ROLES,
};
