import { describe, expect, it } from "vitest";
// @ts-expect-error - plain JS module shared with the Tailwind theme
import { colors, kidsColors } from "@shomer/config/tokens";
import { contrastRatio, meetsAA, relativeLuminance } from "./contrast";

describe("contrast helpers", () => {
  it("computes known ratios", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
    expect(relativeLuminance("#ffffff")).toBeCloseTo(1, 5);
  });
  it("rejects invalid colours", () => {
    expect(() => relativeLuminance("nope")).toThrow(RangeError);
  });
});

describe("design tokens meet WCAG 2.2 AA (SPEC 1.3)", () => {
  const c = colors as Record<string, string>;
  const k = kidsColors as Record<string, string>;
  const surfaces = [c.bg, c.surface, c.surface2] as string[];

  it("body text on every surface", () => {
    for (const bg of surfaces) {
      expect(meetsAA(c.text!, bg), `text on ${bg}`).toBe(true);
      expect(meetsAA(c.text2!, bg), `text-2 on ${bg}`).toBe(true);
    }
  });
  it("muted text is readable on bg and surface", () => {
    expect(meetsAA(c.muted!, c.bg!)).toBe(true);
    expect(meetsAA(c.muted!, c.surface!)).toBe(true);
  });
  it("brand, accent and status colours on surfaces", () => {
    for (const bg of surfaces) {
      for (const fg of [
        c.primary,
        c.primaryHover,
        c.accent,
        c.success,
        c.warning,
        c.focus,
      ] as string[]) {
        expect(meetsAA(fg, bg), `${fg} on ${bg}`).toBe(true);
      }
    }
    expect(meetsAA(c.danger!, c.bg!, true)).toBe(true);
  });
  it("dark text on the primary button colour", () => {
    expect(meetsAA(c.bg!, c.primary!)).toBe(true);
    expect(meetsAA(c.bg!, c.primaryHover!)).toBe(true);
  });
  it("kids palette on its background", () => {
    for (const fg of [k.sky, k.sun, k.leaf] as string[]) expect(meetsAA(fg, k.bg!)).toBe(true);
  });
});
