import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, LOCALES, getLocaleMeta, isLocale } from "./locales";
import { flattenKeys, getByKey, loadMessages, rawMessages } from "./messages";

const en = rawMessages("en");
const enKeys = flattenKeys(en);

/** ICU argument names used by a message, e.g. {count, plural, ...} -> count. */
function args(msg: string): string[] {
  return [...new Set([...msg.matchAll(/\{\s*([a-zA-Z_]\w*)\s*[,}]/g)].map((m) => m[1]!))].sort();
}

describe("message catalogues", () => {
  it("launches with the 12 R1 locales", () => {
    expect(LOCALES.map((l) => l.code)).toEqual([
      "en",
      "fr",
      "ar",
      "es",
      "pt",
      "de",
      "ru",
      "zh-Hans",
      "zh-Hant",
      "sw",
      "hi",
      "it",
    ]);
  });

  it("fr is complete (every English key)", () => {
    expect(flattenKeys(rawMessages("fr")).sort()).toEqual([...enKeys].sort());
  });

  it("ar is complete and right-to-left", () => {
    expect(flattenKeys(rawMessages("ar")).sort()).toEqual([...enKeys].sort());
  });

  for (const { code } of LOCALES) {
    it(`${code}: no unknown keys, ICU arguments match English, no empty strings`, () => {
      const tree = rawMessages(code);
      for (const key of flattenKeys(tree)) {
        const source = getByKey(en, key);
        const value = getByKey(tree, key)!;
        expect(source, `${code}.${key} is not in en`).toBeDefined();
        expect(value.trim().length, `${code}.${key} is empty`).toBeGreaterThan(0);
        expect(args(value), `${code}.${key} ICU arguments`).toEqual(args(source!));
      }
    });

    it(`${code}: falls back to English per missing key`, () => {
      const merged = flattenKeys(loadMessages(code) as never);
      expect([...merged].sort()).toEqual([...enKeys].sort());
    });
  }

  it("shared UI namespaces are translated in every locale", () => {
    for (const { code } of LOCALES) {
      for (const ns of ["Common", "Badges", "Nav", "Player", "Pin", "Plan", "Transfer", "Table"]) {
        expect((rawMessages(code) as Record<string, unknown>)[ns], `${code}.${ns}`).toBeDefined();
      }
    }
  });
});

describe("locales", () => {
  it("only ar is right-to-left among R1 locales", () => {
    expect(LOCALES.filter((l) => l.dir === "rtl").map((l) => l.code)).toEqual(["ar"]);
    expect(getLocaleMeta("ar").dir).toBe("rtl");
    expect(getLocaleMeta("unknown").code).toBe(DEFAULT_LOCALE);
  });
  it("only en and fr are marked complete; the rest are flagged drafts", () => {
    expect(LOCALES.filter((l) => l.status === "complete").map((l) => l.code)).toEqual(["en", "fr"]);
  });
  it("CJK and Devanagari locales select their own font", () => {
    expect(getLocaleMeta("zh-Hans").font).toBe("sc");
    expect(getLocaleMeta("zh-Hant").font).toBe("tc");
    expect(getLocaleMeta("hi").font).toBe("devanagari");
  });
  it("recognises supported locales only", () => {
    expect(LOCALES.every((l) => isLocale(l.code))).toBe(true);
    expect(isLocale("xx")).toBe(false);
  });
});
