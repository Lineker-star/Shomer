"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Json } from "@shomer/db";
import { AGE_RATINGS, toVtt } from "@shomer/core";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { getEnv } from "@/env";
import { CAPTION_LOCALES } from "../caption-locales";
import { CAPTION_PREFIX } from "../playback";
import { promoteOriginals } from "../staff-upload";
import { r2 } from "../r2";
import { adminClient } from "../supabase-server";
import { processArtwork } from "./artwork";
import { requireAdmin, type AdminCtx, type Role } from "./ctx";
import { errorCode } from "./errors";

const WRITERS: Role[] = ["super_admin", "content_admin"];
const TRANSLATORS: Role[] = ["super_admin", "content_admin", "translator"];
const RIGHTS: Role[] = ["super_admin", "rights_manager"];
const KIDS: Role[] = ["super_admin", "kids_reviewer"];
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const TYPES = [
  "film",
  "series",
  "music_video",
  "kids_film",
  "kids_series",
  "documentary",
  "teaching",
  "short",
  "trailer",
] as const;

const localeOf = (fd: FormData) => {
  const l = String(fd.get("locale") ?? "");
  return isLocale(l) ? l : DEFAULT_LOCALE;
};

function done(locale: string, path: string, q: Record<string, string> = {}): never {
  const qs = new URLSearchParams(q).toString();
  return redirect(`/${locale}/admin${path}${qs ? `?${qs}` : ""}`);
}
const ok = (locale: string, path: string, what = "ok"): never => done(locale, path, { ok: what });
const fail = (locale: string, path: string, code: string): never =>
  done(locale, path, { err: code });

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const optStr = (fd: FormData, k: string) => str(fd, k) || null;
const optInt = (fd: FormData, k: string) => {
  const v = str(fd, k);
  return v === "" ? null : Number.parseInt(v, 10);
};
const optDate = (fd: FormData, k: string) => {
  const v = str(fd, k);
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

async function gate(fd: FormData, roles: Role[]): Promise<{ locale: string; ctx: AdminCtx }> {
  const locale = localeOf(fd);
  return { locale, ctx: await requireAdmin(locale, roles) };
}

// ------------------------------------------------------------------ titles

const createSchema = z.object({
  type: z.enum(TYPES),
  slug: z.string().regex(SLUG).max(120),
  originalTitle: z.string().trim().min(1).max(200),
  originalLocale: z.string().regex(/^[a-zA-Z]{2,3}(-[a-zA-Z]{2,4})?$/),
  year: z.number().int().min(1900).max(2100).nullable(),
  ageRating: z.enum(AGE_RATINGS),
  free: z.boolean(),
});

export async function createTitleAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const parsed = createSchema.safeParse({
    type: fd.get("type"),
    slug: str(fd, "slug").toLowerCase(),
    originalTitle: str(fd, "originalTitle"),
    originalLocale: str(fd, "originalLocale") || "en",
    year: optInt(fd, "year"),
    ageRating: fd.get("ageRating") ?? "all",
    free: fd.get("free") === "on",
  });
  if (!parsed.success) return fail(locale, "/titles/new", "invalid");
  const v = parsed.data;
  const kids = v.type === "kids_film" || v.type === "kids_series";
  const { data, error } = await ctx.db
    .from("titles")
    .insert({
      type: v.type,
      slug: v.slug,
      original_title: v.originalTitle,
      original_locale: v.originalLocale,
      year: v.year,
      age_rating: kids && !["all", "7", "10"].includes(v.ageRating) ? "10" : v.ageRating,
      is_kids_safe: kids,
      kids_review_status: kids ? "pending" : "none",
      is_free: v.free,
      created_by: ctx.session.userId,
    })
    .select("id")
    .single();
  if (error || !data) return fail(locale, "/titles/new", errorCode(error?.message, error?.code));
  await ctx.db.from("title_translations").insert({
    title_id: data.id,
    locale: v.originalLocale,
    title: v.originalTitle,
    source: "original",
  });
  await ctx.db.from("access_rules").insert({
    title_id: data.id,
    requirement: v.free ? "free" : "plan",
  });
  return ok(locale, `/titles/${data.id}`, "created");
}

export async function updateTitleAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return fail(locale, "/titles", "notFound");
  const back = `/titles/${id.data}`;
  const age = z.enum(AGE_RATINGS).safeParse(fd.get("ageRating"));
  const original = str(fd, "originalTitle");
  if (!age.success || !original) return fail(locale, back, "invalid");

  const { data: current } = await ctx.db
    .from("titles")
    .select("type,is_kids_safe,kids_review_status,is_free")
    .eq("id", id.data)
    .single();
  if (!current) return fail(locale, "/titles", "notFound");

  const kidsType = current.type === "kids_film" || current.type === "kids_series";
  const kidsSafe = kidsType || fd.get("kidsSafe") === "on";
  const free = fd.get("free") === "on";
  const minutes = optInt(fd, "duration");
  const row = {
    original_title: original,
    year: optInt(fd, "year"),
    duration_s: minutes ? minutes * 60 : null,
    age_rating: kidsSafe && !["all", "7", "10"].includes(age.data) ? ("10" as const) : age.data,
    advisories: str(fd, "advisories")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12),
    is_kids_safe: kidsSafe,
    // Turning "kids" on always starts (or restarts) a review; turning it off clears it.
    kids_review_status: !kidsSafe
      ? ("none" as const)
      : current.is_kids_safe && current.kids_review_status === "approved"
        ? ("approved" as const)
        : ("pending" as const),
    is_free: free,
    drm_required: fd.get("drm") === "on",
    featured_rank: optInt(fd, "featuredRank"),
    available_from: optDate(fd, "availableFrom"),
    available_until: optDate(fd, "availableUntil"),
  };
  const { error } = await ctx.db.from("titles").update(row).eq("id", id.data);
  if (error) return fail(locale, back, errorCode(error.message, error.code));
  if (free !== current.is_free) {
    await ctx.db
      .from("access_rules")
      .update({ requirement: free ? "free" : "plan" })
      .eq("title_id", id.data);
  }
  return ok(locale, back, "saved");
}

const STATUS_BY_INTENT = {
  review: "in_review",
  publish: "published",
  unpublish: "unpublished",
  archive: "archived",
} as const;

export async function setStatusAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = z.uuid().safeParse(fd.get("id"));
  const intent = String(fd.get("intent") ?? "") as keyof typeof STATUS_BY_INTENT;
  if (!id.success || !(intent in STATUS_BY_INTENT)) return fail(locale, "/titles", "notFound");
  const back = `/titles/${id.data}`;
  // Uploads still waiting on conversion are made playable as uploaded first; the database guard then decides (video, kids review).
  if (intent === "publish") await promoteOriginals(id.data);
  const { error } = await ctx.db
    .from("titles")
    .update({ status: STATUS_BY_INTENT[intent] })
    .eq("id", id.data);
  if (error) return fail(locale, back, errorCode(error.message, error.code));
  if (intent === "publish") {
    // Tell members "New on Shomerr" (in-app now, push on the next maintenance run). Never blocks publishing.
    try {
      await adminClient()?.rpc("notify_new_title", { p_title_id: id.data });
    } catch {
      /* announcements are optional */
    }
  }
  return ok(
    locale,
    back,
    intent === "publish" ? "published" : intent === "unpublish" ? "unpublished" : "saved",
  );
}

export async function overrideDualControlAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, ["super_admin"]);
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return fail(locale, "/titles", "notFound");
  const { error } = await ctx.db.rpc("override_dual_control", {
    p_title_id: id.data,
    p_reason: str(fd, "reason"),
  });
  if (error) return fail(locale, `/titles/${id.data}`, errorCode(error.message, error.code));
  return ok(locale, `/titles/${id.data}`, "override");
}

// ------------------------------------------------------------------ translations / taxonomy

export async function saveTranslationAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, TRANSLATORS);
  const id = z.uuid().safeParse(fd.get("id"));
  const tl = str(fd, "tlocale");
  const title = str(fd, "title");
  if (!id.success || !isLocale(tl) || !title) return fail(locale, "/titles", "invalid");
  const source = z.enum(["original", "human", "machine"]).safeParse(fd.get("source"));
  const reviewed = fd.get("reviewed") === "on";
  const { error } = await ctx.db.from("title_translations").upsert(
    {
      title_id: id.data,
      locale: tl,
      title,
      tagline: optStr(fd, "tagline"),
      synopsis: optStr(fd, "synopsis"),
      source: source.success ? source.data : "machine",
      reviewed_by: reviewed ? ctx.session.userId : null,
      reviewed_at: reviewed ? new Date().toISOString() : null,
    },
    { onConflict: "title_id,locale" },
  );
  if (error) return fail(locale, `/titles/${id.data}`, errorCode(error.message, error.code));
  return ok(locale, `/titles/${id.data}`, "saved");
}

export async function saveTaxonomyAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return fail(locale, "/titles", "notFound");
  const ids = (k: string) =>
    fd
      .getAll(k)
      .map(String)
      .filter((v) => z.uuid().safeParse(v).success);
  const countries = fd
    .getAll("country")
    .map(String)
    .filter((c) => /^[A-Z]{2}$/.test(c));
  const t = id.data;
  const steps = [
    ctx.db.from("title_genres").delete().eq("title_id", t),
    ctx.db.from("title_themes").delete().eq("title_id", t),
    ctx.db.from("title_countries").delete().eq("title_id", t),
  ];
  for (const s of steps) {
    const { error } = await s;
    if (error) return fail(locale, `/titles/${t}`, errorCode(error.message, error.code));
  }
  const g = ids("genre").map((genre_id) => ({ title_id: t, genre_id }));
  const th = ids("theme").map((theme_id) => ({ title_id: t, theme_id }));
  const c = countries.map((country_code) => ({ title_id: t, country_code }));
  const results = await Promise.all([
    g.length ? ctx.db.from("title_genres").insert(g) : null,
    th.length ? ctx.db.from("title_themes").insert(th) : null,
    c.length ? ctx.db.from("title_countries").insert(c) : null,
  ]);
  const bad = results.find((r) => r?.error);
  if (bad?.error) return fail(locale, `/titles/${t}`, errorCode(bad.error.message, bad.error.code));
  return ok(locale, `/titles/${t}`, "saved");
}

// ------------------------------------------------------------------ artwork

export async function uploadArtworkAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = z.uuid().safeParse(fd.get("id"));
  const kind = z.enum(["poster", "backdrop", "thumb"]).safeParse(fd.get("kind"));
  const file = fd.get("file");
  if (!id.success || !kind.success) return fail(locale, "/titles", "invalid");
  const back = `/titles/${id.data}`;
  if (!(file instanceof File) || file.size === 0) return fail(locale, back, "upload");
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const prefix = `${id.data}/${kind.data}-${randomUUID().slice(0, 8)}`;
    const art = await processArtwork(ctx.db, buffer, prefix);
    await ctx.db.from("artwork").delete().eq("title_id", id.data).eq("kind", kind.data);
    const { error } = await ctx.db.from("artwork").insert({
      title_id: id.data,
      kind: kind.data,
      r2_key: art.keys[art.keys.length - 1] ?? null,
      variants: art.variants,
      blurhash: art.blurhash,
    });
    if (error) return fail(locale, back, errorCode(error.message, error.code));
  } catch {
    return fail(locale, back, "upload");
  }
  return ok(locale, back, "saved");
}

// ------------------------------------------------------------------ seasons / episodes

export async function addSeasonAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return fail(locale, "/titles", "notFound");
  const { data: last } = await ctx.db
    .from("series_seasons")
    .select("number")
    .eq("series_title_id", id.data)
    .order("number", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await ctx.db
    .from("series_seasons")
    .insert({ series_title_id: id.data, number: (last?.number ?? 0) + 1 });
  if (error) return fail(locale, `/titles/${id.data}`, errorCode(error.message, error.code));
  return ok(locale, `/titles/${id.data}`, "saved");
}

export async function addEpisodeAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = z.uuid().safeParse(fd.get("id"));
  const season = z.uuid().safeParse(fd.get("seasonId"));
  const number = optInt(fd, "number");
  const title = str(fd, "title");
  const minutes = optInt(fd, "duration");
  if (!id.success || !season.success || !number || number < 1 || !title) {
    return fail(locale, id.success ? `/titles/${id.data}` : "/titles", "invalid");
  }
  const back = `/titles/${id.data}`;
  const { data, error } = await ctx.db
    .from("episodes")
    .insert({ season_id: season.data, number, duration_s: minutes ? minutes * 60 : null })
    .select("id")
    .single();
  if (error || !data) return fail(locale, back, errorCode(error?.message, error?.code));
  await ctx.db
    .from("episode_translations")
    .insert({ episode_id: data.id, locale, title, source: "original" });
  return ok(locale, back, "saved");
}

/** An episode that belongs to the given series, or null. */
async function ownEpisode(ctx: AdminCtx, titleId: string, episodeId: string) {
  const { data } = await ctx.db
    .from("episodes")
    .select("id,series_seasons!inner(series_title_id)")
    .eq("id", episodeId)
    .maybeSingle();
  return data && data.series_seasons.series_title_id === titleId ? data : null;
}

/** Publishes or hides one episode. The database refuses to publish an episode without a ready video. */
export async function setEpisodeStatusAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = z.uuid().safeParse(fd.get("id"));
  const ep = z.uuid().safeParse(fd.get("episodeId"));
  const status = z.enum(["published", "unpublished"]).safeParse(fd.get("status"));
  if (!id.success || !ep.success || !status.success) return fail(locale, "/titles", "invalid");
  const back = `/titles/${id.data}`;
  if (!(await ownEpisode(ctx, id.data, ep.data))) return fail(locale, back, "notFound");
  const { error } = await ctx.db.from("episodes").update({ status: status.data }).eq("id", ep.data);
  if (error)
    return fail(
      locale,
      back,
      error.message.includes("VIDEO_NOT_READY")
        ? "EPISODE_NOT_READY"
        : errorCode(error.message, error.code),
    );
  return ok(locale, back, "saved");
}

/** Intro and credits markers: they drive "Skip intro" and the next-episode countdown. */
export async function saveEpisodeMarkersAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = z.uuid().safeParse(fd.get("id"));
  const ep = z.uuid().safeParse(fd.get("episodeId"));
  if (!id.success || !ep.success) return fail(locale, "/titles", "invalid");
  const back = `/titles/${id.data}`;
  const secs = z.number().int().min(0).max(36_000).nullable();
  const v = z
    .object({ start: secs, end: secs, credits: secs })
    .refine((x) => (x.start === null) === (x.end === null))
    .refine((x) => x.start === null || x.end === null || x.end > x.start)
    .safeParse({
      start: optInt(fd, "introStart"),
      end: optInt(fd, "introEnd"),
      credits: optInt(fd, "creditsStart"),
    });
  if (!v.success) return fail(locale, back, "MARKERS_INVALID");
  if (!(await ownEpisode(ctx, id.data, ep.data))) return fail(locale, back, "notFound");
  const { error } = await ctx.db
    .from("episodes")
    .update({
      intro_start_s: v.data.start,
      intro_end_s: v.data.end,
      credits_start_s: v.data.credits,
    })
    .eq("id", ep.data);
  if (error) return fail(locale, back, errorCode(error.message, error.code));
  return ok(locale, back, "saved");
}

// ------------------------------------------------------------------ rights

const EVIDENCE_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
};

export async function addRightsAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, RIGHTS);
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return fail(locale, "/rights", "notFound");
  const back = `/titles/${id.data}`;
  const holder = str(fd, "holder");
  const mode = z.enum(["allow_list", "worldwide_except"]).safeParse(fd.get("territoriesMode"));
  if (!holder || !mode.success) return fail(locale, back, "invalid");
  const territories = str(fd, "territories")
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
  if (territories.some((c) => !/^[A-Z]{2}$/.test(c))) return fail(locale, back, "invalid");

  let evidencePath: string | null = null;
  const file = fd.get("evidence");
  if (file instanceof File && file.size > 0) {
    const ext = EVIDENCE_TYPES[file.type];
    if (!ext || file.size > 10 * 1024 * 1024) return fail(locale, back, "upload");
    evidencePath = `${id.data}/${randomUUID()}.${ext}`;
    const { error } = await ctx.db.storage
      .from("rights-evidence")
      .upload(evidencePath, Buffer.from(await file.arrayBuffer()), { contentType: file.type });
    if (error) return fail(locale, back, "upload");
  }
  const { error } = await ctx.db.from("rights_records").insert({
    title_id: id.data,
    holder,
    contract_ref: optStr(fd, "contractRef"),
    evidence_path: evidencePath,
    allow_stream: fd.get("allowStream") === "on",
    allow_download: fd.get("allowDownload") === "on",
    allow_trailer: fd.get("allowTrailer") === "on",
    allow_audio_only: fd.get("allowAudioOnly") === "on",
    allow_kids: fd.get("allowKids") === "on",
    territories_mode: mode.data,
    territories,
    starts_at: optDate(fd, "startsAt") ?? new Date().toISOString(),
    ends_at: optDate(fd, "endsAt"),
    notes: optStr(fd, "notes"),
    created_by: ctx.session.userId,
  });
  if (error) return fail(locale, back, errorCode(error.message, error.code));
  return ok(locale, back, "saved");
}

export async function reviewRightsAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, RIGHTS);
  const id = z.uuid().safeParse(fd.get("rightsId"));
  const decision = z.enum(["approved", "blocked"]).safeParse(fd.get("decision"));
  const back = String(fd.get("back") ?? "/rights");
  const safeBack = back.startsWith("/") && !back.startsWith("//") ? back : "/rights";
  if (!id.success || !decision.success) return fail(locale, safeBack, "invalid");
  // The trigger stamps reviewed_by and refuses approval without evidence (EVIDENCE_REQUIRED).
  const { error } = await ctx.db
    .from("rights_records")
    .update({ status: decision.data })
    .eq("id", id.data);
  if (error) return fail(locale, safeBack, errorCode(error.message, error.code));
  return ok(locale, safeBack, decision.data);
}

// ------------------------------------------------------------------ kids review

export async function kidsReviewAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, KIDS);
  const id = z.uuid().safeParse(fd.get("id"));
  const decision = z.enum(["approved", "rejected"]).safeParse(fd.get("decision"));
  if (!id.success || !decision.success) return fail(locale, "/kids-review", "invalid");
  const { error } = await ctx.db.rpc("review_kids_title", {
    p_title_id: id.data,
    p_decision: decision.data,
    p_notes: optStr(fd, "notes") ?? undefined,
  });
  if (error) return fail(locale, "/kids-review", errorCode(error.message, error.code));
  return ok(locale, "/kids-review", "approved");
}

// ------------------------------------------------------------------ editorial

export async function createCollectionAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const slug = str(fd, "slug").toLowerCase();
  const kind = z.enum(["editorial", "playlist", "hero"]).safeParse(fd.get("kind"));
  const name = str(fd, "name");
  if (!SLUG.test(slug) || !kind.success || !name) return fail(locale, "/editorial", "invalid");
  const { data, error } = await ctx.db
    .from("collections")
    .insert({ slug, kind: kind.data, sort: optInt(fd, "sort") ?? 0 })
    .select("id")
    .single();
  if (error || !data) return fail(locale, "/editorial", errorCode(error?.message, error?.code));
  await ctx.db.from("collection_translations").insert({ collection_id: data.id, locale, name });
  return ok(locale, `/editorial/${data.id}`, "created");
}

export async function togglePublishCollectionAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return fail(locale, "/editorial", "notFound");
  const publish = fd.get("publish") === "1";
  const { error } = await ctx.db
    .from("collections")
    .update({ is_published: publish })
    .eq("id", id.data);
  if (error) return fail(locale, `/editorial/${id.data}`, errorCode(error.message, error.code));
  return ok(locale, `/editorial/${id.data}`, "saved");
}

export async function addCollectionItemAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = z.uuid().safeParse(fd.get("id"));
  const slug = str(fd, "slug").toLowerCase();
  if (!id.success) return fail(locale, "/editorial", "notFound");
  const back = `/editorial/${id.data}`;
  const { data: title } = await ctx.db.from("titles").select("id").eq("slug", slug).maybeSingle();
  if (!title) return fail(locale, back, "notFound");
  const { count } = await ctx.db
    .from("collection_items")
    .select("title_id", { count: "exact", head: true })
    .eq("collection_id", id.data);
  const { error } = await ctx.db
    .from("collection_items")
    .upsert(
      { collection_id: id.data, title_id: title.id, sort: (count ?? 0) + 1 },
      { onConflict: "collection_id,title_id", ignoreDuplicates: true },
    );
  if (error) return fail(locale, back, errorCode(error.message, error.code));
  return ok(locale, back, "saved");
}

export async function removeCollectionItemAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const id = z.uuid().safeParse(fd.get("id"));
  const titleId = z.uuid().safeParse(fd.get("titleId"));
  if (!id.success || !titleId.success) return fail(locale, "/editorial", "notFound");
  await ctx.db
    .from("collection_items")
    .delete()
    .eq("collection_id", id.data)
    .eq("title_id", titleId.data);
  return ok(locale, `/editorial/${id.data}`, "saved");
}

// ------------------------------------------------------------------ settings / users

export async function saveConfigAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, ["super_admin"]);
  const key = str(fd, "key");
  if (!/^[a-z0-9_.]{3,80}$/.test(key)) return fail(locale, "/settings", "invalid");
  let value: unknown;
  try {
    value = JSON.parse(str(fd, "value"));
  } catch {
    return fail(locale, "/settings", "invalid");
  }
  const { error } = await ctx.db
    .from("app_config")
    .upsert(
      { key, value: value as NonNullable<Json>, is_public: fd.get("public") === "on" },
      { onConflict: "key" },
    );
  if (error) return fail(locale, "/settings", errorCode(error.message, error.code));
  return ok(locale, "/settings", "saved");
}

export async function grantRoleAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, ["super_admin"]);
  const email = z.email().safeParse(str(fd, "email").toLowerCase());
  const role = z
    .enum([
      "super_admin",
      "content_admin",
      "rights_manager",
      "kids_reviewer",
      "translator",
      "support_agent",
      "finance",
      "analyst",
      "partner",
    ])
    .safeParse(fd.get("role"));
  if (!email.success || !role.success) return fail(locale, "/users", "invalid");
  const admin = adminClient();
  if (!admin) return fail(locale, "/users", "generic");
  // Look the user up by email with the service role (never exposed to the browser).
  let userId: string | undefined;
  for (let page = 1; page <= 10 && !userId; page++) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    userId = data.users.find((u) => u.email?.toLowerCase() === email.data)?.id;
    if (!data.users.length || data.users.length < 200) break;
  }
  if (!userId) return fail(locale, "/users", "notFound");
  const { error } = await ctx.db
    .from("user_roles")
    .insert({ user_id: userId, role: role.data, granted_by: ctx.session.userId });
  if (error && !/duplicate|user_roles_active_uq/.test(error.message)) {
    return fail(locale, "/users", errorCode(error.message, error.code));
  }
  return ok(locale, "/users", "granted");
}

export async function revokeRoleAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, ["super_admin"]);
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return fail(locale, "/users", "notFound");
  const { error } = await ctx.db
    .from("user_roles")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id.data);
  if (error) return fail(locale, "/users", errorCode(error.message, error.code));
  return ok(locale, "/users", "revoked");
}

// ------------------------------------------------------------------ MFA (TOTP)

export async function verifyMfaAction(fd: FormData) {
  const locale = localeOf(fd);
  const ctx = await requireAdmin(locale, undefined, { skipMfa: true });
  const factorId = str(fd, "factorId");
  const code = str(fd, "code");
  if (!/^[0-9a-f-]{36}$/i.test(factorId) || !/^\d{6}$/.test(code))
    return fail(locale, "/security", "invalid");
  const { error } = await ctx.db.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return done(locale, "/security", { err: "wrongCode" });
  return done(locale, "/security", { ok: "verified" });
}

// ------------------------------------------------------------------ video + captions

/** Puts a failed upload back in the conversion queue. */
export async function retryAssetAction(fd: FormData) {
  const { locale } = await gate(fd, WRITERS);
  const assetId = z.uuid().safeParse(fd.get("assetId"));
  const id = z.uuid().safeParse(fd.get("id"));
  if (!assetId.success || !id.success) return fail(locale, "/titles", "notFound");
  const back = `/titles/${id.data}`;
  const svc = adminClient();
  if (!svc) return fail(locale, back, "NOT_AUTHORISED");
  const { data: a } = await svc
    .from("video_assets")
    .select("id,status,provider")
    .eq("id", assetId.data)
    .maybeSingle();
  if (!a || a.status !== "failed" || a.provider !== "r2hls") return fail(locale, back, "notFound");
  await svc.from("video_assets").update({ status: "queued", error: null }).eq("id", a.id);
  await svc.from("video_jobs").delete().eq("asset_id", a.id);
  await svc.from("video_jobs").insert({ asset_id: a.id });
  return ok(locale, back, "saved");
}

/** Deletes one video (its row, original upload and converted files). Titles already using it simply lose their video. */
export async function deleteAssetAction(fd: FormData) {
  const { locale } = await gate(fd, WRITERS);
  const assetId = z.uuid().safeParse(fd.get("assetId"));
  const id = z.uuid().safeParse(fd.get("id"));
  if (!assetId.success || !id.success) return fail(locale, "/titles", "notFound");
  const back = `/titles/${id.data}`;
  const svc = adminClient();
  if (!svc) return fail(locale, back, "NOT_AUTHORISED");
  const { data: a } = await svc
    .from("video_assets")
    .select("id,provider,r2_prefix,title_id,episode_id,status,episodes(status)")
    .eq("id", assetId.data)
    .maybeSingle();
  if (!a) return fail(locale, back, "notFound");
  // A published title must keep its video: unpublish it first.
  if (a.title_id && a.status === "ready") {
    const { data: t } = await svc
      .from("titles")
      .select("status")
      .eq("id", a.title_id)
      .maybeSingle();
    if (t?.status === "published") return fail(locale, back, "PUBLISHED_NEEDS_VIDEO");
  }
  if (a.episode_id && a.status === "ready" && a.episodes?.status === "published")
    return fail(locale, back, "PUBLISHED_NEEDS_VIDEO");
  if (a.provider === "r2hls") {
    const store = r2();
    if (store) await store.deleteAsset(a.r2_prefix, a.id).catch(() => undefined);
  }
  await svc.from("video_assets").delete().eq("id", a.id);
  return ok(locale, back, "saved");
}

/** TEST MODE only: attaches the bundled sample clip. Video rows are server-only writes, so the service role is used after the role check. */
export async function addMockVideoAction(fd: FormData) {
  const { locale } = await gate(fd, WRITERS);
  const id = z.uuid().safeParse(fd.get("id"));
  const ep = z.uuid().safeParse(fd.get("episodeId"));
  if (!id.success) return fail(locale, "/titles", "notFound");
  const back = `/titles/${id.data}`;
  const svc = adminClient();
  if (!svc || getEnv().APP_ENV === "production") return fail(locale, back, "NOT_AUTHORISED");
  const { error } = await svc.from("video_assets").insert({
    ...(ep.success ? { episode_id: ep.data } : { title_id: id.data }),
    kind: "main",
    status: "ready",
    provider: "mock",
    duration_s: 12,
    source_filename: "sample-test-clip",
  });
  if (error) return fail(locale, back, errorCode(error.message, error.code));
  return ok(locale, back, "videoAdded");
}

export async function addMockSubtitlesAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, TRANSLATORS);
  const id = z.uuid().safeParse(fd.get("id"));
  const ep = z.uuid().safeParse(fd.get("episodeId"));
  if (!id.success) return fail(locale, "/titles", "notFound");
  const back = `/titles/${id.data}`;
  if (getEnv().APP_ENV === "production") return fail(locale, back, "NOT_AUTHORISED");
  const rows = ["en", "fr"].map((l) => ({
    ...(ep.success ? { episode_id: ep.data } : { title_id: id.data }),
    locale: l,
    r2_key: `mock:${l}`,
    source: "machine" as const,
    status: "draft_machine" as const,
  }));
  const { error } = await ctx.db.from("subtitle_tracks").insert(rows);
  if (error) return fail(locale, back, errorCode(error.message, error.code));
  return ok(locale, back, "subsAdded");
}

/**
 * Uploads a caption file (.vtt or .srt). A person supplied it, so it goes live at once; machine drafts still need approval.
 * A new file replaces the captions in the same language.
 */
export async function uploadSubtitleAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, TRANSLATORS);
  const id = z.uuid().safeParse(fd.get("id"));
  const epRaw = str(fd, "episodeId");
  const ep = epRaw ? z.uuid().safeParse(epRaw) : null;
  if (!id.success || (ep && !ep.success)) return fail(locale, "/titles", "notFound");
  const back = `/titles/${id.data}`;
  const lang = z.enum(CAPTION_LOCALES).safeParse(fd.get("lang"));
  const file = fd.get("file");
  if (!lang.success || !(file instanceof File) || file.size === 0 || file.size > 1_000_000)
    return fail(locale, back, "CAPTIONS_INVALID");
  const bytes = await file.arrayBuffer();
  let source: string;
  try {
    source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Older subtitle tools save Western European text in this encoding.
    source = new TextDecoder("windows-1252").decode(bytes);
  }
  const vtt = toVtt(source);
  if (!vtt) return fail(locale, back, "CAPTIONS_INVALID");
  if (ep && !(await ownEpisode(ctx, id.data, ep.data!))) return fail(locale, back, "notFound");
  const store = r2();
  if (!store) return fail(locale, back, "STORAGE_UNAVAILABLE");

  const scope = ep ? { episode_id: ep.data! } : { title_id: id.data };
  const old = ctx.db.from("subtitle_tracks").select("id,r2_key").eq("locale", lang.data);
  const { data: previous } = await (ep
    ? old.eq("episode_id", ep.data!)
    : old.eq("title_id", id.data));
  const key = `${CAPTION_PREFIX}${randomUUID()}.vtt`;
  try {
    await store.putText(key, vtt, "text/vtt; charset=utf-8");
  } catch {
    return fail(locale, back, "STORAGE_UNAVAILABLE");
  }
  const { error } = await ctx.db.from("subtitle_tracks").insert({
    ...scope,
    locale: lang.data,
    r2_key: key,
    source: "human",
    status: "approved",
    reviewed_by: ctx.session.userId,
    reviewed_at: new Date().toISOString(),
  });
  if (error) {
    await store.deleteKey(key).catch(() => undefined);
    return fail(locale, back, errorCode(error.message, error.code));
  }
  for (const p of previous ?? []) {
    await ctx.db.from("subtitle_tracks").delete().eq("id", p.id);
    if (p.r2_key?.startsWith(CAPTION_PREFIX))
      await store.deleteKey(p.r2_key).catch(() => undefined);
  }
  return ok(locale, back, "subsUploaded");
}

export async function deleteSubtitleAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, TRANSLATORS);
  const id = z.uuid().safeParse(fd.get("id"));
  const sub = z.uuid().safeParse(fd.get("subId"));
  if (!id.success || !sub.success) return fail(locale, "/titles", "invalid");
  const back = `/titles/${id.data}`;
  const { data, error } = await ctx.db
    .from("subtitle_tracks")
    .delete()
    .eq("id", sub.data)
    .select("r2_key")
    .maybeSingle();
  if (error) return fail(locale, back, errorCode(error.message, error.code));
  if (data?.r2_key?.startsWith(CAPTION_PREFIX))
    await r2()
      ?.deleteKey(data.r2_key)
      .catch(() => undefined);
  return ok(locale, back, "saved");
}

export async function reviewSubtitleAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, TRANSLATORS);
  const id = z.uuid().safeParse(fd.get("id"));
  const sub = z.uuid().safeParse(fd.get("subId"));
  const decision = z.enum(["approved", "rejected"]).safeParse(fd.get("decision"));
  if (!id.success || !sub.success || !decision.success) return fail(locale, "/titles", "invalid");
  const back = `/titles/${id.data}`;
  const { error } = await ctx.db
    .from("subtitle_tracks")
    .update({
      status: decision.data,
      reviewed_by: ctx.session.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", sub.data);
  if (error) return fail(locale, back, errorCode(error.message, error.code));
  return ok(locale, back, "subsApproved");
}

// ------------------------------------------------------------------ finance

const FINANCE: Role[] = ["super_admin", "finance"];

export async function savePriceAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, FINANCE);
  const id = z.uuid().safeParse(fd.get("id"));
  const amount = z.coerce.number().int().min(0).max(1_000_000_000).safeParse(fd.get("amountMinor"));
  if (!id.success || !amount.success) return fail(locale, "/plans", "invalid");
  const { error } = await ctx.db
    .from("plan_prices")
    .update({ amount_minor: amount.data, is_placeholder: fd.get("confirmed") !== "on" })
    .eq("id", id.data);
  if (error) return fail(locale, "/plans", errorCode(error.message, error.code));
  return ok(locale, "/plans", "priceSaved");
}

const promoSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,24}$/),
    kind: z.enum(["percent", "amount"]),
    value: z.coerce.number().int().min(1).max(1_000_000_000),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    max: z.coerce.number().int().min(1).max(1_000_000).optional(),
  })
  .refine((v) => (v.kind === "percent" ? v.value <= 90 : Boolean(v.currency)));

export async function createPromoAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, FINANCE);
  const parsed = promoSchema.safeParse({
    code: fd.get("code"),
    kind: fd.get("kind"),
    value: fd.get("value"),
    currency: str(fd, "currency") || undefined,
    max: str(fd, "max") || undefined,
  });
  if (!parsed.success) return fail(locale, "/promos", "invalid");
  const v = parsed.data;
  const planId = z.uuid().safeParse(fd.get("planId"));
  const { error } = await ctx.db.from("promo_codes").insert({
    code: v.code,
    ...(v.kind === "percent"
      ? { percent_off: v.value }
      : { amount_off_minor: v.value, currency: v.currency! }),
    plan_id: planId.success ? planId.data : null,
    max_redemptions: v.max ?? null,
    expires_at: optDate(fd, "expiresAt"),
    created_by: ctx.session.userId,
  });
  if (error) return fail(locale, "/promos", errorCode(error.message, error.code));
  return ok(locale, "/promos", "promoCreated");
}

export async function setPromoActiveAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, FINANCE);
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return fail(locale, "/promos", "invalid");
  const { error } = await ctx.db
    .from("promo_codes")
    .update({ is_active: fd.get("active") === "1" })
    .eq("id", id.data);
  if (error) return fail(locale, "/promos", errorCode(error.message, error.code));
  return ok(locale, "/promos", "saved");
}

export async function refundAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, FINANCE);
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return fail(locale, "/transactions", "invalid");
  const svc = adminClient();
  if (!svc) return fail(locale, "/transactions", "generic");
  const { data, error } = await svc.rpc("refund_transaction", {
    p_tx: id.data,
    p_actor: ctx.session.userId,
    p_reason: str(fd, "reason"),
  });
  if (error) return fail(locale, "/transactions", errorCode(error.message, error.code));
  if (!data) return fail(locale, "/transactions", "invalid");
  return ok(locale, "/transactions", "refunded");
}

// ------------------------------------------------------------------ partners (Release 2 portal)

const PARTNER_ADMINS: Role[] = ["super_admin", "content_admin"];

/** Invite a partner: the account must already exist (they signed up); creates the partner row and grants the `partner` role. */
export async function invitePartnerAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, PARTNER_ADMINS);
  const email = z.email().safeParse(str(fd, "email").toLowerCase());
  const name = str(fd, "name").slice(0, 120);
  if (!email.success || !name) return fail(locale, "/partners", "invalid");
  const admin = adminClient();
  if (!admin) return fail(locale, "/partners", "generic");
  let userId: string | undefined;
  for (let page = 1; page <= 10 && !userId; page++) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    userId = data.users.find((u) => u.email?.toLowerCase() === email.data)?.id;
    if (!data.users.length || data.users.length < 200) break;
  }
  if (!userId) return fail(locale, "/partners", "notFound");
  const { error } = await ctx.db.from("partners").insert({ account_id: userId, name });
  if (error) return fail(locale, "/partners", errorCode(error.message, error.code));
  // Granting the role needs super_admin under RLS; the service role is used only after the gate above passed.
  const { error: roleErr } = await admin
    .from("user_roles")
    .insert({ user_id: userId, role: "partner", granted_by: ctx.session.userId });
  if (roleErr && !/duplicate|user_roles_active_uq/.test(roleErr.message))
    return fail(locale, "/partners", errorCode(roleErr.message, roleErr.code));
  return ok(locale, "/partners", "partnerInvited");
}

export async function setPartnerStatusAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, PARTNER_ADMINS);
  const id = z.uuid().safeParse(fd.get("id"));
  const status = z.enum(["active", "suspended"]).safeParse(fd.get("status"));
  if (!id.success || !status.success) return fail(locale, "/partners", "invalid");
  const { error } = await ctx.db.from("partners").update({ status: status.data }).eq("id", id.data);
  if (error) return fail(locale, "/partners", errorCode(error.message, error.code));
  return ok(locale, "/partners", "saved");
}

export async function reviewSubmissionAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, PARTNER_ADMINS);
  const id = z.uuid().safeParse(fd.get("id"));
  const status = z
    .enum(["in_review", "changes_requested", "approved", "rejected"])
    .safeParse(fd.get("status"));
  if (!id.success || !status.success) return fail(locale, "/partners", "invalid");
  const note = optStr(fd, "note");
  if ((status.data === "changes_requested" || status.data === "rejected") && !note)
    return fail(locale, "/partners", "invalid");
  const { error } = await ctx.db
    .from("partner_submissions")
    .update({ status: status.data, review_note: note })
    .eq("id", id.data);
  if (error) return fail(locale, "/partners", errorCode(error.message, error.code));
  return ok(locale, "/partners", "reviewed");
}

/** Turn an approved submission into a DRAFT title owned by the partner. Publishing still needs rights, video and (kids) review. */
export async function createTitleFromSubmissionAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, PARTNER_ADMINS);
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return fail(locale, "/partners", "invalid");
  const { data: s } = await ctx.db
    .from("partner_submissions")
    .select("*")
    .eq("id", id.data)
    .single();
  if (!s || s.status !== "approved" || s.title_id) return fail(locale, "/partners", "invalid");
  const kids = s.type === "kids_film" || s.type === "kids_series";
  const base =
    s.title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 100) || "title";
  const slug = `${base}-${randomUUID().slice(0, 6)}`;
  const { data: t, error } = await ctx.db
    .from("titles")
    .insert({
      type: s.type,
      slug,
      original_title: s.title,
      original_locale: s.original_locale,
      year: s.year,
      age_rating: kids ? "10" : "all",
      is_kids_safe: kids,
      kids_review_status: kids ? "pending" : "none",
      partner_id: s.partner_id,
      created_by: ctx.session.userId,
    })
    .select("id")
    .single();
  if (error || !t) return fail(locale, "/partners", errorCode(error?.message, error?.code));
  await ctx.db.from("title_translations").insert({
    title_id: t.id,
    locale: s.original_locale,
    title: s.title,
    synopsis: s.synopsis,
    source: "original",
  });
  await ctx.db.from("access_rules").insert({ title_id: t.id, requirement: "plan" });
  await ctx.db.from("partner_submissions").update({ title_id: t.id }).eq("id", s.id);
  return ok(locale, `/titles/${t.id}`, "created");
}

// ------------------------------------------------------------------ live events (Release 3)

const LIVE_ADMINS: Role[] = ["super_admin", "content_admin"];

export async function createLiveEventAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, LIVE_ADMINS);
  const schema = z.object({
    slug: z.string().regex(SLUG).max(100),
    title: z.string().min(1).max(200),
    description: z.string().max(4000).nullable(),
    startsAt: z.string().min(1),
    requirement: z.enum(["free", "plan"]),
    ageRating: z.enum(AGE_RATINGS),
    rightsHolder: z.string().max(200).nullable(),
  });
  const p = schema.safeParse({
    slug: str(fd, "slug").toLowerCase(),
    title: str(fd, "title"),
    description: optStr(fd, "description"),
    startsAt: str(fd, "startsAt"),
    requirement: fd.get("requirement"),
    ageRating: fd.get("ageRating"),
    rightsHolder: optStr(fd, "rightsHolder"),
  });
  const startsAt = optDate(fd, "startsAt");
  const endsAt = optDate(fd, "endsAt");
  if (!p.success || !startsAt) return fail(locale, "/live", "invalid");
  const { data, error } = await ctx.db
    .from("live_events")
    .insert({
      slug: p.data.slug,
      title: p.data.title,
      description: p.data.description,
      starts_at: startsAt,
      ends_at: endsAt,
      requirement: p.data.requirement,
      age_rating: p.data.ageRating,
      rights_holder: p.data.rightsHolder,
      rights_confirmed: fd.get("rightsConfirmed") === "on",
      is_demo: fd.get("demo") === "on",
      created_by: ctx.session.userId,
    })
    .select("id")
    .single();
  if (error || !data) return fail(locale, "/live", errorCode(error?.message, error?.code));
  return ok(locale, "/live", "saved");
}

export async function saveLiveStreamAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, LIVE_ADMINS);
  const id = z.uuid().safeParse(fd.get("id"));
  const url = str(fd, "url");
  const mock = url === "mock";
  if (!id.success || !(mock || /^https:\/\/\S+$/.test(url)))
    return fail(locale, "/live", "invalid");
  if (mock && getEnv().APP_ENV === "production") return fail(locale, "/live", "invalid");
  const { error } = await ctx.db.from("live_event_streams").upsert({
    event_id: id.data,
    provider: mock ? "mock" : "external",
    playback_url: url,
    updated_at: new Date().toISOString(),
  });
  if (error) return fail(locale, "/live", errorCode(error.message, error.code));
  return ok(locale, "/live", "saved");
}

export async function setLiveStatusAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, LIVE_ADMINS);
  const id = z.uuid().safeParse(fd.get("id"));
  const status = z.enum(["scheduled", "live", "ended", "cancelled"]).safeParse(fd.get("status"));
  if (!id.success || !status.success) return fail(locale, "/live", "invalid");
  const patch: { status: string; rights_confirmed?: boolean; ends_at?: string } = {
    status: status.data,
  };
  if (fd.get("rightsConfirmed") === "on") patch.rights_confirmed = true;
  if (status.data === "ended") patch.ends_at = new Date().toISOString();
  const { error } = await ctx.db.from("live_events").update(patch).eq("id", id.data);
  if (error) return fail(locale, "/live", errorCode(error.message, error.code));
  return ok(locale, "/live", "saved");
}

export async function setLiveChatAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, LIVE_ADMINS);
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return fail(locale, "/live", "invalid");
  const { error } = await ctx.db
    .from("live_events")
    .update({ chat_enabled: fd.get("on") === "1" })
    .eq("id", id.data);
  if (error) return fail(locale, "/live", errorCode(error.message, error.code));
  return ok(locale, "/live", "saved");
}

/** Hide one chat message; with ban=1 the author also cannot post again in this event. Both are audited by the database. */
export async function moderateChatAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, LIVE_ADMINS);
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return fail(locale, "/live", "invalid");
  const { data: m } = await ctx.db
    .from("live_chat_messages")
    .select("id,event_id,account_id")
    .eq("id", id.data)
    .maybeSingle();
  if (!m) return fail(locale, "/live", "notFound");
  const { error } = await ctx.db
    .from("live_chat_messages")
    .update({ hidden_at: new Date().toISOString(), hidden_by: ctx.session.userId })
    .eq("id", m.id);
  if (error) return fail(locale, "/live", errorCode(error.message, error.code));
  if (fd.get("ban") === "1" && m.account_id) {
    await ctx.db.from("live_chat_bans").upsert(
      {
        event_id: m.event_id,
        account_id: m.account_id,
        banned_by: ctx.session.userId,
        reason: str(fd, "reason").slice(0, 200) || null,
      },
      { onConflict: "event_id,account_id", ignoreDuplicates: true },
    );
  }
  return ok(locale, "/live", "saved");
}

export async function banChatAuthorAction(fd: FormData) {
  fd.set("ban", "1");
  return moderateChatAction(fd);
}

export async function setLiveReplayAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, LIVE_ADMINS);
  const id = z.uuid().safeParse(fd.get("id"));
  const slug = str(fd, "slug");
  if (!id.success || (slug && !SLUG.test(slug))) return fail(locale, "/live", "invalid");
  let titleId: string | null = null;
  if (slug) {
    const { data } = await ctx.db.from("titles").select("id").eq("slug", slug).maybeSingle();
    if (!data) return fail(locale, "/live", "notFound");
    titleId = data.id;
  }
  const { error } = await ctx.db
    .from("live_events")
    .update({ replay_title_id: titleId })
    .eq("id", id.data);
  if (error) return fail(locale, "/live", errorCode(error.message, error.code));
  return ok(locale, "/live", "saved");
}

// ------------------------------------------------------------------ community moderation

/** Staff decision on reported content: keep it (visible again) or remove it (hidden for everyone). Audited in the database. */
export async function moderateContentAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const v = z
    .object({
      kind: z.enum(["post", "comment"]),
      id: z.uuid(),
      decision: z.enum(["kept", "removed"]),
    })
    .safeParse({ kind: fd.get("kind"), id: fd.get("id"), decision: fd.get("decision") });
  if (!v.success) return fail(locale, "/moderation", "invalid");
  const { error } = await ctx.db.rpc("moderate_content", {
    p_kind: v.data.kind,
    p_id: v.data.id,
    p_decision: v.data.decision,
  });
  if (error) return fail(locale, "/moderation", errorCode(error.message, error.code));
  return ok(locale, "/moderation", "saved");
}

// ------------------------------------------------------------------ support

const SUPPORT: Role[] = ["super_admin", "support_agent"];

export async function replyTicketAdminAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, SUPPORT);
  const id = z.uuid().safeParse(fd.get("id"));
  const body = z.string().trim().min(1).max(5000).safeParse(fd.get("body"));
  if (!id.success || !body.success) return fail(locale, "/support", "invalid");
  const { error } = await ctx.db
    .from("support_replies")
    .insert({ ticket_id: id.data, author_id: ctx.session.userId, is_staff: true, body: body.data });
  if (error)
    return done(locale, "/support", { t: id.data, err: errorCode(error.message, error.code) });
  await ctx.db
    .from("support_tickets")
    .update({
      status: "pending",
      assigned_to: ctx.session.userId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id.data);
  return done(locale, "/support", { t: id.data, ok: "ticketReplied" });
}

export async function setTicketStatusAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, SUPPORT);
  const id = z.uuid().safeParse(fd.get("id"));
  const status = z.enum(["open", "pending", "resolved", "closed"]).safeParse(fd.get("status"));
  if (!id.success || !status.success) return fail(locale, "/support", "invalid");
  const { error } = await ctx.db
    .from("support_tickets")
    .update({ status: status.data, updated_at: new Date().toISOString() })
    .eq("id", id.data);
  if (error) return fail(locale, "/support", errorCode(error.message, error.code));
  return done(locale, "/support", { t: id.data, ok: "ticketUpdated" });
}

// ------------------------------------------------------------------ bulk title actions

/** Applies one status change to many titles. Each title still passes the database publishing guard; failures are counted, not hidden. */
export async function bulkTitlesAction(fd: FormData) {
  const { locale, ctx } = await gate(fd, WRITERS);
  const ids = z.array(z.uuid()).max(200).safeParse(fd.getAll("ids").map(String));
  const op = z
    .enum(["review", "publish", "unpublish", "archive", "delete"])
    .safeParse(fd.get("op"));
  if (!ids.success || ids.data.length === 0 || !op.success)
    return fail(locale, "/titles", "invalid");
  let okCount = 0;
  let failed = 0;
  for (const id of ids.data) {
    const q =
      op.data === "delete"
        ? ctx.db
            .from("titles")
            .update({ deleted_at: new Date().toISOString() })
            .eq("id", id)
            .eq("status", "draft")
        : ctx.db.from("titles").update({ status: STATUS_BY_INTENT[op.data] }).eq("id", id);
    const { error, data } = await q.select("id");
    if (error || !data?.length) failed++;
    else okCount++;
  }
  return done(locale, "/titles", { ok: "bulk", n: String(okCount), failed: String(failed) });
}
