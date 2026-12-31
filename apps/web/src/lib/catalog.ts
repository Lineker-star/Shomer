import "server-only";
import {
  type DurationFilter,
  fallbackChain,
  type HomeItem,
  homeOrder,
  matchesDuration,
  pickTranslation,
  rankSimilar,
  type RecFacts,
  type RecReason,
  targets,
} from "@shomer/core";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { getEnv } from "@/env";
import { publicArtworkUrl } from "./artwork-url";
import { getActiveProfile, type ViewerProfile } from "./session";
import { publicClient } from "./supabase";

/** Public catalogue reads. Everything here runs as the anonymous role, so RLS guarantees drafts never appear. */

export type ContentType =
  | "film"
  | "series"
  | "music_video"
  | "kids_film"
  | "kids_series"
  | "documentary"
  | "teaching"
  | "short"
  | "trailer";

export type AgeRating = "all" | "7" | "10" | "13" | "16";
export const AGE_ORDER: AgeRating[] = ["all", "7", "10", "13", "16"];

export interface CardModel {
  slug: string;
  type: ContentType;
  title: string;
  tagline: string | null;
  year: number | null;
  ageRating: AgeRating;
  isFree: boolean;
  isKids: boolean;
  isDemo: boolean;
  /** Kids-safe flag AND an approved kids review (the only titles a kids profile may see). */
  kidsApproved: boolean;
  /** Public URL of the card image (poster, else thumbnail), when artwork was uploaded. */
  imageSrc?: string;
  /** Wide 16:9 artwork for billboards, when uploaded. */
  backdropSrc?: string;
}

export type CatalogResult<T> =
  { ok: true; data: T } | { ok: false; reason: "unconfigured" | "error" };

export const KIDS_TYPES: ContentType[] = ["kids_film", "kids_series"];
export const FILM_TYPES: ContentType[] = ["film", "documentary", "short", "teaching"];
export const SERIES_TYPES: ContentType[] = ["series"];
export const MUSIC_TYPES: ContentType[] = ["music_video"];

/** Demo content is shown outside production, or in production only when explicitly allowed. */
export function showDemoContent(): boolean {
  const env = getEnv();
  return env.APP_ENV !== "production" || env.ALLOW_DEMO_CONTENT === "true";
}

interface TitleRow {
  slug: string;
  type: ContentType;
  original_title: string;
  original_locale: string;
  year: number | null;
  age_rating: AgeRating;
  is_free: boolean;
  is_kids_safe: boolean;
  kids_review_status: string;
  is_demo: boolean;
  featured_rank: number | null;
  published_at: string | null;
  title_translations: { locale: string; title: string; tagline: string | null }[];
  artwork?: { kind: string; variants: unknown }[] | null;
}

const CARD_SELECT =
  "slug,type,original_title,original_locale,year,age_rating,is_free,is_kids_safe,kids_review_status,is_demo,featured_rank,published_at,title_translations(locale,title,tagline),artwork(kind,variants)";

/** Pages render in parallel with the layout's locale check, so never trust the raw route param. */
const safe = (locale: string) => (isLocale(locale) ? locale : DEFAULT_LOCALE);

function cardImage(row: TitleRow): string | undefined {
  const art =
    row.artwork?.find((a) => a.kind === "poster") ?? row.artwork?.find((a) => a.kind === "thumb");
  const variants = (art?.variants ?? {}) as Record<string, string>;
  const key = variants["320"] ?? Object.values(variants)[0];
  return key ? (publicArtworkUrl(getEnv().NEXT_PUBLIC_SUPABASE_URL, key) ?? undefined) : undefined;
}

function artUrl(row: Pick<TitleRow, "artwork">, kind: string, width: string): string | undefined {
  const variants = (row.artwork?.find((a) => a.kind === kind)?.variants ?? {}) as Record<
    string,
    string
  >;
  const key = variants[width] ?? Object.values(variants).at(-1);
  return key ? (publicArtworkUrl(getEnv().NEXT_PUBLIC_SUPABASE_URL, key) ?? undefined) : undefined;
}

function toCard(row: TitleRow, locale: string): CardModel {
  const tr = pickTranslation(row.title_translations, fallbackChain(locale, row.original_locale));
  return {
    slug: row.slug,
    type: row.type,
    title: tr?.title ?? row.original_title,
    tagline: tr?.tagline ?? null,
    year: row.year,
    ageRating: row.age_rating,
    isFree: row.is_free,
    isKids: row.is_kids_safe,
    isDemo: row.is_demo,
    kidsApproved: row.is_kids_safe && row.kids_review_status === "approved",
    imageSrc: cardImage(row),
    backdropSrc: artUrl(row, "backdrop", "1280"),
  };
}

/** Query-layer enforcement of the active profile (SPEC 9.7). decideAccess() repeats this on detail/playback. */
export function allowedForProfile(card: CardModel, profile: ViewerProfile | null): boolean {
  if (!profile) return true;
  if (profile.isKids && !card.kidsApproved) return false;
  return AGE_ORDER.indexOf(card.ageRating) <= AGE_ORDER.indexOf(profile.maxAgeRating);
}

export type SortKey = "newest" | "az" | "featured";

export interface ExploreQuery {
  types?: ContentType[];
  /** "africa" = made in Africa; "world" = at least one non-African country. */
  region?: "africa" | "world";
  genre?: string;
  maxAge?: AgeRating;
  access?: "free" | "paid";
  year?: number;
  theme?: string;
  /** ISO country code of a country the title was made in. */
  country?: string;
  /** Spoken language: the original language or one of the audio tracks. */
  language?: string;
  /** Language of approved captions (on the title or on any published episode). */
  subtitles?: string;
  duration?: DurationFilter;
  /** Only titles with a file that can be saved to a device. */
  downloadable?: boolean;
  sort?: SortKey;
  offset?: number;
  limit?: number;
}

const MAX_ROWS = 500;

type FilterRow = TitleRow & {
  duration_s: number | null;
  title_audio_tracks?: { locale: string }[];
  subtitle_tracks?: { locale: string }[];
  series_seasons?: { episodes: { subtitle_tracks: { locale: string }[] }[] }[];
};

export async function exploreTitles(
  rawLocale: string,
  q: ExploreQuery = {},
): Promise<CatalogResult<{ items: CardModel[]; total: number; nextOffset: number | null }>> {
  const locale = safe(rawLocale);
  const db = publicClient();
  if (!db) return { ok: false, reason: "unconfigured" };
  const profile = await getActiveProfile();

  const needsGenre = Boolean(q.genre);
  const needsRegion = Boolean(q.region);
  const select = [
    CARD_SELECT,
    needsGenre ? "title_genres!inner(genres!inner(slug))" : "",
    needsRegion ? "title_countries!inner(countries!inner(region))" : "",
    q.theme ? "title_themes!inner(themes!inner(slug))" : "",
    q.country ? "made_in:title_countries!inner(country_code)" : "",
    q.language ? "title_audio_tracks(locale)" : "",
    // Visitors only ever receive approved captions and published episodes (RLS).
    q.subtitles ? "subtitle_tracks(locale),series_seasons(episodes(subtitle_tracks(locale)))" : "",
    q.duration ? "duration_s" : "",
  ]
    .filter(Boolean)
    .join(",");

  let query = db.from("titles").select(select).eq("status", "published").is("deleted_at", null);
  if (!showDemoContent()) query = query.eq("is_demo", false);
  if (q.types?.length) query = query.in("type", q.types);
  if (q.genre) query = query.eq("title_genres.genres.slug", q.genre);
  if (q.theme) query = query.eq("title_themes.themes.slug", q.theme);
  if (q.country) query = query.eq("made_in.country_code", q.country);
  if (q.region === "africa") query = query.like("title_countries.countries.region", "%Africa");
  if (q.region === "world")
    query = query.not("title_countries.countries.region", "like", "%Africa");
  if (profile?.isKids) query = query.eq("is_kids_safe", true).eq("kids_review_status", "approved");
  const limits = [q.maxAge, profile?.maxAgeRating].filter((a): a is AgeRating => a !== undefined);
  if (limits.length > 0) {
    const cap = Math.min(...limits.map((a) => AGE_ORDER.indexOf(a)));
    query = query.in("age_rating", AGE_ORDER.slice(0, cap + 1));
  }
  if (q.access) query = query.eq("is_free", q.access === "free");
  if (q.year) query = query.eq("year", q.year);

  const [{ data, error }, savable] = await Promise.all([
    query.order("published_at", { ascending: false }).limit(MAX_ROWS),
    q.downloadable ? db.rpc("downloadable_titles") : null,
  ]);
  if (error || !data || savable?.error) return { ok: false, reason: "error" };
  const canSave = savable ? new Set(savable.data) : null;
  const matches = (r: FilterRow) =>
    (!q.language ||
      r.original_locale === q.language ||
      Boolean(r.title_audio_tracks?.some((a) => a.locale === q.language))) &&
    (!q.subtitles ||
      Boolean(r.subtitle_tracks?.some((s) => s.locale === q.subtitles)) ||
      Boolean(
        r.series_seasons?.some((s) =>
          s.episodes.some((e) => e.subtitle_tracks.some((x) => x.locale === q.subtitles)),
        ),
      )) &&
    (!q.duration || matchesDuration(r.duration_s, q.duration)) &&
    (!canSave || canSave.has(r.slug));

  // Region/genre inner joins can repeat a title; de-duplicate by slug.
  const seen = new Set<string>();
  const rows = (data as unknown as FilterRow[]).filter(
    (r) => !seen.has(r.slug) && seen.add(r.slug) && matches(r),
  );
  const cards = rows.map((r) => ({ card: toCard(r, locale), row: r }));

  const collator = new Intl.Collator(locale);
  const sort = q.sort ?? "newest";
  if (sort === "az") cards.sort((a, b) => collator.compare(a.card.title, b.card.title));
  else if (sort === "featured")
    cards.sort(
      (a, b) =>
        (a.row.featured_rank ?? Number.MAX_SAFE_INTEGER) -
          (b.row.featured_rank ?? Number.MAX_SAFE_INTEGER) ||
        collator.compare(a.card.title, b.card.title),
    );
  // "newest" already ordered by the database.

  const limit = Math.min(Math.max(q.limit ?? 24, 1), 60);
  const offset = Math.max(q.offset ?? 0, 0);
  const page = cards.slice(offset, offset + limit).map((c) => c.card);
  const next = offset + limit < cards.length ? offset + limit : null;
  return { ok: true, data: { items: page, total: cards.length, nextOffset: next } };
}

export interface ExploreFacets {
  languages: string[];
  subtitles: string[];
  countries: string[];
  years: number[];
  themes: { slug: string; name: string }[];
}

/** The filter choices that lead somewhere: only values found on visible titles. */
export async function getExploreFacets(rawLocale: string): Promise<ExploreFacets> {
  const none = { languages: [], subtitles: [], countries: [], years: [], themes: [] };
  const locale = safe(rawLocale);
  const db = publicClient();
  if (!db) return none;
  const [f, th] = await Promise.all([
    db.rpc("explore_facets", { p_demo: showDemoContent() }),
    db.from("themes").select("slug,theme_translations(locale,name)").order("sort"),
  ]);
  if (!f.data) return none;
  const facets = f.data as unknown as Omit<ExploreFacets, "themes"> & { themes: string[] };
  return {
    ...facets,
    themes: (th.data ?? [])
      .filter((x) => facets.themes.includes(x.slug))
      .map((x) => ({
        slug: x.slug,
        name: pickTranslation(x.theme_translations, fallbackChain(locale, "en"))?.name ?? x.slug,
      })),
  };
}

export interface HomeRails {
  featured: CardModel[];
  films: CardModel[];
  series: CardModel[];
  kids: CardModel[];
  music: CardModel[];
  africa: CardModel[];
  world: CardModel[];
  newest: CardModel[];
}

export async function getHomeRails(locale: string): Promise<CatalogResult<HomeRails>> {
  const take = (r: Awaited<ReturnType<typeof exploreTitles>>) => (r.ok ? r.data.items : null);
  const [featured, films, series, kids, music, africa, world, newest] = await Promise.all([
    exploreTitles(locale, { sort: "featured", limit: 6 }),
    exploreTitles(locale, { types: FILM_TYPES, limit: 12 }),
    exploreTitles(locale, { types: SERIES_TYPES, limit: 12 }),
    exploreTitles(locale, { types: KIDS_TYPES, limit: 12 }),
    exploreTitles(locale, { types: MUSIC_TYPES, limit: 12 }),
    exploreTitles(locale, { region: "africa", limit: 12 }),
    exploreTitles(locale, { region: "world", limit: 12 }),
    exploreTitles(locale, { limit: 12 }),
  ]);
  const all = [featured, films, series, kids, music, africa, world, newest];
  const first = all.find((r) => !r.ok);
  if (first && !first.ok) return first;
  return {
    ok: true,
    data: {
      featured: take(featured)!,
      films: take(films)!,
      series: take(series)!,
      kids: take(kids)!,
      music: take(music)!,
      africa: take(africa)!,
      world: take(world)!,
      newest: take(newest)!,
    },
  };
}

export async function searchTitles(
  locale: string,
  term: string,
  maxAge: AgeRating = "16",
  limit = 24,
): Promise<CatalogResult<CardModel[]>> {
  const db = publicClient();
  if (!db) return { ok: false, reason: "unconfigured" };
  const profile = await getActiveProfile();
  const cap = Math.min(AGE_ORDER.indexOf(maxAge), AGE_ORDER.indexOf(profile?.maxAgeRating ?? "16"));
  const { data, error } = await db.rpc("search_catalog", {
    q: term.slice(0, 80),
    loc: locale,
    max_age: AGE_ORDER[cap]!,
    lim: limit,
  });
  if (error || !data) return { ok: false, reason: "error" };
  const demo = showDemoContent();
  return {
    ok: true,
    data: data
      .filter((r) => demo || !r.is_demo)
      .filter((r) => !profile?.isKids || r.is_kids_safe)
      .map((r) => ({
        slug: r.slug,
        type: r.type as ContentType,
        title: r.title,
        tagline: r.tagline,
        year: r.year,
        ageRating: r.age_rating as AgeRating,
        isFree: r.is_free,
        isKids: r.is_kids_safe,
        isDemo: r.is_demo,
        kidsApproved: r.is_kids_safe,
      })),
  };
}

export async function listGenres(locale: string): Promise<{ slug: string; name: string }[]> {
  const db = publicClient();
  if (!db) return [];
  const { data } = await db
    .from("genres")
    .select("slug,sort,genre_translations(locale,name)")
    .order("sort");
  return (data ?? []).map((g) => ({
    slug: g.slug,
    name: pickTranslation(g.genre_translations, fallbackChain(locale, "en"))?.name ?? g.slug,
  }));
}

export interface EpisodeModel {
  id: string;
  season: number;
  number: number;
  title: string;
  synopsis: string | null;
  durationS: number | null;
}

export interface TitleDetail extends CardModel {
  posterSrc?: string;
  backdropSrc?: string;
  synopsis: string | null;
  durationS: number | null;
  advisories: string[];
  genres: string[];
  themes: string[];
  countries: string[];
  audio: { locale: string; original: boolean }[];
  credits: { role: string; name: string; character: string | null; artistSlug: string | null }[];
  bibleRefs: string[];
  requirement: "free" | "plan" | "rental" | "purchase";
  episodes: EpisodeModel[];
  translatedLocales: string[];
  originalLocale: string;
}

interface DetailRow extends TitleRow {
  duration_s: number | null;
  advisories: string[];
  title_translations: {
    locale: string;
    title: string;
    tagline: string | null;
    synopsis: string | null;
  }[];
  title_genres: {
    genres: { slug: string; genre_translations: { locale: string; name: string }[] } | null;
  }[];
  title_themes: {
    themes: { slug: string; theme_translations: { locale: string; name: string }[] } | null;
  }[];
  title_countries: { countries: { code: string; name: string } | null }[];
  title_audio_tracks: { locale: string; is_original: boolean }[];
  title_credits: {
    role: string;
    character: string | null;
    sort: number;
    people: { name: string; verified: boolean } | null;
    artists: { name: string; slug: string } | null;
  }[];
  bible_references: { reference: string }[];
  /** One rule per title (unique), so PostgREST returns an object, or null when the title has none. */
  access_rules: { requirement: "free" | "plan" | "rental" | "purchase" } | null;
  series_seasons: {
    number: number;
    episodes: {
      id: string;
      number: number;
      duration_s: number | null;
      status: string;
      episode_translations: { locale: string; title: string; synopsis: string | null }[];
    }[];
  }[];
}

const DETAIL_SELECT = `slug,type,original_title,original_locale,year,duration_s,age_rating,advisories,is_free,is_kids_safe,kids_review_status,is_demo,featured_rank,published_at,
title_translations(locale,title,tagline,synopsis),
artwork(kind,variants),
title_genres(genres(slug,genre_translations(locale,name))),
title_themes(themes(slug,theme_translations(locale,name))),
title_countries(countries(code,name)),
title_audio_tracks(locale,is_original),
title_credits(role,character,sort,people(name,verified),artists(name,slug)),
bible_references(reference),
access_rules(requirement),
series_seasons(number,episodes(id,number,duration_s,status,episode_translations(locale,title,synopsis)))`;

export async function getTitleDetail(
  locale: string,
  slug: string,
): Promise<CatalogResult<TitleDetail | null>> {
  const db = publicClient();
  if (!db) return { ok: false, reason: "unconfigured" };
  const { data, error } = await db
    .from("titles")
    .select(DETAIL_SELECT)
    .eq("slug", slug)
    .eq("status", "published")
    .is("deleted_at", null)
    .maybeSingle();
  if (error) return { ok: false, reason: "error" };
  if (!data) return { ok: true, data: null };
  const row = data as unknown as DetailRow;
  if (row.is_demo && !showDemoContent()) return { ok: true, data: null };

  const chain = fallbackChain(locale, row.original_locale);
  const tr = pickTranslation(row.title_translations, chain);
  const episodes: EpisodeModel[] = row.series_seasons
    .flatMap((s) =>
      s.episodes
        .filter((e) => e.status === "published")
        .map((e) => {
          const et = pickTranslation(e.episode_translations, chain);
          return {
            id: e.id,
            season: s.number,
            number: e.number,
            title: et?.title ?? `${e.number}`,
            synopsis: et?.synopsis ?? null,
            durationS: e.duration_s,
          };
        }),
    )
    .sort((a, b) => a.season - b.season || a.number - b.number);

  return {
    ok: true,
    data: {
      ...toCard(row, locale),
      posterSrc: artUrl(row, "poster", "640"),
      backdropSrc: artUrl(row, "backdrop", "1280"),
      synopsis: tr?.synopsis ?? null,
      durationS: row.duration_s,
      advisories: row.advisories,
      genres: row.title_genres.flatMap((g) =>
        g.genres
          ? [pickTranslation(g.genres.genre_translations, chain)?.name ?? g.genres.slug]
          : [],
      ),
      themes: row.title_themes.flatMap((t) =>
        t.themes
          ? [pickTranslation(t.themes.theme_translations, chain)?.name ?? t.themes.slug]
          : [],
      ),
      countries: row.title_countries.flatMap((c) => (c.countries ? [c.countries.name] : [])),
      audio: row.title_audio_tracks.map((a) => ({ locale: a.locale, original: a.is_original })),
      // Only verified people are shown (SPEC 9.5); artists are curated entities.
      credits: row.title_credits
        .sort((a, b) => a.sort - b.sort)
        .flatMap((c) => {
          const name = c.artists?.name ?? (c.people?.verified ? c.people.name : null);
          return name
            ? [{ role: c.role, name, character: c.character, artistSlug: c.artists?.slug ?? null }]
            : [];
        }),
      bibleRefs: row.bible_references.map((b) => b.reference),
      requirement: row.access_rules?.requirement ?? (row.is_free ? "free" : "plan"),
      episodes,
      translatedLocales: row.title_translations.map((t) => t.locale),
      originalLocale: row.original_locale,
    },
  };
}

const REC_SELECT = `${CARD_SELECT},title_genres(genres(slug)),title_themes(themes(slug)),title_countries(countries(code)),title_credits(artists(slug))`;

interface RecRow extends TitleRow {
  title_genres: { genres: { slug: string } | null }[];
  title_themes: { themes: { slug: string } | null }[];
  title_countries: { countries: { code: string } | null }[];
  title_credits: { artists: { slug: string } | null }[];
}

const facts = (r: RecRow): RecFacts => ({
  slug: r.slug,
  type: r.type,
  originalLocale: r.original_locale,
  genres: r.title_genres.flatMap((x) => (x.genres ? [x.genres.slug] : [])),
  themes: r.title_themes.flatMap((x) => (x.themes ? [x.themes.slug] : [])),
  countries: r.title_countries.flatMap((x) => (x.countries ? [x.countries.code] : [])),
  artistSlugs: r.title_credits.flatMap((x) => (x.artists ? [x.artists.slug] : [])),
  featuredRank: r.featured_rank,
});

/**
 * Explainable "more like this" (SPEC 9.14 v1): weighted overlap of genre/theme/artist/language/country, filtered for the
 * active profile. Returns the shared reasons of the best match so the rail can say why it is shown.
 */
export async function getRelated(
  locale: string,
  detail: { slug: string },
): Promise<{ cards: CardModel[]; reasons: RecReason[] }> {
  const db = publicClient();
  if (!db) return { cards: [], reasons: [] };
  const profile = await getActiveProfile();
  let q = db.from("titles").select(REC_SELECT).eq("status", "published").is("deleted_at", null);
  if (!showDemoContent()) q = q.eq("is_demo", false);
  const { data } = await q.limit(300);
  const rows = (data ?? []) as unknown as RecRow[];
  const seed = rows.find((r) => r.slug === detail.slug);
  if (!seed) return { cards: [], reasons: [] };
  const eligible = rows.filter((r) => allowedForProfile(toCard(r, locale), profile));
  const ranked = rankSimilar(facts(seed), eligible.map(facts), 6);
  const bySlug = new Map(eligible.map((r) => [r.slug, r]));
  return {
    cards: ranked.flatMap((x) => {
      const r = bySlug.get(x.slug);
      return r ? [toCard(r, locale)] : [];
    }),
    reasons: ranked[0]?.reasons ?? [],
  };
}

/**
 * "Viewers also watched": k-anonymous co-viewing from the database (a pair needs at least 5 distinct non-kids profiles).
 * Only titles this profile may see are returned, in popularity order.
 */
export async function getAlsoWatched(rawLocale: string, slug: string): Promise<CardModel[]> {
  const locale = safe(rawLocale);
  const db = publicClient();
  if (!db) return [];
  const { data: me } = await db.from("titles").select("id").eq("slug", slug).maybeSingle();
  if (!me) return [];
  const { data: pairs } = await db.rpc("also_watched", { p_title: me.id, p_min: 5 });
  if (!pairs || pairs.length === 0) return [];
  const profile = await getActiveProfile();
  let q = db
    .from("titles")
    .select(`id,${CARD_SELECT}`)
    .in(
      "id",
      pairs.map((p) => p.title_id),
    )
    .eq("status", "published")
    .is("deleted_at", null);
  if (!showDemoContent()) q = q.eq("is_demo", false);
  const { data } = await q;
  const rows = (data ?? []) as unknown as TitleRow[];
  const order = new Map(pairs.map((p, i) => [p.title_id, i]));
  return rows
    .map((r) => ({ r, c: toCard(r, locale) }))
    .filter(({ c }) => allowedForProfile(c, profile))
    .sort(
      (a, b) =>
        (order.get((a.r as unknown as { id: string }).id) ?? 99) -
        (order.get((b.r as unknown as { id: string }).id) ?? 99),
    )
    .map(({ c }) => c)
    .slice(0, 6);
}

export async function listPublishedSlugs(): Promise<{ slug: string; updatedAt: string | null }[]> {
  const db = publicClient();
  if (!db) return [];
  let q = db
    .from("titles")
    .select("slug,updated_at")
    .eq("status", "published")
    .is("deleted_at", null);
  if (!showDemoContent()) q = q.eq("is_demo", false);
  const { data } = await q.limit(5000);
  return (data ?? []).map((t) => ({ slug: t.slug, updatedAt: t.updated_at }));
}

export interface HomePlan {
  order: HomeItem[];
  /** Rows made from collections, by slug. */
  collections: Map<string, { name: string; cards: CardModel[] }>;
  /** Titles of the hero campaign meant for this visitor; empty = the usual featured titles. */
  hero: CardModel[];
}

/** The home page as arranged by the editors for this visitor's language and country. */
export async function getHomePlan(rawLocale: string, country: string | null): Promise<HomePlan> {
  const locale = safe(rawLocale);
  const visitor = { locale, country };
  const db = publicClient();
  if (!db) return { order: homeOrder([], [], visitor), collections: new Map(), hero: [] };
  let q = db
    .from("collections")
    .select(
      `slug,kind,sort,home_sort,locales,countries,collection_translations(locale,name),collection_items(sort,titles(${CARD_SELECT}))`,
    )
    .eq("is_published", true)
    .or("home_sort.not.is.null,kind.eq.hero")
    .order("sort");
  if (!showDemoContent()) q = q.eq("is_demo", false);
  const [rails, cols, profile] = await Promise.all([
    db.from("home_rails").select("key,sort,is_visible"),
    q,
    getActiveProfile(),
  ]);
  const list = (cols.data ?? []).map((c) => ({
    ...c,
    cards: (c.collection_items as unknown as { sort: number; titles: TitleEmbed }[])
      .sort((a, b) => a.sort - b.sort)
      .flatMap((i) => (i.titles && (showDemoContent() || !i.titles.is_demo) ? [i.titles] : []))
      .map((t) => toCard(t, locale))
      .filter((c) => allowedForProfile(c, profile)),
  }));
  return {
    order: homeOrder(
      (rails.data ?? []).map((r) => ({ key: r.key, sort: r.sort, visible: r.is_visible })),
      list
        .filter((c) => c.kind !== "hero")
        .map((c) => ({
          slug: c.slug,
          homeSort: c.home_sort,
          locales: c.locales,
          countries: c.countries,
        })),
      visitor,
    ),
    collections: new Map(
      list.map((c) => [
        c.slug,
        {
          name:
            pickTranslation(c.collection_translations, fallbackChain(locale, "en"))?.name ?? c.slug,
          cards: c.cards,
        },
      ]),
    ),
    hero:
      list.find((c) => c.kind === "hero" && c.cards.length > 0 && targets(c, visitor))?.cards ?? [],
  };
}

export interface ComingSoonItem {
  slug: string;
  title: string;
  tagline: string | null;
  type: ContentType;
  publishAt: string;
  imageSrc?: string;
}

/** Scheduled titles the staff chose to announce, soonest first, within the limits of the active profile. */
export async function getComingSoon(rawLocale: string): Promise<ComingSoonItem[]> {
  const locale = safe(rawLocale);
  const db = publicClient();
  if (!db) return [];
  const [{ data }, profile] = await Promise.all([
    db.rpc("coming_soon", { p_limit: 24 }),
    getActiveProfile(),
  ]);
  return (data ?? [])
    .filter((r) => showDemoContent() || !r.is_demo)
    .filter(
      (r) =>
        !profile ||
        ((!profile.isKids || r.kids_approved) &&
          AGE_ORDER.indexOf(r.age_rating as AgeRating) <= AGE_ORDER.indexOf(profile.maxAgeRating)),
    )
    .map((r) => {
      const tr = pickTranslation(
        r.translations as unknown as { locale: string; title: string; tagline: string | null }[],
        fallbackChain(locale, r.original_locale),
      );
      const poster = (r.poster ?? {}) as Record<string, string>;
      const key = poster["320"] ?? Object.values(poster)[0];
      return {
        slug: r.slug,
        title: tr?.title ?? r.original_title,
        tagline: tr?.tagline ?? null,
        type: r.type as ContentType,
        publishAt: r.publish_at,
        imageSrc: key
          ? (publicArtworkUrl(getEnv().NEXT_PUBLIC_SUPABASE_URL, key) ?? undefined)
          : undefined,
      };
    });
}

export interface CollectionDetail {
  slug: string;
  name: string;
  description: string | null;
  cards: CardModel[];
}

type TitleEmbed = TitleRow | null;

export async function listCollections(
  rawLocale: string,
): Promise<{ slug: string; name: string }[]> {
  const locale = safe(rawLocale);
  const db = publicClient();
  if (!db) return [];
  let q = db
    .from("collections")
    .select("slug,sort,is_demo,collection_translations(locale,name)")
    .eq("is_published", true)
    .order("sort");
  if (!showDemoContent()) q = q.eq("is_demo", false);
  const { data } = await q;
  return (data ?? []).map((c) => ({
    slug: c.slug,
    name: pickTranslation(c.collection_translations, fallbackChain(locale, "en"))?.name ?? c.slug,
  }));
}

export async function getCollection(
  rawLocale: string,
  slug: string,
): Promise<CatalogResult<(CollectionDetail & { isDemo: boolean }) | null>> {
  const locale = safe(rawLocale);
  const db = publicClient();
  if (!db) return { ok: false, reason: "unconfigured" };
  const { data, error } = await db
    .from("collections")
    .select(
      `slug,is_demo,collection_translations(locale,name,description),collection_items(sort,titles(${CARD_SELECT}))`,
    )
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();
  if (error) return { ok: false, reason: "error" };
  if (!data || (data.is_demo && !showDemoContent())) return { ok: true, data: null };
  const tr = pickTranslation(data.collection_translations, fallbackChain(locale, "en"));
  const demo = showDemoContent();
  const profile = await getActiveProfile();
  const items = (data.collection_items as unknown as { sort: number; titles: TitleEmbed }[])
    .filter((i) => i.titles && (demo || !i.titles.is_demo))
    .sort((a, b) => a.sort - b.sort);
  return {
    ok: true,
    data: {
      slug: data.slug,
      isDemo: data.is_demo,
      name: tr?.name ?? data.slug,
      description: tr?.description ?? null,
      cards: items
        .map((i) => toCard(i.titles!, locale))
        .filter((c) => allowedForProfile(c, profile)),
    },
  };
}

export interface ArtistDetail {
  slug: string;
  name: string;
  kind: string;
  bio: string | null;
  isDemo: boolean;
  photoSrc?: string;
  cards: CardModel[];
}

export async function getArtist(
  rawLocale: string,
  slug: string,
): Promise<CatalogResult<ArtistDetail | null>> {
  const locale = safe(rawLocale);
  const db = publicClient();
  if (!db) return { ok: false, reason: "unconfigured" };
  const { data, error } = await db
    .from("artists")
    .select(
      `slug,kind,name,is_demo,artwork(kind,variants),artist_translations(locale,name,bio),title_credits(titles(${CARD_SELECT}))`,
    )
    .eq("slug", slug)
    .maybeSingle();
  if (error) return { ok: false, reason: "error" };
  if (!data || (data.is_demo && !showDemoContent())) return { ok: true, data: null };
  const tr = pickTranslation(data.artist_translations, fallbackChain(locale, "en"));
  const demo = showDemoContent();
  const profile = await getActiveProfile();
  const seen = new Set<string>();
  const cards = (data.title_credits as unknown as { titles: TitleEmbed }[])
    .flatMap((c) => (c.titles && (demo || !c.titles.is_demo) ? [c.titles] : []))
    .filter((t) => !seen.has(t.slug) && seen.add(t.slug))
    .map((t) => toCard(t, locale))
    .filter((c) => allowedForProfile(c, profile));
  return {
    ok: true,
    data: {
      slug: data.slug,
      kind: data.kind,
      isDemo: data.is_demo,
      name: tr?.name ?? data.name,
      bio: tr?.bio ?? null,
      photoSrc: artUrl(data as unknown as Pick<TitleRow, "artwork">, "thumb", "320"),
      cards,
    },
  };
}

export async function listCollectionAndArtistSlugs(): Promise<{
  collections: string[];
  artists: string[];
}> {
  const db = publicClient();
  if (!db) return { collections: [], artists: [] };
  const demo = showDemoContent();
  const [c, a] = await Promise.all([
    db.from("collections").select("slug,is_demo").eq("is_published", true),
    db.from("artists").select("slug,is_demo"),
  ]);
  return {
    collections: (c.data ?? []).filter((x) => demo || !x.is_demo).map((x) => x.slug),
    artists: (a.data ?? []).filter((x) => demo || !x.is_demo).map((x) => x.slug),
  };
}

/** The active profile's My List (RLS: only the owner of the profile can read its rows). */
export async function getMyList(rawLocale: string, profileId: string): Promise<CardModel[]> {
  const locale = safe(rawLocale);
  const { userClient } = await import("./supabase-server");
  const db = await userClient();
  if (!db) return [];
  const { data } = await db
    .from("list_items")
    .select(`added_at,titles(${CARD_SELECT})`)
    .eq("profile_id", profileId)
    .order("added_at", { ascending: false });
  const demo = showDemoContent();
  return ((data ?? []) as unknown as { titles: TitleEmbed }[])
    .flatMap((r) => (r.titles && (demo || !r.titles.is_demo) ? [r.titles] : []))
    .map((t) => toCard(t, locale));
}

/** Titles the profile liked or loved, loved first. */
export async function getLikedTitles(rawLocale: string, profileId: string): Promise<CardModel[]> {
  const locale = safe(rawLocale);
  const { userClient } = await import("./supabase-server");
  const db = await userClient();
  if (!db) return [];
  const { data } = await db
    .from("title_ratings")
    .select(`rating,updated_at,titles(${CARD_SELECT})`)
    .eq("profile_id", profileId)
    .in("rating", [1, 2])
    .order("rating", { ascending: false })
    .order("updated_at", { ascending: false });
  const demo = showDemoContent();
  return ((data ?? []) as unknown as { titles: TitleEmbed }[])
    .flatMap((r) => (r.titles && (demo || !r.titles.is_demo) ? [r.titles] : []))
    .map((t) => toCard(t, locale));
}

export async function isInMyList(profileId: string, slug: string): Promise<boolean> {
  const { userClient } = await import("./supabase-server");
  const db = await userClient();
  if (!db) return false;
  const { data } = await db
    .from("list_items")
    .select("title_id,titles!inner(slug)")
    .eq("profile_id", profileId)
    .eq("titles.slug", slug)
    .maybeSingle();
  return data !== null;
}

/** The active profile's rating of a title: -1 dislike, 1 like, 2 love, or null. */
export async function getMyRating(profileId: string, slug: string): Promise<number | null> {
  const { userClient } = await import("./supabase-server");
  const db = await userClient();
  if (!db) return null;
  const { data } = await db
    .from("title_ratings")
    .select("rating,titles!inner(slug)")
    .eq("profile_id", profileId)
    .eq("titles.slug", slug)
    .maybeSingle();
  return data?.rating ?? null;
}

/** Slugs the profile marked "not for me": hidden from its personalised rails. */
export async function getDislikedSlugs(profileId: string): Promise<Set<string>> {
  const { userClient } = await import("./supabase-server");
  const db = await userClient();
  if (!db) return new Set();
  const { data } = await db
    .from("title_ratings")
    .select("titles!inner(slug)")
    .eq("profile_id", profileId)
    .eq("rating", -1);
  return new Set(
    (data ?? []).flatMap((r) => (r.titles ? [(r.titles as { slug: string }).slug] : [])),
  );
}

export interface ContinueItem {
  card: CardModel;
  progress: number;
  episodeId: string | null;
  progressId: string;
}

/** Most recent unfinished items of the active profile (RLS: owner only), filtered again for kids / age limits. */
export async function getContinueWatching(
  rawLocale: string,
  profile: ViewerProfile,
): Promise<ContinueItem[]> {
  const locale = safe(rawLocale);
  const { userClient } = await import("./supabase-server");
  const db = await userClient();
  if (!db) return [];
  const { data } = await db
    .from("watch_progress")
    .select(`id,position_s,duration_s,episode_id,titles(${CARD_SELECT})`)
    .eq("profile_id", profile.id)
    .eq("completed", false)
    .gte("position_s", 10)
    .order("updated_at", { ascending: false })
    .limit(12);
  const demo = showDemoContent();
  return (
    (data ?? []) as unknown as {
      id: string;
      position_s: number;
      duration_s: number | null;
      episode_id: string | null;
      titles: TitleEmbed;
    }[]
  ).flatMap((r) => {
    if (!r.titles || (!demo && r.titles.is_demo)) return [];
    const card = toCard(r.titles, locale);
    if (!allowedForProfile(card, profile)) return [];
    return [
      {
        card,
        episodeId: r.episode_id,
        progressId: r.id,
        progress: r.duration_s ? Math.min(100, Math.round((r.position_s / r.duration_s) * 100)) : 0,
      },
    ];
  });
}

/** History-based rail (SPEC 9.14): similar to the most recently watched title, with its name for the "Because you watched…" label. */
export async function getBecauseYouWatched(
  rawLocale: string,
  profile: ViewerProfile,
): Promise<{ title: string; cards: CardModel[] } | null> {
  const locale = safe(rawLocale);
  const { userClient } = await import("./supabase-server");
  const db = await userClient();
  if (!db) return null;
  const { data } = await db
    .from("watch_history")
    .select(`titles(${CARD_SELECT})`)
    .eq("profile_id", profile.id)
    .order("watched_at", { ascending: false })
    .limit(1);
  const seed = (data as unknown as { titles: TitleRow | null }[] | null)?.[0]?.titles;
  if (!seed) return null;
  const related = await getRelated(locale, { slug: seed.slug });
  if (related.cards.length === 0) return null;
  return { title: toCard(seed, locale).title, cards: related.cards };
}

/** "Popular this week": real viewing only, k-anonymous in SQL (≥3 distinct non-kids profiles), never padded with fake data. */
export async function getPopularThisWeek(rawLocale: string): Promise<CardModel[]> {
  const locale = safe(rawLocale);
  const db = publicClient();
  if (!db) return [];
  const { data: pop } = await db.rpc("popular_titles", { p_days: 7, p_min_viewers: 3 });
  const ids = (pop ?? []).map((r) => r.title_id);
  if (ids.length === 0) return [];
  const profile = await getActiveProfile();
  let q = db
    .from("titles")
    .select(`id,${CARD_SELECT}`)
    .in("id", ids)
    .eq("status", "published")
    .is("deleted_at", null);
  if (!showDemoContent()) q = q.eq("is_demo", false);
  if (profile?.isKids) q = q.eq("is_kids_safe", true).eq("kids_review_status", "approved");
  const { data } = await q;
  const order = new Map(ids.map((id, i) => [id, i]));
  const rows = ((data ?? []) as unknown as (TitleRow & { id: string })[])
    .sort((x, y) => (order.get(x.id) ?? 0) - (order.get(y.id) ?? 0))
    .map((r) => toCard(r, locale))
    .filter((c) => allowedForProfile(c, profile));
  return rows.slice(0, 12);
}

/** Series the active profile follows that got an episode in the last 30 days. */
export async function getNewEpisodesFromFollowed(
  rawLocale: string,
  profile: ViewerProfile,
): Promise<CardModel[]> {
  const locale = safe(rawLocale);
  const { userClient } = await import("./supabase-server");
  const db = await userClient();
  if (!db) return [];
  const { data: f } = await db
    .from("follows")
    .select("series_title_id")
    .eq("profile_id", profile.id)
    .not("series_title_id", "is", null);
  const ids = (f ?? []).map((r) => r.series_title_id!).filter(Boolean);
  if (ids.length === 0) return [];
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data: eps } = await db
    .from("episodes")
    .select("series_seasons!inner(series_title_id)")
    .eq("status", "published")
    .gte("published_at", since)
    .in("series_seasons.series_title_id", ids);
  const fresh = [
    ...new Set(
      (eps ?? []).map(
        (e) =>
          (e as unknown as { series_seasons: { series_title_id: string } }).series_seasons
            .series_title_id,
      ),
    ),
  ];
  if (fresh.length === 0) return [];
  const { data } = await db
    .from("titles")
    .select(CARD_SELECT)
    .in("id", fresh)
    .eq("status", "published")
    .is("deleted_at", null);
  return ((data ?? []) as unknown as TitleRow[])
    .map((r) => toCard(r, locale))
    .filter((c) => allowedForProfile(c, profile));
}

export async function isFollowingSeries(profileId: string, slug: string): Promise<boolean> {
  const { userClient } = await import("./supabase-server");
  const db = await userClient();
  if (!db) return false;
  const { data: t } = await db.from("titles").select("id").eq("slug", slug).maybeSingle();
  if (!t) return false;
  const { data } = await db
    .from("follows")
    .select("profile_id")
    .eq("profile_id", profileId)
    .eq("series_title_id", t.id)
    .maybeSingle();
  return Boolean(data);
}

export async function isFollowingArtist(profileId: string, artistSlug: string): Promise<boolean> {
  const { userClient } = await import("./supabase-server");
  const db = await userClient();
  if (!db) return false;
  const { data: a } = await db.from("artists").select("id").eq("slug", artistSlug).maybeSingle();
  if (!a) return false;
  const { data } = await db
    .from("follows")
    .select("profile_id")
    .eq("profile_id", profileId)
    .eq("artist_id", a.id)
    .maybeSingle();
  return Boolean(data);
}

export interface PlaylistSummary {
  id: string;
  name: string;
  count: number;
}

export async function listPlaylists(): Promise<PlaylistSummary[]> {
  const { userClient } = await import("./supabase-server");
  const db = await userClient();
  if (!db) return [];
  const { data } = await db
    .from("playlists")
    .select("id,name,playlist_items(title_id)")
    .order("created_at", { ascending: false });
  return (
    (data ?? []) as unknown as {
      id: string;
      name: string;
      playlist_items: { title_id: string }[];
    }[]
  ).map((r) => ({ id: r.id, name: r.name, count: r.playlist_items.length }));
}

export async function getPlaylist(
  rawLocale: string,
  id: string,
  profile: ViewerProfile | null,
): Promise<{ name: string; cards: CardModel[] } | null> {
  const locale = safe(rawLocale);
  const { userClient } = await import("./supabase-server");
  const db = await userClient();
  if (!db || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await db
    .from("playlists")
    .select(`name,playlist_items(position,titles(${CARD_SELECT}))`)
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const items = data as unknown as {
    name: string;
    playlist_items: { position: number; titles: TitleRow | null }[];
  };
  const demo = showDemoContent();
  return {
    name: items.name,
    cards: items.playlist_items
      .sort((a, b) => a.position - b.position)
      .flatMap((i) => (i.titles && (demo || !i.titles.is_demo) ? [toCard(i.titles, locale)] : []))
      .filter((c) => allowedForProfile(c, profile)),
  };
}

/** What viewers in the visitor's own country are opening most (coarse country from the edge, aggregated counts only). Empty when too few viewers. */
export async function getPopularInCountry(
  rawLocale: string,
  country: string | null,
): Promise<CardModel[]> {
  const locale = safe(rawLocale);
  const db = publicClient();
  if (!db || !country || !/^[A-Za-z]{2}$/.test(country)) return [];
  const { data: pop } = await db.rpc("popular_in_country", {
    p_country: country,
    p_days: 14,
    p_limit: 12,
  });
  const slugs = (pop ?? []).map((r) => r.title_slug);
  if (slugs.length < 3) return [];
  const profile = await getActiveProfile();
  let q = db
    .from("titles")
    .select(`id,${CARD_SELECT}`)
    .in("slug", slugs)
    .eq("status", "published")
    .is("deleted_at", null);
  if (!showDemoContent()) q = q.eq("is_demo", false);
  if (profile?.isKids) q = q.eq("is_kids_safe", true).eq("kids_review_status", "approved");
  const { data } = await q;
  const order = new Map(slugs.map((s, i) => [s, i]));
  return ((data ?? []) as unknown as TitleRow[])
    .sort((x, y) => (order.get(x.slug) ?? 0) - (order.get(y.slug) ?? 0))
    .map((r) => toCard(r, locale))
    .filter((c) => allowedForProfile(c, profile));
}
