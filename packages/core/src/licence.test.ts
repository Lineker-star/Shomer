import { describe, expect, it } from "vitest";
import { expiryAfterFirstPlay, licenceState, syncVerdict } from "./licence";

const now = new Date("2026-06-01T00:00:00Z");
const d = (days: number) => new Date(now.getTime() + days * 86_400_000);
const lic = (o: Partial<Parameters<typeof licenceState>[0]> = {}) => ({
  status: "active" as const,
  expiresAt: d(10),
  lastSyncedAt: d(-1),
  ...o,
});

describe("licenceState", () => {
  it("plays while active, unexpired and recently synced", () => {
    expect(licenceState(lic(), now)).toBe("playable");
  });
  it("blocks revoked and expired licences", () => {
    expect(licenceState(lic({ status: "revoked" }), now)).toBe("revoked");
    expect(licenceState(lic({ expiresAt: d(-1) }), now)).toBe("expired");
    expect(licenceState(lic({ expiresAt: now }), now)).toBe("expired");
  });
  it("requires a sync after 30 offline days or when the clock went back", () => {
    expect(licenceState(lic({ lastSyncedAt: d(-31) }), now)).toBe("needs_sync");
    expect(licenceState(lic({ lastSyncedAt: d(2) }), now)).toBe("needs_sync");
  });
});

describe("syncVerdict", () => {
  const ok = { ok: true as const, ttlHours: 720 };
  it("keeps an entitled licence without extending it", () => {
    const v = syncVerdict({ status: "active", expiresAt: d(10) }, ok, now);
    expect(v).toEqual({ keep: true, expiresAt: d(10) });
  });
  it("revokes when the rights or plan no longer allow it", () => {
    const v = syncVerdict(
      { status: "active", expiresAt: d(10) },
      { ok: false, reason: "REQUIRES_PLAN" },
      now,
    );
    expect(v).toEqual({ keep: false, reason: "REQUIRES_PLAN", status: "revoked" });
  });
  it("expires old licences and never resurrects revoked ones", () => {
    expect(syncVerdict({ status: "active", expiresAt: d(-1) }, ok, now)).toMatchObject({
      keep: false,
      status: "expired",
    });
    expect(syncVerdict({ status: "revoked", expiresAt: d(10) }, ok, now)).toMatchObject({
      keep: false,
      status: "revoked",
    });
  });
});

describe("expiryAfterFirstPlay", () => {
  it("shortens to 48 hours but never lengthens", () => {
    expect(expiryAfterFirstPlay(d(20), now)).toEqual(new Date(now.getTime() + 48 * 3_600_000));
    expect(expiryAfterFirstPlay(d(1), now)).toEqual(d(1));
  });
});

describe("inNightWindow", () => {
  const at = (h: number) => new Date(2026, 5, 1, h, 30);
  it("is open from 01:00 until 06:00 local time", async () => {
    const { inNightWindow } = await import("./licence");
    expect([0, 1, 5, 6, 12].map((h) => inNightWindow(at(h)))).toEqual([
      false,
      true,
      true,
      false,
      false,
    ]);
  });
  it("supports windows that wrap midnight", async () => {
    const { inNightWindow } = await import("./licence");
    expect([22, 23, 2, 3, 12].map((h) => inNightWindow(at(h), 23, 3))).toEqual([
      false,
      true,
      true,
      false,
      false,
    ]);
  });
});
