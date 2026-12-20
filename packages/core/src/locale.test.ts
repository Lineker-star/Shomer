import { describe, expect, it } from "vitest";
import { fallbackChain, isRtlLocale, pickTranslation } from "./locale";

describe("locale helpers", () => {
  it("detects RTL locales", () => {
    for (const l of ["ar", "he", "fa", "ur", "ar-EG"]) expect(isRtlLocale(l)).toBe(true);
    for (const l of ["en", "fr", "zh-Hans", "sw", ""]) expect(isRtlLocale(l)).toBe(false);
  });

  it("builds a de-duplicated fallback chain", () => {
    expect(fallbackChain("fr", "ko")).toEqual(["fr", "en", "ko"]);
    expect(fallbackChain("en", "en")).toEqual(["en"]);
  });

  it("picks the first available translation in the chain", () => {
    const items = [
      { locale: "ko", title: "k" },
      { locale: "en", title: "e" },
    ];
    expect(pickTranslation(items, ["fr", "en", "ko"])?.title).toBe("e");
    expect(pickTranslation(items, ["fr", "de"])).toBeUndefined();
  });
});
