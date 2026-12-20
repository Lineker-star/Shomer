import { describe, expect, it } from "vitest";
import {
  signPlaybackToken,
  verifyPlaybackToken,
  maxHeight,
  type PlaybackClaims,
} from "./playback-token";
import {
  countActiveStreams,
  effectiveQuality,
  isSessionActive,
  mbPerHour,
  STALE_AFTER_S,
} from "./streams";

const SECRET = "test-secret-0123456789abcdef";
const now = new Date("2026-12-20T10:00:00Z");
const claims = (over: Partial<PlaybackClaims> = {}): PlaybackClaims => ({
  sid: "s1",
  aid: "a1",
  exp: now.getTime() / 1000 + 600,
  maxh: 360,
  ...over,
});

describe("playback token", () => {
  it("round-trips valid claims", async () => {
    const t = await signPlaybackToken(claims(), SECRET);
    const r = await verifyPlaybackToken(t, SECRET, now);
    expect(r).toEqual({ ok: true, claims: claims() });
  });
  it("rejects an expired token", async () => {
    const t = await signPlaybackToken(claims({ exp: now.getTime() / 1000 - 1 }), SECRET);
    expect(await verifyPlaybackToken(t, SECRET, now)).toEqual({ ok: false, error: "EXPIRED" });
  });
  it("rejects a token signed with another secret", async () => {
    const t = await signPlaybackToken(claims(), "another-secret-0123456789");
    expect(await verifyPlaybackToken(t, SECRET, now)).toEqual({
      ok: false,
      error: "BAD_SIGNATURE",
    });
  });
  it("rejects tampered claims (e.g. raising the quality cap)", async () => {
    const t = await signPlaybackToken(claims(), SECRET);
    const [, sig] = t.split(".");
    const forged = btoa(JSON.stringify(claims({ maxh: 1080 }))).replace(/=+$/, "");
    expect(await verifyPlaybackToken(`${forged}.${sig}`, SECRET, now)).toEqual({
      ok: false,
      error: "BAD_SIGNATURE",
    });
  });
  it("rejects malformed input without throwing", async () => {
    for (const bad of ["", "abc", "a.b.c", "!!.??", `${"x".repeat(2000)}.y`]) {
      const r = await verifyPlaybackToken(bad, SECRET, now);
      expect(r.ok).toBe(false);
    }
  });
  it("refuses to sign with a weak secret", async () => {
    await expect(signPlaybackToken(claims(), "short")).rejects.toThrow();
  });
  it("maps quality to height", () => {
    expect(maxHeight("480p")).toBe(480);
    expect(maxHeight("nonsense")).toBe(360);
  });
});

describe("stream limits", () => {
  const s = (id: string, ageS: number, ended = false) => ({
    id,
    endedAt: ended ? now : null,
    lastHeartbeatAt: new Date(now.getTime() - ageS * 1000),
  });
  it("counts only live, un-ended sessions", () => {
    expect(isSessionActive(s("a", 10), now)).toBe(true);
    expect(isSessionActive(s("a", STALE_AFTER_S + 1), now)).toBe(false);
    expect(isSessionActive(s("a", 1, true), now)).toBe(false);
    expect(countActiveStreams([s("a", 5), s("b", 200), s("c", 3, true), s("d", 1)], now)).toBe(2);
  });
  it("can exclude the session being restarted", () => {
    expect(countActiveStreams([s("a", 5), s("b", 5)], now, "a")).toBe(1);
  });
  it("Data Saver caps at 360p but never raises a lower plan cap", () => {
    const order = ["240p", "360p", "480p", "720p", "1080p"] as const;
    expect(effectiveQuality("1080p", true, order, "360p")).toBe("360p");
    expect(effectiveQuality("240p", true, order, "360p")).toBe("240p");
    expect(effectiveQuality("1080p", false, order, "360p")).toBe("1080p");
  });
  it("estimates data per hour", () => {
    expect(mbPerHour(1000)).toBe(450);
  });
});
