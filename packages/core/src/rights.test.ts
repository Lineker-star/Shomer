import { describe, expect, it } from "vitest";
import {
  daysUntilRightsExpire,
  isRightsCurrent,
  normalizeCountry,
  rightsAllowAction,
  territoryAllows,
} from "./rights";
import type { RightsFacts } from "./entitlements/types";

const NOW = new Date("2026-06-15T12:00:00Z");
const r = (o: Partial<RightsFacts> = {}): RightsFacts => ({
  status: "approved",
  startsAt: new Date("2026-01-01T00:00:00Z"),
  endsAt: null,
  allowStream: true,
  allowDownload: false,
  allowTrailer: false,
  allowAudioOnly: false,
  allowKids: false,
  territoriesMode: "worldwide_except",
  territories: [],
  ...o,
});

describe("rights", () => {
  it("isRightsCurrent respects status and window", () => {
    expect(isRightsCurrent(r(), NOW)).toBe(true);
    expect(isRightsCurrent(r({ status: "pending" }), NOW)).toBe(false);
    expect(isRightsCurrent(r({ startsAt: new Date("2027-01-01") }), NOW)).toBe(false);
    expect(isRightsCurrent(r({ endsAt: NOW }), NOW)).toBe(false);
    expect(isRightsCurrent(r({ endsAt: new Date("2027-01-01") }), NOW)).toBe(true);
  });

  it("normalizes country codes", () => {
    expect(normalizeCountry(" cm ")).toBe("CM");
  });

  it("territoryAllows covers both modes", () => {
    expect(territoryAllows(r({ territories: ["fr"] }), "FR")).toBe(false);
    expect(territoryAllows(r({ territories: ["fr"] }), "CM")).toBe(true);
    expect(territoryAllows(r({ territoriesMode: "allow_list", territories: ["cm"] }), "CM")).toBe(
      true,
    );
    expect(territoryAllows(r({ territoriesMode: "allow_list", territories: [] }), "CM")).toBe(
      false,
    );
  });

  it("rightsAllowAction maps every action", () => {
    const all = r({
      allowStream: true,
      allowDownload: true,
      allowTrailer: true,
      allowAudioOnly: true,
    });
    for (const a of ["stream", "download", "trailer", "audio_only", "view_metadata"] as const) {
      expect(rightsAllowAction(all, a)).toBe(true);
    }
    const none = r({ allowStream: false });
    for (const a of ["stream", "download", "trailer", "audio_only"] as const) {
      expect(rightsAllowAction(none, a)).toBe(false);
    }
    expect(rightsAllowAction(none, "view_metadata")).toBe(true);
  });

  it("daysUntilRightsExpire", () => {
    expect(daysUntilRightsExpire(r(), NOW)).toBeNull();
    expect(daysUntilRightsExpire(r({ endsAt: new Date("2026-06-18T12:00:00Z") }), NOW)).toBe(3);
    expect(daysUntilRightsExpire(r({ endsAt: new Date("2026-06-14T12:00:00Z") }), NOW)).toBe(-1);
  });
});
