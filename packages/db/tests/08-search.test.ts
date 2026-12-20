import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addReadyVideo, addRights, admin, anon, cleanup, createTitle, rand } from "./helpers";

let draftId: string;
let draftWord: string;

beforeAll(async () => {
  // A draft carrying a unique word: search must never reveal it.
  draftWord = `zzdraft${rand(4)}`;
  draftId = await createTitle();
  await admin.from("title_translations").upsert({
    title_id: draftId,
    locale: "en",
    title: `${draftWord} secret`,
    source: "original",
  });
  await addRights(draftId);
  await addReadyVideo({ titleId: draftId });
});

afterAll(cleanup);

const search = (q: string, loc = "en", maxAge = "16") =>
  anon().rpc("search_catalog", { q, loc, max_age: maxAge, lim: 20 });

describe("search_catalog", () => {
  it("returns nothing for empty or one-character queries", async () => {
    for (const q of ["", " ", "a", "%%"]) {
      const { data, error } = await search(q);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }
  });

  it("finds seeded published titles by their English name", async () => {
    const { data, error } = await search("harvest");
    expect(error).toBeNull();
    expect(data?.map((r: { slug: string }) => r.slug)).toContain("demo-harvest-of-grace");
  });

  it("finds titles by their French translation, ignoring accents", async () => {
    const { data } = await search("riviere", "fr");
    expect(data?.map((r: { slug: string }) => r.slug)).toContain("demo-river-of-return");
  });

  it("finds titles by original non-latin names", async () => {
    const { data } = await search("부산");
    expect(data?.map((r: { slug: string }) => r.slug)).toContain("demo-the-lamp-of-busan");
  });

  it("tolerates a typo", async () => {
    const { data } = await search("harvset of grace");
    expect(data?.map((r: { slug: string }) => r.slug)).toContain("demo-harvest-of-grace");
  });

  it("returns localised titles", async () => {
    const { data } = await search("harvest", "fr");
    const row = data?.find((r: { slug: string }) => r.slug === "demo-harvest-of-grace");
    expect(row).toBeTruthy();
    expect(row.title).not.toBe("");
  });

  it("respects the age limit", async () => {
    const { data } = await search("river", "en", "7");
    for (const r of data ?? []) expect(["all", "7"]).toContain(r.age_rating);
    expect(data?.map((r: { slug: string }) => r.slug)).not.toContain("demo-river-of-return");
  });

  it("never returns draft titles to the public", async () => {
    const { data, error } = await search(draftWord);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("is not tripped by SQL/tsquery metacharacters", async () => {
    for (const q of ["'; drop table titles;--", "a & | ! ( ) :* b", "\\", "harvest:*"]) {
      const { error } = await search(q);
      expect(error).toBeNull();
    }
  });
});
