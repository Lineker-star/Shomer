import { describe, expect, it } from "vitest";
import { parseCsv, validateTitleImport } from "./csv-import";

describe("parseCsv", () => {
  it("handles quotes, commas, CRLF and BOM", () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\n')).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"'],
    ]);
  });
  it("keeps newlines inside quotes and skips blank lines", () => {
    expect(parseCsv('a\n\n"l1\nl2"')).toEqual([["a"], ["l1\nl2"]]);
  });
});

describe("validateTitleImport", () => {
  const head = "slug,type,title,locale,year,age_rating,free\n";
  it("accepts good rows", () => {
    const r = validateTitleImport(`${head}my-film,film,My Film,en,2020,13,yes`, new Set());
    expect(r.fileErrors).toEqual([]);
    expect(r.valid).toHaveLength(1);
    expect(r.valid[0]).toMatchObject({ slug: "my-film", year: 2020, free: true, ageRating: "13" });
  });
  it("reports each bad row with its line and keeps the good ones", () => {
    const r = validateTitleImport(
      `${head}ok-one,film,Ok,en,,all,\nBad Slug,film,X,en,,all,\nok-two,spaceship,X,en,,all,\nok-three,film,X,en,1800,99,maybe`,
      new Set(),
    );
    expect(r.valid.map((v) => v.slug)).toEqual(["ok-one"]);
    expect(r.rows[1]).toMatchObject({ line: 3, errors: ["SLUG"] });
    expect(r.rows[2]!.errors).toEqual(["TYPE"]);
    expect(r.rows[3]!.errors).toEqual(["YEAR", "AGE_RATING", "FREE"]);
  });
  it("rejects existing and duplicate slugs", () => {
    const r = validateTitleImport(
      `${head}a-b,film,A,,,,\na-b,film,A,,,,\nold,film,A,,,,`,
      new Set(["old"]),
    );
    expect(r.rows.map((x) => x.errors)).toEqual([[], ["SLUG_DUPLICATE"], ["SLUG_EXISTS"]]);
  });
  it("fails the whole file when required columns are missing", () => {
    const r = validateTitleImport("slug,title\nx,y", new Set());
    expect(r.fileErrors).toEqual(["MISSING_COLUMN:type"]);
  });
  it("caps kids titles at age 10 with a warning", () => {
    const r = validateTitleImport(`${head}kid,kids_film,Kid,,,16,`, new Set());
    expect(r.valid[0]!.ageRating).toBe("10");
    expect(r.rows[0]!.warnings).toEqual(["KIDS_AGE_CAPPED"]);
  });
});
