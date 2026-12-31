/** Catalogue rules shared by the admin pages, the public pages and their tests. */

// ---------------------------------------------------------------- credits
export const CREDIT_ROLES = [
  "actor",
  "performer",
  "choir",
  "host",
  "speaker",
  "narrator",
  "director",
  "writer",
  "producer",
  "composer",
  "editor",
  "camera",
  "sound",
  "crew",
] as const;
export type CreditRole = (typeof CREDIT_ROLES)[number];
export const isCreditRole = (v: unknown): v is CreditRole =>
  (CREDIT_ROLES as readonly unknown[]).includes(v);

// ---------------------------------------------------------------- explore: length
export const DURATION_FILTERS = ["short", "medium", "long"] as const;
export type DurationFilter = (typeof DURATION_FILTERS)[number];
/** short: under 30 min, medium: 30 to 90 min, long: over 90 min. An unknown length matches no filter. */
export function matchesDuration(seconds: number | null, f: DurationFilter): boolean {
  if (!seconds || seconds <= 0) return false;
  if (f === "short") return seconds < 1800;
  if (f === "medium") return seconds >= 1800 && seconds <= 5400;
  return seconds > 5400;
}

// ---------------------------------------------------------------- scheduled publishing
const MAX_AHEAD_MS = 2 * 366 * 86_400_000;
/** A publish date must be in the future and at most about two years ahead (a typing mistake otherwise). */
export function parsePublishAt(value: string, now: Date): Date | null {
  if (!value.trim()) return null;
  const d = new Date(value);
  const ahead = d.getTime() - now.getTime();
  return Number.isNaN(ahead) || ahead <= 0 || ahead > MAX_AHEAD_MS ? null : d;
}

// ---------------------------------------------------------------- home page order
/** The built-in rows of the home page, in their original order. */
export const HOME_RAILS = [
  "continue",
  "because",
  "new_episodes",
  "local",
  "top10",
  "featured",
  "films",
  "series",
  "kids",
  "music",
  "africa",
  "world",
  "newest",
] as const;
export type HomeRailKey = (typeof HOME_RAILS)[number];

export interface HomeRailSetting {
  key: string;
  sort: number;
  visible: boolean;
}
export interface HomeCollection {
  slug: string;
  /** null = not on the home page */
  homeSort: number | null;
  /** Empty = every language / country. */
  locales: string[];
  countries: string[];
}
export type HomeItem = { kind: "rail"; key: HomeRailKey } | { kind: "collection"; slug: string };

/** Is this collection meant for this visitor? A country rule never matches an unknown country. */
export function targets(
  c: Pick<HomeCollection, "locales" | "countries">,
  v: { locale: string; country: string | null },
): boolean {
  const country = v.country?.trim().toUpperCase() ?? "";
  return (
    (c.locales.length === 0 || c.locales.includes(v.locale)) &&
    (c.countries.length === 0 || c.countries.some((x) => x.toUpperCase() === country))
  );
}

/** Built-in rows and collections in the order chosen by the editors. Rows without a stored setting keep their usual place at the end. */
export function homeOrder(
  rails: HomeRailSetting[],
  collections: HomeCollection[],
  visitor: { locale: string; country: string | null },
): HomeItem[] {
  const stored = new Map(rails.map((r) => [r.key, r]));
  const last = Math.max(0, ...rails.map((r) => r.sort));
  const items: { sort: number; item: HomeItem }[] = HOME_RAILS.flatMap((key, i) => {
    const s = stored.get(key);
    if (s && !s.visible) return [];
    return [{ sort: s?.sort ?? last + i + 1, item: { kind: "rail" as const, key } }];
  });
  for (const c of collections)
    if (c.homeSort !== null && targets(c, visitor))
      items.push({ sort: c.homeSort, item: { kind: "collection", slug: c.slug } });
  // Array.prototype.sort is stable, so equal positions keep a predictable order.
  return items.sort((a, b) => a.sort - b.sort).map((x) => x.item);
}

/** Moves one id up or down and renumbers the list 10, 20, 30… Returns null when nothing changes. */
export function reorder(
  ids: string[],
  id: string,
  direction: "up" | "down",
): { id: string; sort: number }[] | null {
  const from = ids.indexOf(id);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= ids.length) return null;
  const next = [...ids];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next.map((x, i) => ({ id: x, sort: (i + 1) * 10 }));
}
