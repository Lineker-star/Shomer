"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { PREF_CATEGORIES } from "../constants";
import { getSession } from "../session";
import { userClient } from "../supabase-server";

const localeOf = (fd: FormData) => {
  const l = String(fd.get("locale") ?? "");
  return isLocale(l) ? l : DEFAULT_LOCALE;
};
const go = (locale: string, path: string, q?: Record<string, string>): never =>
  redirect(`/${locale}${path}${q ? `?${new URLSearchParams(q)}` : ""}`);

// Security/account notices cannot be switched off entirely: the in-app inbox stays on for them.
const ALWAYS_IN_APP = new Set(["account", "billing"]);

export async function changePasswordAction(fd: FormData) {
  const locale = localeOf(fd);
  if (!(await getSession())) return go(locale, "/sign-in");
  const p = z.string().min(10).max(128).safeParse(fd.get("password"));
  if (!p.success) return go(locale, "/account", { error: "weak" });
  const db = await userClient();
  const { error } = await db!.auth.updateUser({ password: p.data });
  return go(locale, "/account", error ? { error: "generic" } : { password: "1" });
}

/** Unblocks everyone this account blocked in the community. */
export async function clearBlocksAction(fd: FormData) {
  const locale = localeOf(fd);
  if (!(await getSession())) return go(locale, "/sign-in");
  const { error } = await (await userClient())!.rpc("clear_my_blocks");
  return go(locale, "/account", error ? { error: "generic" } : { saved: "1" });
}

export async function signOutOthersAction(fd: FormData) {
  const locale = localeOf(fd);
  if (!(await getSession())) return go(locale, "/sign-in");
  const db = await userClient();
  await db!.auth.signOut({ scope: "others" });
  return go(locale, "/account", { others: "1" });
}

export async function revokeDeviceAction(fd: FormData) {
  const locale = localeOf(fd);
  const session = await getSession();
  if (!session) return go(locale, "/sign-in");
  const id = z.uuid().safeParse(fd.get("id"));
  if (id.success) {
    const db = await userClient();
    await db!.from("devices").delete().eq("id", id.data).eq("account_id", session.userId);
  }
  return go(locale, "/account");
}

export async function savePrefsAction(fd: FormData) {
  const locale = localeOf(fd);
  const session = await getSession();
  if (!session) return go(locale, "/sign-in");
  const db = await userClient();
  const hour = (k: string) => {
    const raw = fd.get(k);
    if (raw === null || raw === "") return null;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 && n <= 23 ? n : null;
  };
  let qStart = hour("quietStart");
  let qEnd = hour("quietEnd");
  if (qStart === null || qEnd === null || qStart === qEnd) {
    qStart = null;
    qEnd = null;
  }
  const tz = String(fd.get("timezone") ?? "");
  const validTz = (() => {
    if (!tz || tz.length > 64) return null;
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return tz;
    } catch {
      return null;
    }
  })();
  if (validTz) await db!.from("profiles").update({ timezone: validTz }).eq("id", session.userId);
  const rows = PREF_CATEGORIES.map((c) => ({
    account_id: session.userId,
    category: c,
    in_app: ALWAYS_IN_APP.has(c) || fd.get(`${c}.inApp`) === "on",
    email: fd.get(`${c}.email`) === "on",
    push: fd.get(`${c}.push`) === "on",
    quiet_hours_start: qStart,
    quiet_hours_end: qEnd,
  }));
  await db!.from("notification_prefs").upsert(rows, { onConflict: "account_id,category" });
  return go(locale, "/account", { prefs: "1" });
}

export async function requestDeletionAction(fd: FormData) {
  const locale = localeOf(fd);
  const session = await getSession();
  if (!session) return go(locale, "/sign-in");
  const db = await userClient();
  await db!
    .from("profiles")
    .update({ deletion_requested_at: new Date().toISOString() })
    .eq("id", session.userId);
  return go(locale, "/account");
}

export async function cancelDeletionAction(fd: FormData) {
  const locale = localeOf(fd);
  const session = await getSession();
  if (!session) return go(locale, "/sign-in");
  const db = await userClient();
  await db!.from("profiles").update({ deletion_requested_at: null }).eq("id", session.userId);
  return go(locale, "/account", { cancelled: "1" });
}

export async function markAllReadAction(fd: FormData) {
  const locale = localeOf(fd);
  const session = await getSession();
  if (!session) return go(locale, "/sign-in");
  const db = await userClient();
  await db!
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("account_id", session.userId)
    .is("read_at", null);
  return go(locale, "/notifications");
}
