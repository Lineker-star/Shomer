"use server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { HOME_RAILS, isCreditRole, parsePublishAt, reorder } from "@shomer/core";
import { isLocale } from "@shomer/i18n";
import { CAPTION_PREFIX } from "../playback";
import { r2 } from "../r2";
import { promoteOriginals, slugify } from "../staff-upload";
import { adminClient } from "../supabase-server";
import {
  fail,
  gate,
  ok,
  optDate,
  optInt,
  optStr,
  ownEpisode,
  SLUG,
  str,
  TRANSLATORS,
  WRITERS,
} from "./action-helpers";
import { processArtwork } from "./artwork";
import type { AdminCtx } from "./ctx";
import { errorCode } from "./errors";

const uuid = (fd: FormData, k: string) => {
  const r = z.uuid().safeParse(fd.get(k));
  return r.success ? r.data : null;
};
const audit = (ctx: AdminCtx, action: string, type: string, id: string) =>
  ctx.db.rpc("log_admin_action", { p_action: action, p_entity_type: type, p_entity_id: id });

// ------------------------------------------------------------------ publish at a chosen date

/** The database publishes the title at the chosen minute, with the same checks as the Publish button. */
export async function scheduleTitleAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = uuid(fd, "id");
  if (!id) return fail(locale, "/titles", "notFound");
  const back = `/titles/${id}`;
  const at = parsePublishAt(str(fd, "publishAt"), new Date());
  if (!at) return fail(locale, back, "PUBLISH_DATE_INVALID");
  const { data: t } = await ctx.db.from("titles").select("status").eq("id", id).maybeSingle();
  if (!t) return fail(locale, "/titles", "notFound");
  // Scheduling a live title would hide it until then: that must be an explicit unpublish.
  if (t.status === "published") return fail(locale, back, "ALREADY_PUBLISHED");
  await promoteOriginals(id);
  const { error } = await ctx.db
    .from("titles")
    .update({
      status: "scheduled",
      publish_at: at.toISOString(),
      announce: fd.get("announce") === "on",
    })
    .eq("id", id);
  if (error) return fail(locale, back, errorCode(error.message, error.code));
  return ok(locale, back, "scheduled");
}

export async function unscheduleTitleAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = uuid(fd, "id");
  if (!id) return fail(locale, "/titles", "notFound");
  const { error } = await ctx.db
    .from("titles")
    .update({ status: "draft" })
    .eq("id", id)
    .eq("status", "scheduled");
  if (error) return fail(locale, `/titles/${id}`, errorCode(error.message, error.code));
  return ok(locale, `/titles/${id}`, "saved");
}

// ------------------------------------------------------------------ seasons and episodes

/** The episode named by the form, once it is proven to belong to the series. */
async function episodeOf(fd: FormData, ctx: AdminCtx) {
  const id = uuid(fd, "id");
  const ep = uuid(fd, "episodeId");
  const row = id && ep ? await ownEpisode(ctx, id, ep) : null;
  return row
    ? { id: id!, ep: ep!, status: row.status, back: `/titles/${id}/episodes/${ep}` }
    : null;
}

export async function updateEpisodeAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const e = await episodeOf(fd, ctx);
  if (!e) return fail(locale, "/titles", "notFound");
  const v = z
    .object({
      number: z.number().int().min(1).max(9999),
      minutes: z.number().int().min(1).max(1000).nullable(),
    })
    .safeParse({ number: optInt(fd, "number"), minutes: optInt(fd, "duration") });
  if (!v.success) return fail(locale, e.back, "invalid");
  const { error } = await ctx.db
    .from("episodes")
    .update({ number: v.data.number, duration_s: v.data.minutes ? v.data.minutes * 60 : null })
    .eq("id", e.ep);
  if (error)
    return fail(
      locale,
      e.back,
      error.code === "23505" ? "NUMBER_TAKEN" : errorCode(error.message, error.code),
    );
  return ok(locale, e.back, "saved");
}

export async function saveEpisodeTranslationAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, TRANSLATORS);
  const e = await episodeOf(fd, ctx);
  const tl = str(fd, "tlocale");
  if (!e) return fail(locale, "/titles", "notFound");
  const title = str(fd, "title").slice(0, 200);
  const source = z.enum(["original", "human", "machine"]).safeParse(fd.get("source"));
  if (!isLocale(tl) || !title || !source.success) return fail(locale, e.back, "invalid");
  const { error } = await ctx.db.from("episode_translations").upsert(
    {
      episode_id: e.ep,
      locale: tl,
      title,
      synopsis: optStr(fd, "synopsis")?.slice(0, 2000) ?? null,
      source: source.data,
    },
    { onConflict: "episode_id,locale" },
  );
  if (error) return fail(locale, e.back, errorCode(error.message, error.code));
  return ok(locale, e.back, "saved");
}

export async function scheduleEpisodeAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const e = await episodeOf(fd, ctx);
  if (!e) return fail(locale, "/titles", "notFound");
  const cancel = fd.get("cancel") === "1";
  const at = parsePublishAt(str(fd, "publishAt"), new Date());
  if (!cancel && !at) return fail(locale, e.back, "PUBLISH_DATE_INVALID");
  if (e.status === "published") return fail(locale, e.back, "ALREADY_PUBLISHED");
  const { error } = await ctx.db
    .from("episodes")
    .update(cancel ? { status: "draft" } : { status: "scheduled", publish_at: at!.toISOString() })
    .eq("id", e.ep);
  if (error) return fail(locale, e.back, errorCode(error.message, error.code));
  return ok(locale, e.back, cancel ? "saved" : "scheduled");
}

/** Deletes an episode with its video and caption files. Files go first, so a storage problem never leaves lost files behind. */
export async function deleteEpisodeAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const e = await episodeOf(fd, ctx);
  if (!e) return fail(locale, "/titles", "notFound");
  if (fd.get("confirm") !== "on") return fail(locale, e.back, "CONFIRM_REQUIRED");
  if (e.status === "published") return fail(locale, e.back, "EPISODE_PUBLISHED");
  const svc = adminClient();
  if (!svc) return fail(locale, e.back, "NOT_AUTHORISED");
  const [{ data: assets }, { data: subs }] = await Promise.all([
    svc.from("video_assets").select("id,provider,r2_prefix").eq("episode_id", e.ep),
    svc.from("subtitle_tracks").select("r2_key").eq("episode_id", e.ep),
  ]);
  const stored = (assets ?? []).filter((a) => a.provider === "r2hls");
  const captions = (subs ?? []).flatMap((s) =>
    s.r2_key?.startsWith(CAPTION_PREFIX) ? [s.r2_key] : [],
  );
  if (stored.length || captions.length) {
    const store = r2();
    if (!store) return fail(locale, e.back, "STORAGE_UNAVAILABLE");
    try {
      for (const a of stored) await store.deleteAsset(a.r2_prefix, a.id);
      for (const k of captions) await store.deleteKey(k);
    } catch {
      return fail(locale, e.back, "STORAGE_UNAVAILABLE");
    }
  }
  const { error } = await ctx.db.from("episodes").delete().eq("id", e.ep);
  if (error) return fail(locale, e.back, errorCode(error.message, error.code));
  await audit(ctx, "episode.deleted", "episode", e.ep);
  return ok(locale, `/titles/${e.id}`, "deleted");
}

/** Changes a season's number, or deletes a season that has no episodes left. */
export async function editSeasonAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = uuid(fd, "titleId");
  const season = uuid(fd, "seasonId");
  if (!id || !season) return fail(locale, "/titles", "notFound");
  const back = `/titles/${id}`;
  const mine = ctx.db
    .from("series_seasons")
    .select("id,episodes(id)")
    .eq("id", season)
    .eq("series_title_id", id);
  const { data } = await mine.maybeSingle();
  if (!data) return fail(locale, back, "notFound");
  if (fd.get("intent") === "delete") {
    if (data.episodes.length) return fail(locale, back, "SEASON_NOT_EMPTY");
    const { error } = await ctx.db.from("series_seasons").delete().eq("id", season);
    if (error) return fail(locale, back, errorCode(error.message, error.code));
    return ok(locale, back, "deleted");
  }
  const number = optInt(fd, "number");
  if (!number || number < 1 || number > 999) return fail(locale, back, "invalid");
  const { error } = await ctx.db.from("series_seasons").update({ number }).eq("id", season);
  if (error)
    return fail(
      locale,
      back,
      error.code === "23505" ? "NUMBER_TAKEN" : errorCode(error.message, error.code),
    );
  return ok(locale, back, "saved");
}

// ------------------------------------------------------------------ artists, people and credits

const artistSchema = z.object({
  name: z.string().min(1).max(160),
  slug: z.string().regex(SLUG).max(120),
  kind: z.enum(["artist", "choir", "ministry", "band"]),
  country_code: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .nullable(),
});
const readArtist = (fd: FormData) => {
  const name = str(fd, "name");
  return artistSchema.safeParse({
    name,
    slug: str(fd, "slug").toLowerCase() || slugify(name),
    kind: fd.get("kind"),
    country_code: optStr(fd, "country"),
  });
};

export async function createArtistAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const v = readArtist(fd);
  if (!v.success) return fail(locale, "/people", "invalid");
  const { data, error } = await ctx.db.from("artists").insert(v.data).select("id").single();
  if (error || !data) return fail(locale, "/people", errorCode(error?.message, error?.code));
  return ok(locale, `/people/${data.id}`, "created");
}

export async function updateArtistAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = uuid(fd, "id");
  if (!id) return fail(locale, "/people", "notFound");
  const v = readArtist(fd);
  if (!v.success) return fail(locale, `/people/${id}`, "invalid");
  const { error } = await ctx.db.from("artists").update(v.data).eq("id", id);
  if (error) return fail(locale, `/people/${id}`, errorCode(error.message, error.code));
  return ok(locale, `/people/${id}`, "saved");
}

/** Name and biography in one language. Leaving both empty removes that language. */
export async function saveArtistTranslationAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = uuid(fd, "id");
  const tl = str(fd, "tlocale");
  if (!id || !isLocale(tl)) return fail(locale, "/people", "invalid");
  const name = optStr(fd, "name")?.slice(0, 160) ?? null;
  const bio = optStr(fd, "bio")?.slice(0, 4000) ?? null;
  const { error } =
    name || bio
      ? await ctx.db
          .from("artist_translations")
          .upsert(
            { artist_id: id, locale: tl, name, bio, source: "human" },
            { onConflict: "artist_id,locale" },
          )
      : await ctx.db.from("artist_translations").delete().eq("artist_id", id).eq("locale", tl);
  if (error) return fail(locale, `/people/${id}`, errorCode(error.message, error.code));
  return ok(locale, `/people/${id}`, "saved");
}

const artworkKeys = (rows: { variants: unknown }[] | null) =>
  (rows ?? []).flatMap((a) => Object.values((a.variants ?? {}) as Record<string, string>));

export async function uploadArtistPhotoAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = uuid(fd, "id");
  if (!id) return fail(locale, "/people", "notFound");
  const back = `/people/${id}`;
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return fail(locale, back, "upload");
  const { data: old } = await ctx.db.from("artwork").select("id,variants").eq("artist_id", id);
  try {
    const art = await processArtwork(
      ctx.db,
      Buffer.from(await file.arrayBuffer()),
      `artists/${id}/photo-${randomUUID().slice(0, 8)}`,
    );
    const { error } = await ctx.db.from("artwork").insert({
      artist_id: id,
      kind: "thumb",
      r2_key: art.keys[art.keys.length - 1] ?? null,
      variants: art.variants,
      blurhash: art.blurhash,
    });
    if (error) return fail(locale, back, errorCode(error.message, error.code));
  } catch {
    return fail(locale, back, "upload");
  }
  // The previous photo goes only once the new one is in place.
  if (old?.length) {
    await ctx.db
      .from("artwork")
      .delete()
      .in(
        "id",
        old.map((o) => o.id),
      );
    await ctx.db.storage.from("artwork").remove(artworkKeys(old));
  }
  return ok(locale, back, "saved");
}

export async function deleteArtistAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = uuid(fd, "id");
  if (!id) return fail(locale, "/people", "notFound");
  if (fd.get("confirm") !== "on") return fail(locale, `/people/${id}`, "CONFIRM_REQUIRED");
  const { data: art } = await ctx.db.from("artwork").select("variants").eq("artist_id", id);
  const { error } = await ctx.db.from("artists").delete().eq("id", id);
  if (error) return fail(locale, `/people/${id}`, errorCode(error.message, error.code));
  const keys = artworkKeys(art);
  if (keys.length) await ctx.db.storage.from("artwork").remove(keys);
  await audit(ctx, "artist.deleted", "artist", id);
  return ok(locale, "/people", "deleted");
}

/** One form for a person: create, save or delete (`intent`). Only checked people are shown to viewers. */
export async function savePersonAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = uuid(fd, "personId");
  const name = str(fd, "name").slice(0, 160);
  const verified = fd.get("verified") === "on";
  if (fd.get("intent") === "delete") {
    if (!id) return fail(locale, "/people", "notFound");
    // A person who is still credited somewhere keeps their credits: remove those first.
    const { count } = await ctx.db
      .from("title_credits")
      .select("id", { count: "exact", head: true })
      .eq("person_id", id);
    if (count) return fail(locale, "/people", "PERSON_CREDITED");
    const { error } = await ctx.db.from("people").delete().eq("id", id);
    if (error) return fail(locale, "/people", errorCode(error.message, error.code));
    return ok(locale, "/people", "deleted");
  }
  if (!name) return fail(locale, "/people", "invalid");
  const { error } = id
    ? await ctx.db.from("people").update({ name, verified }).eq("id", id)
    : await ctx.db.from("people").insert({ name, verified });
  if (error) return fail(locale, "/people", errorCode(error.message, error.code));
  return ok(locale, "/people", "saved");
}

/** Credits an artist, a known person, or a person typed in on the spot. */
export async function addCreditAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = uuid(fd, "id");
  if (!id) return fail(locale, "/titles", "notFound");
  const back = `/titles/${id}`;
  const role = fd.get("role");
  const who = str(fd, "who");
  const newName = str(fd, "newPerson").slice(0, 160);
  if (!isCreditRole(role)) return fail(locale, back, "invalid");
  const picked = /^(artist|person):([0-9a-f-]{36})$/i.exec(who);
  // Exactly one of the two: a chosen name and a typed name together would be ambiguous.
  if (Boolean(picked) === Boolean(newName)) return fail(locale, back, "CREDIT_WHO");
  let subject: { artist_id: string } | { person_id: string };
  if (picked) {
    subject = picked[1] === "artist" ? { artist_id: picked[2]! } : { person_id: picked[2]! };
  } else {
    const { data, error } = await ctx.db
      .from("people")
      .insert({ name: newName, verified: fd.get("verified") === "on" })
      .select("id")
      .single();
    if (error || !data) return fail(locale, back, errorCode(error?.message, error?.code));
    subject = { person_id: data.id };
  }
  const { data: last } = await ctx.db
    .from("title_credits")
    .select("sort")
    .eq("title_id", id)
    .order("sort", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await ctx.db.from("title_credits").insert({
    title_id: id,
    ...subject,
    role,
    character: optStr(fd, "character")?.slice(0, 160) ?? null,
    sort: (last?.sort ?? 0) + 10,
  });
  if (error) return fail(locale, back, errorCode(error.message, error.code));
  return ok(locale, back, "saved");
}

export async function editCreditAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = uuid(fd, "titleId");
  const credit = uuid(fd, "creditId");
  const intent = z.enum(["up", "down", "remove"]).safeParse(fd.get("intent"));
  if (!id || !credit || !intent.success) return fail(locale, "/titles", "invalid");
  const back = `/titles/${id}`;
  if (intent.data === "remove") {
    const { error } = await ctx.db
      .from("title_credits")
      .delete()
      .eq("id", credit)
      .eq("title_id", id);
    if (error) return fail(locale, back, errorCode(error.message, error.code));
    return ok(locale, back, "saved");
  }
  const { data } = await ctx.db
    .from("title_credits")
    .select("id,sort")
    .eq("title_id", id)
    .order("sort")
    .order("id");
  const moves = reorder(
    (data ?? []).map((c) => c.id),
    credit,
    intent.data,
  );
  for (const m of moves ?? [])
    await ctx.db.from("title_credits").update({ sort: m.sort }).eq("id", m.id);
  return ok(locale, back, "saved");
}

// ------------------------------------------------------------------ campaigns and home page order

const CODES = /^[A-Z]{2}$/;

export async function updateCollectionAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = uuid(fd, "id");
  if (!id) return fail(locale, "/editorial", "notFound");
  const back = `/editorial/${id}`;
  const starts = optDate(fd, "startsAt");
  const ends = optDate(fd, "endsAt");
  if (starts && ends && ends <= starts) return fail(locale, back, "WINDOW_INVALID");
  const countries = str(fd, "countries")
    .toUpperCase()
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (countries.some((c) => !CODES.test(c)) || countries.length > 60)
    return fail(locale, back, "invalid");
  const { data: cur } = await ctx.db
    .from("collections")
    .select("home_sort")
    .eq("id", id)
    .maybeSingle();
  if (!cur) return fail(locale, "/editorial", "notFound");
  let home_sort: number | null = null;
  if (fd.get("onHome") === "on") {
    home_sort = cur.home_sort;
    if (home_sort === null) {
      // A new row starts at the top of the home page; the order page moves it.
      const [r, c] = await Promise.all([
        ctx.db.from("home_rails").select("sort").order("sort").limit(1),
        ctx.db
          .from("collections")
          .select("home_sort")
          .not("home_sort", "is", null)
          .order("home_sort")
          .limit(1),
      ]);
      home_sort = Math.min(r.data?.[0]?.sort ?? 10, c.data?.[0]?.home_sort ?? 10) - 10;
    }
  }
  const { error } = await ctx.db
    .from("collections")
    .update({
      starts_at: starts,
      ends_at: ends,
      sort: optInt(fd, "sort") ?? 0,
      home_sort,
      locales: fd.getAll("locales").map(String).filter(isLocale),
      countries: [...new Set(countries)],
    })
    .eq("id", id);
  if (error) return fail(locale, back, errorCode(error.message, error.code));
  return ok(locale, back, "saved");
}

export async function saveCollectionTranslationAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = uuid(fd, "id");
  const tl = str(fd, "tlocale");
  const name = str(fd, "name").slice(0, 160);
  if (!id || !isLocale(tl)) return fail(locale, "/editorial", "invalid");
  if (!name) return fail(locale, `/editorial/${id}`, "invalid");
  const { error } = await ctx.db.from("collection_translations").upsert(
    {
      collection_id: id,
      locale: tl,
      name,
      description: optStr(fd, "description")?.slice(0, 1000) ?? null,
    },
    { onConflict: "collection_id,locale" },
  );
  if (error) return fail(locale, `/editorial/${id}`, errorCode(error.message, error.code));
  return ok(locale, `/editorial/${id}`, "saved");
}

export async function moveCollectionItemAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = uuid(fd, "collectionId");
  const title = uuid(fd, "titleId");
  const dir = z.enum(["up", "down"]).safeParse(fd.get("intent"));
  if (!id || !title || !dir.success) return fail(locale, "/editorial", "invalid");
  const { data } = await ctx.db
    .from("collection_items")
    .select("title_id")
    .eq("collection_id", id)
    .order("sort")
    .order("title_id");
  const moves = reorder(
    (data ?? []).map((x) => x.title_id),
    title,
    dir.data,
  );
  for (const m of moves ?? [])
    await ctx.db
      .from("collection_items")
      .update({ sort: m.sort })
      .eq("collection_id", id)
      .eq("title_id", m.id);
  return ok(locale, `/editorial/${id}`, "saved");
}

export async function deleteCollectionAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = uuid(fd, "id");
  if (!id) return fail(locale, "/editorial", "notFound");
  if (fd.get("confirm") !== "on") return fail(locale, `/editorial/${id}`, "CONFIRM_REQUIRED");
  const { error } = await ctx.db.from("collections").delete().eq("id", id);
  if (error) return fail(locale, `/editorial/${id}`, errorCode(error.message, error.code));
  await audit(ctx, "collection.deleted", "collection", id);
  return ok(locale, "/editorial", "deleted");
}

/** Moves a row of the home page (`rail:<key>` or `collection:<id>`) up or down, or shows/hides a built-in row. */
export async function editHomeAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const back = "/editorial/home";
  const item = str(fd, "item");
  const intent = z.enum(["up", "down", "show", "hide"]).safeParse(fd.get("intent"));
  if (!intent.success) return fail(locale, back, "invalid");
  if (intent.data === "show" || intent.data === "hide") {
    const { error } = await ctx.db
      .from("home_rails")
      .update({ is_visible: intent.data === "show" })
      .eq("key", item.replace(/^rail:/, ""));
    if (error) return fail(locale, back, errorCode(error.message, error.code));
    return ok(locale, back, "saved");
  }
  const [r, c] = await Promise.all([
    ctx.db.from("home_rails").select("key,sort"),
    ctx.db.from("collections").select("id,home_sort").not("home_sort", "is", null),
  ]);
  if (r.error || c.error) return fail(locale, back, "generic");
  const list = [
    ...r.data
      .filter((x) => (HOME_RAILS as readonly string[]).includes(x.key))
      .map((x) => ({ id: `rail:${x.key}`, sort: x.sort })),
    ...c.data.map((x) => ({ id: `collection:${x.id}`, sort: x.home_sort! })),
  ].sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id));
  const moves =
    reorder(
      list.map((x) => x.id),
      item,
      intent.data,
    ) ?? [];
  const before = new Map(list.map((x) => [x.id, x.sort]));
  const results = await Promise.all(
    moves
      .filter((m) => before.get(m.id) !== m.sort)
      .map((m) =>
        m.id.startsWith("rail:")
          ? ctx.db.from("home_rails").update({ sort: m.sort }).eq("key", m.id.slice(5))
          : ctx.db.from("collections").update({ home_sort: m.sort }).eq("id", m.id.slice(11)),
      ),
  );
  const bad = results.find((x) => x.error)?.error;
  if (bad) return fail(locale, back, errorCode(bad.message, bad.code));
  return ok(locale, back, "saved");
}
