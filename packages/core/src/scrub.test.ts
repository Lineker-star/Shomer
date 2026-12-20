import { describe, expect, it } from "vitest";
import { scrub, scrubString, shouldTrack } from "./scrub";

describe("scrub", () => {
  it("redacts sensitive keys at any depth", () => {
    const out = scrub({
      a: 1,
      user: { email: "x@y.com", password: "p", ok: "fine" },
      headers: { authorization: "Bearer abc" },
    }) as { user: Record<string, string>; headers: Record<string, string> };
    expect(out.user.email).toBe("[redacted]");
    expect(out.user.password).toBe("[redacted]");
    expect(out.user.ok).toBe("fine");
    expect(out.headers.authorization).toBe("[redacted]");
  });
  it("masks emails, bearer tokens and JWTs inside strings", () => {
    expect(scrubString("failed for jo@example.org")).toBe("failed for [email]");
    expect(scrubString("Bearer abc.def-123")).toBe("Bearer [redacted]");
    expect(scrubString("t=eyJhbGciOiJI.eyJzdWIiOiIx.c2lnbmF0dXJl")).toBe("t=[jwt]");
  });
  it("never tracks kids or unknown contexts", () => {
    expect(shouldTrack({ isKids: true })).toBe(false);
    expect(shouldTrack(null)).toBe(false);
    expect(shouldTrack({ isKids: null })).toBe(false);
    expect(shouldTrack({ isKids: false })).toBe(true);
    expect(shouldTrack({ isKids: false, consent: false })).toBe(false);
  });
});
