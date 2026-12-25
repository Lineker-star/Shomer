import "server-only";
import type * as webpushTypes from "web-push";
import { hourInZone, isQuietHour } from "@shomer/core";
import { DEFAULT_LOCALE, isLocale, rawMessages } from "@shomer/i18n";
import { adminClient } from "./supabase-server";

export interface PushPayload {
  title: string;
  body: string;
  /** Same-origin path opened on click. */
  url?: string;
  tag?: string;
}

type WebPushLib = typeof webpushTypes;

/** web-push is CommonJS: take module.exports whether the bundler exposes it as default or as the namespace. */
async function loadWebPush() {
  const m = (await import("web-push")) as unknown as WebPushLib & { default?: WebPushLib };
  return typeof m.default?.sendNotification === "function" ? m.default : m;
}

export const pushConfigured = () =>
  Boolean(process.env.WEB_PUSH_VAPID_PUBLIC_KEY && process.env.WEB_PUSH_VAPID_PRIVATE_KEY);

/**
 * Pushes to the Shomerr Android/iOS app through Expo's push service (tokens are stored per registered device).
 * Never throws. Returns how many messages Expo accepted.
 */
async function sendExpoPush(accountId: string, payload: PushPayload): Promise<number> {
  const db = adminClient();
  if (!db) return 0;
  const { data: devices } = await db
    .from("devices")
    .select("id,push_token")
    .eq("account_id", accountId)
    .is("revoked_at", null)
    .not("push_token", "is", null);
  const list = (devices ?? []).filter((d) => d.push_token?.startsWith("ExponentPushToken"));
  if (list.length === 0) return 0;
  try {
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(
        list.map((d) => ({
          to: d.push_token,
          title: payload.title,
          body: payload.body,
          sound: "default",
          channelId: "default",
          data: { url: payload.url?.startsWith("/") ? payload.url : "/" },
        })),
      ),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return 0;
    const json = (await res.json()) as {
      data?: { status?: string; details?: { error?: string } }[];
    };
    let ok = 0;
    for (const [i, r] of (json.data ?? []).entries()) {
      if (r.status === "ok") ok += 1;
      else if (r.details?.error === "DeviceNotRegistered" && list[i])
        await db.from("devices").update({ push_token: null }).eq("id", list[i].id);
    }
    return ok;
  } catch {
    return 0;
  }
}

/**
 * Sends a Web Push message to every browser the account subscribed. Dead subscriptions (404/410) are removed.
 * Never throws: push is optional and must not break the caller. Returns how many deliveries were accepted.
 */
export async function sendPushToAccount(accountId: string, payload: PushPayload): Promise<number> {
  const web = await sendWebPush(accountId, payload);
  return web + (await sendExpoPush(accountId, payload));
}

async function sendWebPush(accountId: string, payload: PushPayload): Promise<number> {
  const pub = process.env.WEB_PUSH_VAPID_PUBLIC_KEY;
  const priv = process.env.WEB_PUSH_VAPID_PRIVATE_KEY;
  const db = adminClient();
  if (!pub || !priv || !db) return 0;
  const subject =
    process.env.WEB_PUSH_VAPID_SUBJECT ??
    `mailto:${process.env.EMAIL_FROM ?? "support@example.com"}`;
  const { data: subs } = await db
    .from("push_subscriptions")
    .select("id,endpoint,p256dh,auth")
    .eq("account_id", accountId);
  let ok = 0;
  const webpush = await loadWebPush();
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ ...payload, url: payload.url?.startsWith("/") ? payload.url : "/" }),
        { vapidDetails: { subject, publicKey: pub, privateKey: priv }, TTL: 3600 },
      );
      ok += 1;
      await db
        .from("push_subscriptions")
        .update({ last_success_at: new Date().toISOString() })
        .eq("id", s.id);
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410)
        await db.from("push_subscriptions").delete().eq("id", s.id);
    }
  }
  return ok;
}

/**
 * Pushes recent unsent billing/account notifications (renewal reminders) to subscribed browsers, in the account's language.
 * Called from the maintenance job; marks `delivery.push` so a notification is pushed once.
 */
export async function pushPendingNotifications(): Promise<number> {
  const db = adminClient();
  if (!db) return 0;
  const since = new Date(Date.now() - 6 * 3_600_000).toISOString();
  const { data: rows } = await db
    .from("notifications")
    .select("id,account_id,category,payload,delivery")
    .in("category", ["billing", "account", "announcements"])
    .gte("created_at", since)
    .is("read_at", null)
    .limit(200);
  let sent = 0;
  for (const n of rows ?? []) {
    const delivery = (n.delivery ?? {}) as Record<string, unknown>;
    if (delivery.push) continue;
    const key = (n.payload as { key?: string } | null)?.key;
    if (!key) continue;
    const { data: prefs } = await db
      .from("notification_prefs")
      .select("push,quiet_hours_start,quiet_hours_end")
      .eq("account_id", n.account_id)
      .eq("category", n.category)
      .maybeSingle();
    if (prefs && prefs.push === false) continue;
    if (prefs && prefs.quiet_hours_start != null) {
      const { data: acct } = await db
        .from("profiles")
        .select("timezone")
        .eq("id", n.account_id)
        .maybeSingle();
      if (
        isQuietHour(
          hourInZone(new Date(), acct?.timezone),
          prefs.quiet_hours_start,
          prefs.quiet_hours_end,
        )
      ) {
        continue; // held back: sent on a later run while still unread and recent
      }
    }
    const { data: prof } = await db
      .from("viewer_profiles")
      .select("ui_locale,is_kids")
      .eq("account_id", n.account_id)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    const locale = prof && isLocale(prof.ui_locale) ? prof.ui_locale : DEFAULT_LOCALE;
    const msgs = rawMessages(locale) as { Notifications?: { messages?: Record<string, string> } };
    const raw = msgs.Notifications?.messages?.[key];
    if (!raw) continue;
    const params = (n.payload ?? {}) as { name?: string; slug?: string };
    const text = raw.replace("{title}", params.name ?? "");
    const ok = await sendPushToAccount(n.account_id, {
      title: "Shomerr",
      body: text,
      url: params.slug ? `/${locale}/title/${params.slug}` : `/${locale}/notifications`,
      tag: n.id,
    });
    await db
      .from("notifications")
      .update({ delivery: { ...delivery, push: new Date().toISOString() } })
      .eq("id", n.id);
    sent += ok;
  }
  return sent;
}
