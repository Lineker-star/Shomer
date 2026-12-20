import { fallbackChain, pickTranslation, type AgeRating } from "@shomer/core";
import { locale } from "./i18n";
import { SUPABASE_URL } from "./config";
import { supabase } from "./supabase";

/** Public catalogue reads through RLS (drafts never visible). Kids profiles additionally require an approved kids review. */
export type TitleType =
  | "film"
  | "series"
  | "music_video"
  | "kids_film"
  | "kids_series"
  | "documentary"
  | "teaching"
  | "short"
  | "trailer";

export interface Card {
  slug: string;
  type: TitleType;
  title: string;
  tagline: string | null;
  year: number | null;
  ageRating: AgeRating;
  isFree: boolean;
  kidsApproved: boolean;
  imageUrl: string | null;
}

interface Row {
  slug: string;
  type: TitleType;
  original_title: string;
  original_locale: string;
  year: number | null;
  age_rating: AgeRating;
  is_free: boolean;
  is_kids_safe: boolean;
  kids_review_status: string;
  title_translations: {
    locale: string;
    title: string;
    tagline: string | null;
    synopsis: string | null;
  }[];
  artwork: { kind: string; variants: unknown }[] | null;
}

const SELECT =
  "slug,type,original_title,original_locale,year,age_rating,is_free,is_kids_safe,kids_review_status,title_translations(locale,title,tagline,synopsis),artwork(kind,variants)";
const AGE: AgeRating[] = ["all", "7", "10", "13", "16"];

function image(r: Row): string | null {
  const a =
    r.artwork?.find((x) => x.kind === "poster") ?? r.artwork?.find((x) => x.kind === "thumb");
  const v = (a?.variants ?? {}) as Record<string, string>;
  const key = v["320"] ?? Object.values(v)[0];
  return key ? `${SUPABASE_URL.replace(/\/$/, "")}/storage/v1/object/public/artwork/${key}` : null;
}

function toCard(r: Row): Card {
  const tr = pickTranslation(r.title_translations, fallbackChain(locale, r.original_locale));
  return {
    slug: r.slug,
    type: r.type,
    title: tr?.title ?? r.original_title,
    tagline: tr?.tagline ?? null,
    year: r.year,
    ageRating: r.age_rating,
    isFree: r.is_free,
    kidsApproved: r.is_kids_safe && r.kids_review_status === "approved",
    imageUrl: image(r),
  };
}

export interface Viewer {
  isKids: boolean;
  maxAgeRating: AgeRating;
}

const allowed = (c: Card, v: Viewer | null) =>
  !v || ((!v.isKids || c.kidsApproved) && AGE.indexOf(c.ageRating) <= AGE.indexOf(v.maxAgeRating));

export async function listTitles(
  v: Viewer | null,
  opts: { types?: TitleType[]; q?: string; limit?: number } = {},
): Promise<Card[]> {
  let q = supabase.from("titles").select(SELECT).eq("status", "published");
  if (opts.types) q = q.in("type", opts.types);
  if (opts.q) q = q.ilike("original_title", `%${opts.q.replace(/[%_,()]/g, " ").trim()}%`);
  const { data, error } = await q
    .order("published_at", { ascending: false })
    .limit(opts.limit ?? 40);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Row[]).map(toCard).filter((c) => allowed(c, v));
}

export interface EpisodeItem {
  id: string;
  season: number;
  number: number;
  title: string;
}

export interface Detail {
  card: Card;
  synopsis: string | null;
  episodes: EpisodeItem[];
}

export async function getDetail(slug: string, v: Viewer | null): Promise<Detail | null> {
  const { data } = await supabase
    .from("titles")
    .select(
      `${SELECT},series_seasons(number,episodes(id,number,status,episode_translations(locale,title)))`,
    )
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (!data) return null;
  const row = data as unknown as Row & {
    series_seasons: {
      number: number;
      episodes: {
        id: string;
        number: number;
        status: string;
        episode_translations: { locale: string; title: string }[];
      }[];
    }[];
  };
  const card = toCard(row);
  if (!allowed(card, v)) return null;
  const synopsis =
    pickTranslation(row.title_translations, fallbackChain(locale, row.original_locale))?.synopsis ??
    null;
  const chain = fallbackChain(locale, row.original_locale);
  const episodes: EpisodeItem[] = (row.series_seasons ?? [])
    .flatMap((s) =>
      s.episodes
        .filter((e) => e.status === "published")
        .map((e) => ({
          id: e.id,
          season: s.number,
          number: e.number,
          title: pickTranslation(e.episode_translations, chain)?.title ?? `${e.number}`,
        })),
    )
    .sort((x, y) => x.season - y.season || x.number - y.number);
  return { card, synopsis, episodes };
}
