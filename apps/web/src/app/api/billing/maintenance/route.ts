import type { NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { GRACE_DAYS_DEFAULT } from "@shomer/core";
import { getEnv } from "@/env";
import { apiError, apiOk } from "@/lib/api";
import { executeDueDeletions } from "@/lib/account-deletion";
import { reconcilePending } from "@/lib/billing";
import { adminClient } from "@/lib/supabase-server";
import { queueLiveReminders } from "@/lib/live";
import { pushPendingNotifications } from "@/lib/webpush";

export const maxDuration = 60;

function secretMatches(header: string | null): boolean {
  const secret = getEnv().CRON_SECRET;
  if (!secret || !header) return false;
  const given = Buffer.from(header.replace(/^Bearer /, ""));
  const want = Buffer.from(secret);
  return given.length === want.length && timingSafeEqual(given, want);
}

/**
 * Scheduled jobs. Called every 5 minutes by the database with a single-use `X-Cron-Ticket` (see the
 * app_maintenance_schedule migration), and by GitHub Actions as a fallback with `Authorization: Bearer $CRON_SECRET`.
 */
export async function POST(req: NextRequest) {
  const db = adminClient();
  if (!db) return apiError(503, "UNCONFIGURED");
  if (!secretMatches(req.headers.get("authorization"))) {
    const ticket = req.headers.get("x-cron-ticket") ?? "";
    if (!/^[0-9a-f]{64}$/.test(ticket)) return apiError(401, "UNAUTHENTICATED");
    const { data: valid } = await db.rpc("use_cron_ticket", { p_token: ticket });
    if (!valid) return apiError(401, "UNAUTHENTICATED");
  }
  const reconcile = await reconcilePending();
  const { data } = await db.rpc("billing_maintenance", { p_grace_days: GRACE_DAYS_DEFAULT });
  const { data: seatsSynced } = await db.rpc("sync_group_seats");
  const liveReminders = await queueLiveReminders();
  const deletions = await executeDueDeletions();
  // Storage discards unfinished uploads after a week, so an asset still waiting by then can never complete.
  await db
    .from("video_assets")
    .update({ status: "failed", error: "upload was never finished" })
    .eq("status", "awaiting_upload")
    .lt("created_at", new Date(Date.now() - 7 * 86_400_000).toISOString());
  const pushed = await pushPendingNotifications();
  return apiOk({ reconcile, subscriptions: data, seatsSynced, liveReminders, deletions, pushed });
}
