import "server-only";
import { createHash } from "node:crypto";
import { adminClient } from "./supabase-server";

export const DELETION_GRACE_DAYS = 30;

/**
 * Executes account deletions whose 30-day grace period has passed (called from the maintenance job).
 * Deleting the auth user cascades to the profile, viewer profiles, history, lists, devices, licences and subscriptions.
 * Transactions are kept for accounting but detached (account_id set null); the audit log keeps only a hash of the id.
 */
export async function executeDueDeletions(
  limit = 20,
): Promise<{ deleted: number; failed: number }> {
  const db = adminClient();
  if (!db) return { deleted: 0, failed: 0 };
  const cutoff = new Date(Date.now() - DELETION_GRACE_DAYS * 86_400_000).toISOString();
  const { data: due } = await db
    .from("profiles")
    .select("id")
    .not("deletion_requested_at", "is", null)
    .lte("deletion_requested_at", cutoff)
    .limit(limit);
  let deleted = 0;
  let failed = 0;
  for (const p of due ?? []) {
    // Staff accounts are never deleted automatically (their audit trail and role grants need a human decision).
    const { data: roles } = await db
      .from("user_roles")
      .select("role")
      .eq("user_id", p.id)
      .is("revoked_at", null)
      .limit(1);
    if ((roles ?? []).length > 0) {
      failed += 1;
      continue;
    }
    await db.from("admin_audit_logs").insert({
      actor_id: null,
      action: "account.deleted",
      entity_type: "account",
      entity_id: createHash("sha256").update(p.id).digest("hex").slice(0, 16),
      details: { reason: "grace_period_elapsed" },
    });
    const { error } = await db.auth.admin.deleteUser(p.id);
    if (error) failed += 1;
    else deleted += 1;
  }
  return { deleted, failed };
}
