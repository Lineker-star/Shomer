import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import fr from "../messages/fr.json";
import ar from "../messages/ar.json";
import { LOCALES, getLocaleMeta, isLocale } from "./locales";

function keys(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe("message catalogues", () => {
  it("fr has every key of en (fr must be complete)", () => {
    expect(keys(fr).sort()).toEqual(keys(en).sort());
  });
  it("ar has every key of en", () => {
    expect(keys(ar).sort()).toEqual(keys(en).sort());
  });
});

describe("locales", () => {
  it("ar is right-to-left, others left-to-right", () => {
    expect(getLocaleMeta("ar").dir).toBe("rtl");
    expect(getLocaleMeta("en").dir).toBe("ltr");
    expect(getLocaleMeta("fr").dir).toBe("ltr");
  });
  it("recognises supported locales only", () => {
    expect(LOCALES.every((l) => isLocale(l.code))).toBe(true);
    expect(isLocale("xx")).toBe(false);
  });
});
