import { describe, expect, it } from "vitest";
import { currencyExponent, formatMoney, fromMinorUnits, toMinorUnits } from "./currency";

describe("currency", () => {
  it("knows exponents (XAF/XOF are zero-decimal, never assume 2)", () => {
    expect(currencyExponent("XAF")).toBe(0);
    expect(currencyExponent("xof")).toBe(0);
    expect(currencyExponent("EUR")).toBe(2);
    expect(currencyExponent("USD")).toBe(2);
    expect(currencyExponent("KWD")).toBe(3);
  });

  it("converts to minor units without float errors", () => {
    expect(toMinorUnits("4.99", "USD")).toBe(499);
    expect(toMinorUnits(0.1 + 0.2, "USD")).toBe(30);
    expect(toMinorUnits(2000, "XAF")).toBe(2000);
    expect(toMinorUnits("2000.4", "XAF")).toBe(2000);
    expect(toMinorUnits("2000.5", "XAF")).toBe(2001);
    expect(toMinorUnits("1.5", "KWD")).toBe(1500);
    expect(toMinorUnits("3", "EUR")).toBe(300);
    expect(() => toMinorUnits("abc", "EUR")).toThrow(RangeError);
    expect(() => toMinorUnits("-1", "EUR")).toThrow(RangeError);
  });

  it("converts from minor units", () => {
    expect(fromMinorUnits(499, "USD")).toBeCloseTo(4.99);
    expect(fromMinorUnits(2000, "XAF")).toBe(2000);
    expect(() => fromMinorUnits(1.5, "USD")).toThrow(RangeError);
  });

  it("formats XAF with 0 decimals in fr, en and ar", () => {
    for (const locale of ["fr", "en", "ar"]) {
      const text = formatMoney(2000, "XAF", locale).replace(/[\s\u00a0\u202f]/g, "");
      expect(text, locale).toMatch(/2[,.\u066c]?000|٢[,.\u066c]?٠٠٠/);
      expect(text, locale).not.toMatch(/[.,\u066b]00$/);
    }
  });

  it("formats EUR and USD with 2 decimals", () => {
    expect(formatMoney(399, "EUR", "en")).toContain("3.99");
    expect(formatMoney(499, "USD", "en")).toBe("$4.99");
    expect(formatMoney(399, "EUR", "fr")).toContain("3,99");
  });
});
