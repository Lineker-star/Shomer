"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AGE_RATINGS, isValidPinFormat, isWeakPin } from "@shomer/core";
import { DEFAULT_LOCALE, isLocale, LOCALE_CODES } from "@shomer/i18n";
import { AVATARS } from "../constants";
import { hasPin, setPin, verifyPin } from "../pin-server";
import { rateLimit } from "../ratelimit";
import { getActiveProfile, getSession, listMyProfiles, PROFILE_COOKIE } from "../session";
import { userClient } from "../supabase-server";

const localeOf = (fd: FormData) => {
  const l = String(fd.get("locale") ?? "");
  return isLocale(l) ? l : DEFAULT_LOCALE;
};
const go = (locale: string, path: string, q?: Record<string, string>): never =>
  redirect(`/${locale}${path}${q ? `?${new URLSearchParams(q)}` : ""}`);

async function setActive(profileId: string) {
  (await cookies()).set(PROFILE_COOKIE, profileId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function selectProfileAction(fd: FormData) {
  const locale = localeOf(fd);
  const session = await getSession();
  if (!session) return go(locale, "/sign-in");
  const targetId = String(fd.get("profileId") ?? "");
  const profiles = await listMyProfiles();
  const target = profiles.find((p) => p.id === targetId);
  if (!target) return go(locale, "/profiles");

  // Leaving a Kids profile always needs the parental PIN.
  const active = await getActiveProfile();
  if (active?.isKids && active.id !== target.id)
    return go(locale, "/profiles/unlock", { to: target.id });

  await setActive(target.id);
  return go(locale, target.isKids ? "/explore?type=kids" : "");
}

export async function unlockAction(fd: FormData) {
  const locale = localeOf(fd);
  const session = await getSession();
  if (!session) return go(locale, "/sign-in");
  const toId = String(fd.get("to") ?? "");
  const target = (await listMyProfiles()).find((p) => p.id === toId);
  if (!target) return go(locale, "/profiles");

  const pin = String(fd.get("pin") ?? "");
  const q = (extra: Record<string, string>) => ({ to: toId, ...extra });
  if (!isValidPinFormat(pin)) return go(locale, "/profiles/unlock", q({ error: "invalid" }));
  // Per-profile request limit on top of the database lockout (5 / 15 min, SPEC 14).
  if (!(await rateLimit(`pin:${session.userId}:${toId}`, 12, 15 * 60_000)).ok) {
    return go(locale, "/profiles/unlock", q({ error: "locked", minutes: "15" }));
  }
  const result = await verifyPin(session.userId, pin);
  switch (result.status) {
    case "ok":
      await setActive(target.id);
      return go(locale, target.isKids ? "/explore?type=kids" : "");
    case "no_pin":
      // No PIN exists, so no kids profile can exist either; nothing to unlock.
      await setActive(target.id);
      return go(locale, "");
    case "wrong":
      return go(
        locale,
        "/profiles/unlock",
        q({ error: "wrong", left: String(result.attemptsLeft) }),
      );
    case "now_locked":
    case "locked": {
      const minutes = Math.max(1, Math.ceil((result.retryAt.getTime() - Date.now()) / 60_000));
      return go(locale, "/profiles/unlock", q({ error: "locked", minutes: String(minutes) }));
    }
  }
}

const profileSchema = z.object({
  name: z.string().trim().min(1).max(40),
  avatar: z.enum(AVATARS),
  isKids: z.boolean(),
  maxAge: z.enum(AGE_RATINGS),
  uiLocale: z.enum(LOCALE_CODES as [string, ...string[]]),
  audio: z
    .string()
    .regex(/^[a-zA-Z-]{2,12}$/)
    .nullable(),
  subtitles: z
    .string()
    .regex(/^[a-zA-Z-]{2,12}$/)
    .nullable(),
  autoplay: z.boolean(),
  dataSaver: z.boolean(),
  dailyLimit: z.union([z.literal(null), z.number().int().min(10).max(600)]),
});

const opt = (v: FormDataEntryValue | null) => (typeof v === "string" && v !== "" ? v : null);

export async function saveProfileAction(fd: FormData) {
  const locale = localeOf(fd);
  const session = await getSession();
  if (!session) return go(locale, "/sign-in");
  const id = opt(fd.get("id"));
  const back = (error: string): never =>
    go(locale, id ? `/profiles/${id}` : "/profiles/new", { error });

  // Managing profiles is a parent action: not allowed while a Kids profile is active.
  const active = await getActiveProfile();
  if (active?.isKids) return go(locale, "/profiles/unlock", { to: active.id });

  const parsed = profileSchema.safeParse({
    name: fd.get("name"),
    avatar: fd.get("avatar"),
    isKids: fd.get("isKids") === "on",
    maxAge: fd.get("maxAge"),
    uiLocale: fd.get("uiLocale"),
    audio: opt(fd.get("audio")),
    subtitles: opt(fd.get("subtitles")),
    autoplay: fd.get("autoplay") === "on",
    dataSaver: fd.get("dataSaver") === "on",
    dailyLimit: opt(fd.get("dailyLimit")) === null ? null : Number(fd.get("dailyLimit")),
  });
  if (!parsed.success) return back("generic");
  const v = parsed.data;
  // Kids profiles are capped at 10+ (also enforced by a database constraint).
  const maxAge = v.isKids && !["all", "7", "10"].includes(v.maxAge) ? "10" : v.maxAge;

  const db = await userClient();
  if (!db) return back("generic");
  const existing = id ? (await listMyProfiles()).find((p) => p.id === id) : undefined;
  if (id && !existing) return go(locale, "/profiles");

  // A kids profile needs guardian consent (at creation, or when an adult profile becomes a kids profile).
  const becomesKids = v.isKids && !existing?.isKids;
  if (becomesKids && fd.get("guardian") !== "on") return back("guardian");

  // Loosening a kids profile (turning Kids off or raising its age cap) needs the PIN.
  if (existing?.isKids && (!v.isKids || maxAge !== existing.maxAgeRating)) {
    const pin = String(fd.get("pin") ?? "");
    const r = isValidPinFormat(pin) ? await verifyPin(session.userId, pin) : null;
    if (!r || r.status !== "ok") return back("pin");
  }

  // The first kids profile creates the parental PIN.
  if (v.isKids && !(await hasPin(session.userId))) {
    const pin = String(fd.get("newPin") ?? "");
    if (!isValidPinFormat(pin)) return back("pinInvalid");
    if (isWeakPin(pin)) return back("pinWeak");
    await setPin(session.userId, pin);
  }

  const row = {
    name: v.name,
    avatar: v.avatar,
    is_kids: v.isKids,
    max_age_rating: maxAge,
    ui_locale: v.uiLocale,
    audio_locale: v.audio,
    subtitle_locale: v.subtitles,
    autoplay: v.autoplay,
    data_saver: v.dataSaver,
    daily_limit_min: v.isKids ? v.dailyLimit : null,
    ...(becomesKids ? { guardian_confirmed_at: new Date().toISOString() } : {}),
  };
  if (id) {
    const { error } = await db
      .from("viewer_profiles")
      .update(row)
      .eq("id", id)
      .eq("account_id", session.userId);
    if (error) return back("generic");
  } else {
    const { data, error } = await db
      .from("viewer_profiles")
      .insert({ ...row, account_id: session.userId })
      .select("id")
      .single();
    if (error) return back(/PROFILE_LIMIT/.test(error.message) ? "limit" : "generic");
    // Only the very first profile is auto-selected; a profile a parent adds never switches the session into it.
    if (data && (await listMyProfiles()).length === 1) await setActive(data.id);
  }
  return go(locale, "/profiles/manage", { saved: "1" });
}

export async function deleteProfileAction(fd: FormData) {
  const locale = localeOf(fd);
  const session = await getSession();
  if (!session) return go(locale, "/sign-in");
  const id = String(fd.get("id") ?? "");
  const active = await getActiveProfile();
  if (active?.isKids) return go(locale, "/profiles/unlock", { to: active.id });
  const profiles = await listMyProfiles();
  if (!profiles.some((p) => p.id === id)) return go(locale, "/profiles");
  if (profiles.length <= 1) return go(locale, "/profiles/manage", { error: "last" });
  const db = await userClient();
  await db?.from("viewer_profiles").delete().eq("id", id).eq("account_id", session.userId);
  if (active?.id === id) (await cookies()).delete(PROFILE_COOKIE);
  return go(locale, "/profiles/manage");
}
