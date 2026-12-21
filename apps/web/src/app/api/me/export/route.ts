import { NextResponse, type NextRequest } from "next/server";
import { rateLimit } from "@/lib/ratelimit";
import { getSession } from "@/lib/session";
import { adminClient, userClient } from "@/lib/supabase-server";

/**
 * Personal data export (GDPR-style access request). POST only, same-origin only (CSRF), signed-in only.
 * Reads with the service role strictly scoped to the authenticated user id; never includes the PIN hash or push tokens.
 */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.headers.get("host")) {
    return NextResponse.json(
      { error: { code: "BAD_ORIGIN", message: "Cross-origin request refused." } },
      { status: 403 },
    );
  }
  const session = await getSession();
  const user = await userClient();
  const db = adminClient();
  if (!session || !user || !db) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Sign in first." } },
      { status: 401 },
    );
  }
  const id = session.userId;
  if (!(await rateLimit(`dataexport:${id}`, 5, 60 * 60_000)).ok)
    return NextResponse.json(
      { error: { code: "RATE_LIMITED", message: "Too many requests. Try again later." } },
      { status: 429 },
    );
  const { data: vps } = await db.from("viewer_profiles").select("*").eq("account_id", id);
  const profileIds = (vps ?? []).map((p) => p.id);
  const [account, list, history, progress, notifications, prefs, devices] = await Promise.all([
    db.from("profiles").select("*").eq("id", id).maybeSingle(),
    db.from("list_items").select("*").in("profile_id", profileIds),
    db.from("watch_history").select("*").in("profile_id", profileIds),
    db.from("watch_progress").select("*").in("profile_id", profileIds),
    db.from("notifications").select("*").eq("account_id", id),
    db.from("notification_prefs").select("*").eq("account_id", id),
    db.from("devices").select("id,platform,name,last_seen_at,created_at").eq("account_id", id),
  ]);
  const body = {
    exportedAt: new Date().toISOString(),
    email: session.email,
    account: account.data,
    viewerProfiles: vps,
    myList: list.data,
    watchHistory: history.data,
    watchProgress: progress.data,
    notifications: notifications.data,
    notificationPreferences: prefs.data,
    devices: devices.data,
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="shomer-data-export.json"',
      "cache-control": "no-store",
    },
  });
}
