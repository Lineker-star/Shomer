import { FILM_TYPES, KIDS_TYPES, MUSIC_TYPES, SERIES_TYPES, type ContentType } from "./catalog";

/** URL-friendly category -> catalogue types (explore filters live in the URL so pages are shareable). */
export const TYPE_FILTERS = {
  films: FILM_TYPES.filter((t) => t === "film"),
  series: SERIES_TYPES,
  kids: KIDS_TYPES,
  music: MUSIC_TYPES,
  documentaries: ["documentary"] as ContentType[],
  teaching: ["teaching"] as ContentType[],
} as const;
export type TypeFilter = keyof typeof TYPE_FILTERS;
export const TYPE_FILTER_KEYS = Object.keys(TYPE_FILTERS) as TypeFilter[];

export function isTypeFilter(v: string | undefined): v is TypeFilter {
  return v !== undefined && (TYPE_FILTER_KEYS as string[]).includes(v);
}

export function cardVariant(type: ContentType): "film" | "series" | "music" | "kids" {
  if (type === "kids_film" || type === "kids_series") return "kids";
  if (type === "series") return "series";
  if (type === "music_video") return "music";
  return "film";
}

export const LEGAL_SLUGS = [
  "about",
  "contact",
  "help",
  "terms",
  "privacy",
  "kids-privacy",
  "content-policy",
  "community-guidelines",
  "takedown",
  "refund",
] as const;
export type LegalSlug = (typeof LEGAL_SLUGS)[number];
export function isLegalSlug(v: string): v is LegalSlug {
  return (LEGAL_SLUGS as readonly string[]).includes(v);
}
