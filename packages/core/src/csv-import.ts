import { AGE_RATINGS, type AgeRating } from "./entitlements";

/** RFC 4180-style CSV reader: quoted fields, doubled quotes, CRLF/LF, UTF-8 BOM. Returns rows of cells. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

export const IMPORT_TYPES = [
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
export type ImportType = (typeof IMPORT_TYPES)[number];

export interface ImportTitle {
  slug: string;
  type: ImportType;
  originalTitle: string;
  originalLocale: string;
  year: number | null;
  ageRating: AgeRating;
  free: boolean;
  tagline: string | null;
  synopsis: string | null;
}

export interface ImportRowReport {
  /** 1-based line number in the file (header is line 1). */
  line: number;
  slug: string;
  errors: string[];
  warnings: string[];
}

export const MAX_IMPORT_ROWS = 500;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const LOCALE = /^[a-zA-Z]{2,3}(-[a-zA-Z]{2,4})?$/;
const REQUIRED = ["slug", "type", "title"] as const;
const KNOWN = [
  "slug",
  "type",
  "title",
  "locale",
  "year",
  "age_rating",
  "free",
  "tagline",
  "synopsis",
] as const;

export interface ImportValidation {
  /** Problems with the file as a whole (missing columns, too many rows). Nothing is imported when set. */
  fileErrors: string[];
  unknownColumns: string[];
  rows: ImportRowReport[];
  valid: ImportTitle[];
}

/** Validates CSV text against the title-import format. Pure: `existingSlugs` comes from the database. */
export function validateTitleImport(
  text: string,
  existingSlugs: ReadonlySet<string>,
): ImportValidation {
  const out: ImportValidation = { fileErrors: [], unknownColumns: [], rows: [], valid: [] };
  const table = parseCsv(text);
  if (table.length === 0) {
    out.fileErrors.push("EMPTY");
    return out;
  }
  const header = table[0]!.map((h) => h.trim().toLowerCase());
  const missing = REQUIRED.filter((c) => !header.includes(c));
  if (missing.length) out.fileErrors.push(...missing.map((m) => `MISSING_COLUMN:${m}`));
  out.unknownColumns = header.filter((h) => h && !(KNOWN as readonly string[]).includes(h));
  const body = table.slice(1);
  if (body.length === 0) out.fileErrors.push("NO_ROWS");
  if (body.length > MAX_IMPORT_ROWS) out.fileErrors.push("TOO_MANY_ROWS");
  if (out.fileErrors.length) return out;

  const idx = (name: string) => header.indexOf(name);
  const seen = new Set<string>();
  body.forEach((cells, i) => {
    const get = (name: string) => (idx(name) >= 0 ? (cells[idx(name)] ?? "").trim() : "");
    const rep: ImportRowReport = {
      line: i + 2,
      slug: get("slug").toLowerCase(),
      errors: [],
      warnings: [],
    };
    const slug = rep.slug;
    const type = get("type").toLowerCase();
    const title = get("title");
    const locale = get("locale") || "en";
    const yearRaw = get("year");
    const age = (get("age_rating") || "all").toLowerCase();
    const freeRaw = get("free").toLowerCase();

    if (!SLUG.test(slug) || slug.length > 120) rep.errors.push("SLUG");
    else if (existingSlugs.has(slug)) rep.errors.push("SLUG_EXISTS");
    else if (seen.has(slug)) rep.errors.push("SLUG_DUPLICATE");
    if (!(IMPORT_TYPES as readonly string[]).includes(type)) rep.errors.push("TYPE");
    if (title.length < 1 || title.length > 200) rep.errors.push("TITLE");
    if (!LOCALE.test(locale)) rep.errors.push("LOCALE");
    let year: number | null = null;
    if (yearRaw !== "") {
      year = /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : NaN;
      if (!Number.isInteger(year) || year < 1900 || year > 2100) rep.errors.push("YEAR");
    }
    if (!(AGE_RATINGS as readonly string[]).includes(age)) rep.errors.push("AGE_RATING");
    if (!["", "true", "false", "yes", "no", "1", "0"].includes(freeRaw)) rep.errors.push("FREE");
    const tagline = get("tagline");
    const synopsis = get("synopsis");
    if (tagline.length > 200) rep.errors.push("TAGLINE");
    if (synopsis.length > 4000) rep.errors.push("SYNOPSIS");
    const kids = type === "kids_film" || type === "kids_series";
    if (
      kids &&
      !["all", "7", "10"].includes(age) &&
      (AGE_RATINGS as readonly string[]).includes(age)
    )
      rep.warnings.push("KIDS_AGE_CAPPED");

    if (SLUG.test(slug)) seen.add(slug);
    out.rows.push(rep);
    if (rep.errors.length === 0)
      out.valid.push({
        slug,
        type: type as ImportType,
        originalTitle: title,
        originalLocale: locale,
        year,
        ageRating: (kids && !["all", "7", "10"].includes(age) ? "10" : age) as AgeRating,
        free: ["true", "yes", "1"].includes(freeRaw),
        tagline: tagline || null,
        synopsis: synopsis || null,
      });
  });
  return out;
}
