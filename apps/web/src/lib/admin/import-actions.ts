"use server";
import { MAX_IMPORT_ROWS, validateTitleImport, type ImportRowReport } from "@shomer/core";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { requireAdmin } from "./ctx";

export interface ImportState {
  mode: "validate" | "import";
  fileErrors: string[];
  unknownColumns: string[];
  rows: ImportRowReport[];
  created: number;
  failed: number;
  validCount: number;
}

const MAX_BYTES = 1_000_000;
const empty = (mode: ImportState["mode"], fileErrors: string[] = []): ImportState => ({
  mode,
  fileErrors,
  unknownColumns: [],
  rows: [],
  created: 0,
  failed: 0,
  validCount: 0,
});

/** CSV title import: validates the whole file first, then (only when asked) creates drafts. Every row goes through the same RLS-checked inserts as the manual form. */
export async function importTitlesAction(
  _prev: ImportState | null,
  fd: FormData,
): Promise<ImportState> {
  const l = String(fd.get("locale") ?? "");
  const locale = isLocale(l) ? l : DEFAULT_LOCALE;
  const ctx = await requireAdmin(locale, ["super_admin", "content_admin"]);
  const mode = fd.get("intent") === "import" ? "import" : "validate";
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return empty(mode, ["NO_FILE"]);
  if (file.size > MAX_BYTES) return empty(mode, ["FILE_TOO_LARGE"]);

  const text = await file.text();
  const slugs = new Set<string>();
  const { data } = await ctx.db.from("titles").select("slug").limit(20000);
  for (const r of data ?? []) slugs.add(r.slug);
  const v = validateTitleImport(text, slugs);
  const base: ImportState = {
    mode,
    fileErrors: v.fileErrors,
    unknownColumns: v.unknownColumns,
    rows: v.rows,
    created: 0,
    failed: 0,
    validCount: v.valid.length,
  };
  if (mode === "validate" || v.fileErrors.length) return base;

  // Import only the valid rows; a failing row is reported and never aborts the others.
  let created = 0;
  for (const row of v.valid) {
    const kids = row.type === "kids_film" || row.type === "kids_series";
    const { data: t, error } = await ctx.db
      .from("titles")
      .insert({
        type: row.type,
        slug: row.slug,
        original_title: row.originalTitle,
        original_locale: row.originalLocale,
        year: row.year,
        age_rating: row.ageRating,
        is_kids_safe: kids,
        kids_review_status: kids ? "pending" : "none",
        is_free: row.free,
        created_by: ctx.session.userId,
      })
      .select("id")
      .single();
    if (error || !t) {
      const rep = base.rows.find((r) => r.slug === row.slug);
      rep?.errors.push("INSERT_FAILED");
      base.failed++;
      continue;
    }
    await ctx.db.from("title_translations").insert({
      title_id: t.id,
      locale: row.originalLocale,
      title: row.originalTitle,
      tagline: row.tagline,
      synopsis: row.synopsis,
      source: "original",
    });
    await ctx.db
      .from("access_rules")
      .insert({ title_id: t.id, requirement: row.free ? "free" : "plan" });
    created++;
  }
  base.created = created;
  return base;
}
