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

/** Called by the scheduler (GitHub Actions / Cloudflare cron) with `Authorization: Bearer $CRON_SECRET`. */
export async function POST(req: NextRequest) {
  const secret = getEnv().CRON_SECRET;
  if (!secret) return apiError(503, "UNCONFIGURED");
  const given = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer /, ""));
  const want = Buffer.from(secret);
  if (given.length !== want.length || !timingSafeEqual(given, want))
    return apiError(401, "UNAUTHENTICATED");
  const db = adminClient();
  if (!db) return apiError(503, "UNCONFIGURED");
  const reconcile = await reconcilePending();
  const { data } = await db.rpc("billing_maintenance", { p_grace_days: GRACE_DAYS_DEFAULT });
  const { data: seatsSynced } = await db.rpc("sync_group_seats");
  const liveReminders = await queueLiveReminders();
  const deletions = await executeDueDeletions();
  const pushed = await pushPendingNotifications();
  return apiOk({ reconcile, subscriptions: data, seatsSynced, liveReminders, deletions, pushed });
}
