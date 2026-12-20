/**
 * Explainable "more like this" (SPEC 9.14, v1): no model, just weighted overlap of catalogue facts, and every result says
 * why it was picked. Candidates must already be filtered for the viewer (rights, age, kids) by the caller.
 */
export interface RecFacts {
  slug: string;
  type: string;
  originalLocale: string;
  genres: string[];
  themes: string[];
  countries: string[];
  artistSlugs: string[];
  featuredRank?: number | null;
}

export type RecReason = "artist" | "genre" | "theme" | "language" | "country" | "type";

export interface Ranked {
  slug: string;
  score: number;
  reasons: RecReason[];
}

const W: Record<RecReason, number> = {
  artist: 5,
  genre: 3,
  theme: 2,
  language: 1.5,
  country: 1,
  type: 1,
};

const overlap = (a: string[], b: string[]) => a.filter((x) => b.includes(x)).length;

export function rankSimilar(seed: RecFacts, candidates: RecFacts[], limit = 6): Ranked[] {
  const out: Ranked[] = [];
  for (const c of candidates) {
    if (c.slug === seed.slug) continue;
    const reasons: RecReason[] = [];
    let score = 0;
    const add = (r: RecReason, n: number) => {
      if (n > 0) {
        reasons.push(r);
        score += W[r] * Math.min(n, 3);
      }
    };
    add("artist", overlap(seed.artistSlugs, c.artistSlugs));
    add("genre", overlap(seed.genres, c.genres));
    add("theme", overlap(seed.themes, c.themes));
    add("language", seed.originalLocale === c.originalLocale ? 1 : 0);
    add("country", overlap(seed.countries, c.countries));
    add("type", seed.type === c.type ? 1 : 0);
    // Language, country and type alone are too weak to call "similar": a content match is required.
    if (!reasons.some((r) => r === "artist" || r === "genre" || r === "theme")) continue;
    // Editorial pick breaks ties (lower rank = more featured).
    score += c.featuredRank != null ? Math.max(0, 0.5 - c.featuredRank / 100) : 0;
    out.push({ slug: c.slug, score, reasons });
  }
  return out.sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug)).slice(0, limit);
}
