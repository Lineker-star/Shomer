import { describe, expect, it } from "vitest";
import { hourInZone, isQuietHour } from "./quiet-hours";

describe("isQuietHour", () => {
  it("handles a same-day window", () => {
    expect(isQuietHour(13, 12, 14)).toBe(true);
    expect(isQuietHour(14, 12, 14)).toBe(false);
  });
  it("handles a window that wraps midnight", () => {
    expect(isQuietHour(23, 22, 7)).toBe(true);
    expect(isQuietHour(3, 22, 7)).toBe(true);
    expect(isQuietHour(7, 22, 7)).toBe(false);
    expect(isQuietHour(12, 22, 7)).toBe(false);
  });
  it("is off without bounds or when start equals end", () => {
    expect(isQuietHour(3, null, null)).toBe(false);
    expect(isQuietHour(3, 5, 5)).toBe(false);
  });
});

describe("hourInZone", () => {
  const d = new Date("2026-06-01T23:30:00Z");
  it("converts to a zone", () => {
    expect(hourInZone(d, "UTC")).toBe(23);
    expect(hourInZone(d, "Africa/Douala")).toBe(0);
  });
  it("falls back to UTC for a bad zone", () => {
    expect(hourInZone(d, "Not/AZone")).toBe(23);
  });
});
