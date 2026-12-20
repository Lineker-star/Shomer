import { describe, expect, it } from "vitest";
import { rankSimilar, type RecFacts } from "./recommend";

const f = (slug: string, o: Partial<RecFacts> = {}): RecFacts => ({
  slug,
  type: "film",
  originalLocale: "en",
  genres: [],
  themes: [],
  countries: [],
  artistSlugs: [],
  ...o,
});

describe("rankSimilar", () => {
  const seed = f("seed", {
    genres: ["drama", "family"],
    themes: ["grace"],
    countries: ["CM"],
    artistSlugs: ["a1"],
  });
  it("ranks shared artist above genre, ignores weak-only matches, and explains why", () => {
    const r = rankSimilar(seed, [
      f("weak", { countries: ["CM"] }),
      f("genre", { genres: ["drama"] }),
      f("artist", { artistSlugs: ["a1"], genres: ["drama"] }),
    ]);
    expect(r.map((x) => x.slug)).toEqual(["artist", "genre"]);
    expect(r[0]!.reasons).toContain("artist");
    expect(r[1]!.reasons).toEqual(expect.arrayContaining(["genre", "language", "type"]));
  });
  it("never recommends the seed and drops candidates matching on one weak fact only", () => {
    const r = rankSimilar(seed, [
      f("seed", { genres: ["drama"] }),
      f("only-type"),
      f("only-lang", { type: "series" }),
    ]);
    expect(r).toEqual([]);
  });
  it("is deterministic and respects the limit", () => {
    const cands = Array.from({ length: 10 }, (_, i) => f(`c${i}`, { genres: ["drama"] }));
    const a = rankSimilar(seed, cands, 3);
    expect(a).toHaveLength(3);
    expect(rankSimilar(seed, [...cands].reverse(), 3)).toEqual(a);
  });
});
