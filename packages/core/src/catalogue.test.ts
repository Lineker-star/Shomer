import { describe, expect, it } from "vitest";
import {
  HOME_RAILS,
  homeOrder,
  isCreditRole,
  matchesDuration,
  parsePublishAt,
  reorder,
  targets,
} from "./catalogue";

describe("length filter", () => {
  it("has no gap and no overlap, and ignores unknown lengths", () => {
    for (const s of [1, 1799, 1800, 5400, 5401, 90_000])
      expect(
        (["short", "medium", "long"] as const).filter((f) => matchesDuration(s, f)),
      ).toHaveLength(1);
    expect(matchesDuration(1799, "short")).toBe(true);
    expect(matchesDuration(5400, "medium")).toBe(true);
    expect(matchesDuration(5401, "long")).toBe(true);
    for (const f of ["short", "medium", "long"] as const) {
      expect(matchesDuration(null, f)).toBe(false);
      expect(matchesDuration(0, f)).toBe(false);
    }
  });
});

describe("publish date", () => {
  const now = new Date("2026-12-31T12:00:00Z");
  it("accepts a future date only", () => {
    expect(parsePublishAt("2027-01-01T08:00:00.000Z", now)?.toISOString()).toBe(
      "2027-01-01T08:00:00.000Z",
    );
    for (const bad of ["", "soon", "2026-12-31T12:00:00Z", "2020-01-01T00:00:00Z", "2099-01-01"])
      expect(parsePublishAt(bad, now), bad).toBeNull();
  });
});

describe("home page order", () => {
  const visitor = { locale: "fr", country: "CM" };
  const rails = HOME_RAILS.map((key, i) => ({ key, sort: (i + 1) * 10, visible: true }));
  const col = (slug: string, homeSort: number | null, locales = [""], countries = [""]) => ({
    slug,
    homeSort,
    locales: locales.filter(Boolean),
    countries: countries.filter(Boolean),
  });

  it("falls back to the usual order without settings", () => {
    expect(homeOrder([], [], visitor)).toEqual(HOME_RAILS.map((key) => ({ kind: "rail", key })));
  });

  it("hides rows and places collections between them", () => {
    const r = rails.map((x) => (x.key === "because" ? { ...x, visible: false } : x));
    const out = homeOrder(r, [col("easter", 15), col("off", null)], visitor);
    expect(out.slice(0, 3)).toEqual([
      { kind: "rail", key: "continue" },
      { kind: "collection", slug: "easter" },
      { kind: "rail", key: "new_episodes" },
    ]);
    expect(out).toHaveLength(HOME_RAILS.length);
  });

  it("ignores settings for rows that no longer exist", () => {
    const out = homeOrder([...rails, { key: "gone", sort: 1, visible: true }], [], visitor);
    expect(out).toHaveLength(HOME_RAILS.length);
  });

  it("targets languages and countries", () => {
    expect(targets(col("a", 1, ["fr"]), visitor)).toBe(true);
    expect(targets(col("a", 1, ["en"]), visitor)).toBe(false);
    expect(targets(col("a", 1, [], ["cm"]), visitor)).toBe(true);
    expect(targets(col("a", 1, [], ["NG"]), visitor)).toBe(false);
    expect(targets(col("a", 1, [], ["CM"]), { locale: "fr", country: null })).toBe(false);
  });
});

describe("reorder", () => {
  it("swaps neighbours and renumbers", () => {
    expect(reorder(["a", "b", "c"], "c", "up")).toEqual([
      { id: "a", sort: 10 },
      { id: "c", sort: 20 },
      { id: "b", sort: 30 },
    ]);
    expect(reorder(["a", "b"], "a", "up")).toBeNull();
    expect(reorder(["a", "b"], "b", "down")).toBeNull();
    expect(reorder(["a", "b"], "x", "down")).toBeNull();
  });
});

it("knows its credit roles", () => {
  expect(isCreditRole("director")).toBe(true);
  expect(isCreditRole("king")).toBe(false);
});
