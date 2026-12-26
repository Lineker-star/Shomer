import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { AgeRating } from "@shomer/core";
import { bearerToken, userClient } from "./supabase-server";

export const PROFILE_COOKIE = "shomer_profile";
export const DEVICE_COOKIE = "shomer_device";

export interface ViewerProfile {
  id: string;
  name: string;
  avatar: string | null;
  isKids: boolean;
  maxAgeRating: AgeRating;
  uiLocale: string;
  audioLocale: string | null;
  subtitleLocale: string | null;
  autoplay: boolean;
  dataSaver: boolean;
  /** Guardian-set daily screen-time cap in minutes (kids profiles); null = no cap. */
  dailyLimitMin: number | null;
}

export interface Session {
  userId: string;
  email: string;
  suspended: boolean;
  deletionRequestedAt: string | null;
}

/** The signed-in user (verified with the auth server, never trusted from the cookie alone). */
export const getSession = cache(async (): Promise<Session | null> => {
  const db = await userClient();
  if (!db) return null;
  const { data } = await db.auth.getUser((await bearerToken()) ?? undefined);
  if (!data.user) return null;
  const { data: p } = await db
    .from("profiles")
    .select("status,deletion_requested_at")
    .eq("id", data.user.id)
    .maybeSingle();
  return {
    userId: data.user.id,
    email: data.user.email ?? "",
    suspended: p?.status === "suspended",
    deletionRequestedAt: p?.deletion_requested_at ?? null,
  };
});

const PROFILE_SELECT =
  "id,name,avatar,is_kids,max_age_rating,ui_locale,audio_locale,subtitle_locale,autoplay,data_saver,daily_limit_min";

type Row = {
  id: string;
  name: string;
  avatar: string | null;
  is_kids: boolean;
  max_age_rating: AgeRating;
  ui_locale: string;
  audio_locale: string | null;
  subtitle_locale: string | null;
  autoplay: boolean;
  data_saver: boolean;
  daily_limit_min: number | null;
};

export const toViewerProfile = (r: Row): ViewerProfile => ({
  id: r.id,
  name: r.name,
  avatar: r.avatar,
  isKids: r.is_kids,
  maxAgeRating: r.max_age_rating,
  uiLocale: r.ui_locale,
  audioLocale: r.audio_locale,
  subtitleLocale: r.subtitle_locale,
  autoplay: r.autoplay,
  dataSaver: r.data_saver,
  dailyLimitMin: r.daily_limit_min,
});

export const listMyProfiles = cache(async (): Promise<ViewerProfile[]> => {
  const session = await getSession();
  const db = await userClient();
  if (!session || !db) return [];
  const { data } = await db
    .from("viewer_profiles")
    .select(PROFILE_SELECT)
    .eq("account_id", session.userId)
    .order("created_at");
  return (data ?? []).map((r) => toViewerProfile(r as Row));
});

/** The selected viewer profile. The cookie is only a pointer: ownership is re-checked against RLS every request. */
export const getActiveProfile = cache(async (): Promise<ViewerProfile | null> => {
  // Native clients send the chosen profile in a header; ownership is still checked against RLS below.
  const id = (await bearerToken())
    ? (await headers()).get("x-shomer-profile")
    : (await cookies()).get(PROFILE_COOKIE)?.value;
  if (!id) return null;
  const profiles = await listMyProfiles();
  return profiles.find((p) => p.id === id) ?? null;
});

export async function requireSession(locale: string, next?: string): Promise<Session> {
  const s = await getSession();
  if (!s) {
    const qs = next ? `?next=${encodeURIComponent(next)}` : "";
    redirect(`/${locale}/sign-in${qs}`);
  }
  return s;
}

/** Requires a signed-in user who has already chosen a profile. */
export async function requireProfile(
  locale: string,
): Promise<{ session: Session; profile: ViewerProfile }> {
  const session = await requireSession(locale);
  const profile = await getActiveProfile();
  if (!profile) redirect(`/${locale}/profiles`);
  return { session, profile };
}

/** Only same-site relative paths are allowed as post-login targets (prevents open redirects). */
export function safeNext(next: string | null | undefined, fallback: string): string {
  // Same-site paths only: no protocol-relative URLs, backslashes or control characters (browsers strip tabs/newlines, so "/\t/host" would become "//host").
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.includes("\\") ||
    // eslint-disable-next-line no-control-regex
    /[\u0000-\u001f\u007f]/.test(next)
  )
    return fallback;
  return next;
}
