"use server";
import { redirect } from "next/navigation";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { getActiveProfile, getSession } from "../session";
import { publicClient } from "../supabase";
import { userClient } from "../supabase-server";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const UUID = /^[0-9a-f-]{36}$/i;

async function ctx(fd: FormData, back: (locale: string) => string) {
  const l = String(fd.get("locale") ?? "");
  const locale = isLocale(l) ? l : DEFAULT_LOCALE;
  const to = back(locale);
  if (!(await getSession())) redirect(`/${locale}/sign-in?next=${encodeURIComponent(to)}`);
  const profile = await getActiveProfile();
  if (!profile) redirect(`/${locale}/profiles`);
  const db = await userClient();
  if (!db) redirect(to);
  return { locale, to, profile, db };
}

/** Follow / unfollow an artist for the active profile (RLS: only own profile rows). */
export async function toggleFollowAction(fd: FormData) {
  const slug = String(fd.get("slug") ?? "");
  const { to, profile, db } = await ctx(fd, (l) => `/${l}/artist/${SLUG.test(slug) ? slug : ""}`);
  if (!SLUG.test(slug)) redirect(to);
  const { data: a } = (await publicClient()
    ?.from("artists")
    .select("id")
    .eq("slug", slug)
    .maybeSingle()) ?? { data: null };
  if (a) {
    if (fd.get("intent") === "unfollow")
      await db.from("follows").delete().eq("profile_id", profile.id).eq("artist_id", a.id);
    else {
      // Uniqueness is a partial index, which upsert cannot target: check first (a race just hits the unique index).
      const { data: have } = await db
        .from("follows")
        .select("profile_id")
        .eq("profile_id", profile.id)
        .eq("artist_id", a.id)
        .maybeSingle();
      if (!have) await db.from("follows").insert({ profile_id: profile.id, artist_id: a.id });
    }
  }
  redirect(to);
}

/** Follow / unfollow a series for the active profile (new-episode rail). */
export async function toggleFollowSeriesAction(fd: FormData) {
  const slug = String(fd.get("slug") ?? "");
  const { to, profile, db } = await ctx(fd, (l) => `/${l}/title/${SLUG.test(slug) ? slug : ""}`);
  if (!SLUG.test(slug) || profile.isKids) redirect(to);
  const { data: t } = (await publicClient()
    ?.from("titles")
    .select("id,type")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle()) ?? { data: null };
  if (t && (t.type === "series" || t.type === "kids_series")) {
    if (fd.get("intent") === "unfollow")
      await db.from("follows").delete().eq("profile_id", profile.id).eq("series_title_id", t.id);
    else {
      const { data: have } = await db
        .from("follows")
        .select("profile_id")
        .eq("profile_id", profile.id)
        .eq("series_title_id", t.id)
        .maybeSingle();
      if (!have) await db.from("follows").insert({ profile_id: profile.id, series_title_id: t.id });
    }
  }
  redirect(to);
}

export async function createPlaylistAction(fd: FormData) {
  const { locale, db } = await ctx(fd, (l) => `/${l}/playlists`);
  const session = await getSession();
  const name = String(fd.get("name") ?? "")
    .trim()
    .slice(0, 80);
  if (name.length === 0) redirect(`/${locale}/playlists?err=name`);
  const { data, error } = await db
    .from("playlists")
    .insert({ account_id: session!.userId, name })
    .select("id")
    .single();
  if (error || !data) redirect(`/${locale}/playlists?err=failed`);
  redirect(`/${locale}/playlists/${data.id}`);
}

export async function deletePlaylistAction(fd: FormData) {
  const id = String(fd.get("id") ?? "");
  const { locale, db } = await ctx(fd, (l) => `/${l}/playlists`);
  if (UUID.test(id)) await db.from("playlists").delete().eq("id", id);
  redirect(`/${locale}/playlists`);
}

/** Add a music video (or any title) to one of the account's playlists; the playlist must belong to the caller (RLS). */
export async function addToPlaylistAction(fd: FormData) {
  const slug = String(fd.get("slug") ?? "");
  const playlistId = String(fd.get("playlistId") ?? "");
  const { to, db } = await ctx(fd, (l) => `/${l}/title/${SLUG.test(slug) ? slug : ""}`);
  if (!SLUG.test(slug) || !UUID.test(playlistId)) redirect(to);
  const { data: t } = (await publicClient()
    ?.from("titles")
    .select("id")
    .eq("slug", slug)
    .maybeSingle()) ?? { data: null };
  const { data: mine } = await db.from("playlists").select("id").eq("id", playlistId).maybeSingle();
  if (t && mine) {
    const { data: last } = await db
      .from("playlist_items")
      .select("position")
      .eq("playlist_id", playlistId)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();
    await db
      .from("playlist_items")
      .upsert(
        { playlist_id: playlistId, title_id: t.id, position: (last?.position ?? -1) + 1 },
        { onConflict: "playlist_id,title_id", ignoreDuplicates: true },
      );
  }
  redirect(`${to}?ok=playlist`);
}

export async function removeFromPlaylistAction(fd: FormData) {
  const id = String(fd.get("playlistId") ?? "");
  const slug = String(fd.get("slug") ?? "");
  const { to, db } = await ctx(fd, (l) => `/${l}/playlists/${UUID.test(id) ? id : ""}`);
  const { data: t } = (await publicClient()
    ?.from("titles")
    .select("id")
    .eq("slug", slug)
    .maybeSingle()) ?? { data: null };
  if (t && UUID.test(id))
    await db.from("playlist_items").delete().eq("playlist_id", id).eq("title_id", t.id);
  redirect(to);
}

/** "Reset recommendations": clears this profile's watch history, which is the only input to history-based rails. */
export async function resetRecommendationsAction(fd: FormData) {
  const { locale, profile, db } = await ctx(fd, (l) => `/${l}/account`);
  await db.from("watch_history").delete().eq("profile_id", profile.id);
  redirect(`/${locale}/account?ok=recs`);
}

/** Remind me / stop reminding me about a live event (RLS: only the account's own rows). */
export async function toggleLiveReminderAction(fd: FormData) {
  const slug = String(fd.get("slug") ?? "");
  const { to, db } = await ctx(fd, (l) => `/${l}/live/${SLUG.test(slug) ? slug : ""}`);
  const session = await getSession();
  if (!SLUG.test(slug) || !session) redirect(to);
  const { data: ev } = await db.from("live_events").select("id").eq("slug", slug).maybeSingle();
  if (ev) {
    if (fd.get("intent") === "off")
      await db
        .from("live_event_reminders")
        .delete()
        .eq("event_id", ev.id)
        .eq("account_id", session.userId);
    else {
      // No UPDATE policy exists on reminders, so insert only when missing instead of upserting.
      const { data: have } = await db
        .from("live_event_reminders")
        .select("event_id")
        .eq("event_id", ev.id)
        .eq("account_id", session.userId)
        .maybeSingle();
      if (!have)
        await db
          .from("live_event_reminders")
          .insert({ event_id: ev.id, account_id: session.userId });
    }
  }
  redirect(to);
}

/** Viewing activity: removes every history row of one title for the active profile. */
export async function hideFromHistoryAction(fd: FormData) {
  const { locale, profile, db } = await ctx(fd, (l) => `/${l}/history`);
  const id = String(fd.get("titleId") ?? "");
  if (UUID.test(id))
    await db.from("watch_history").delete().eq("profile_id", profile.id).eq("title_id", id);
  redirect(`/${locale}/history`);
}
