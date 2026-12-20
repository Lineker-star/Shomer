import "server-only";
import { cookies, headers } from "next/headers";
import { DEVICE_COOKIE } from "../session";
import { adminClient } from "../supabase-server";

function describeDevice(ua: string): string {
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad/.test(ua)
        ? "iOS"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "Unknown";
  const br = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  return `${br} · ${os}`;
}

/** Records (or refreshes) this browser as a device and ensures the one-time welcome notification exists. */
export async function registerDevice(accountId: string): Promise<void> {
  const db = adminClient();
  if (!db) return;
  const store = await cookies();
  const existing = store.get(DEVICE_COOKIE)?.value;
  if (existing) {
    const { data } = await db
      .from("devices")
      .update({ last_seen_at: new Date().toISOString(), revoked_at: null })
      .eq("id", existing)
      .eq("account_id", accountId)
      .select("id");
    if (data && data.length > 0) return;
  }
  const ua = (await headers()).get("user-agent") ?? "";
  const { data } = await db
    .from("devices")
    .insert({ account_id: accountId, platform: "web", name: describeDevice(ua).slice(0, 60) })
    .select("id")
    .single();
  if (data) {
    store.set(DEVICE_COOKIE, data.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  await db.from("notifications").upsert(
    {
      account_id: accountId,
      category: "account",
      payload: { key: "welcome" },
      dedupe_key: "welcome",
    },
    { onConflict: "account_id,dedupe_key", ignoreDuplicates: true },
  );
}
