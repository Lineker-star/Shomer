import { describe, expect, it } from "vitest";
import { evaluatePinAttempt, isValidPinFormat, isWeakPin, PIN_LOCK_MINUTES } from "./pin";

const now = new Date("2027-01-01T12:00:00Z");
const fresh = { failedAttempts: 0, lockedUntil: null };

describe("PIN format", () => {
  it("accepts 4 to 6 digits only", () => {
    for (const p of ["1357", "13579", "135790"]) expect(isValidPinFormat(p)).toBe(true);
    for (const p of ["", "123", "1234567", "12a4", "12 34", "１２３４"])
      expect(isValidPinFormat(p)).toBe(false);
  });
  it("flags trivial PINs", () => {
    for (const p of ["0000", "1111", "1234", "4321", "123456", "9876"])
      expect(isWeakPin(p)).toBe(true);
    for (const p of ["1357", "2580", "7391"]) expect(isWeakPin(p)).toBe(false);
  });
});

describe("PIN attempts", () => {
  it("resets the counter on success", () => {
    const r = evaluatePinAttempt({ failedAttempts: 3, lockedUntil: null }, true, now);
    expect(r).toEqual({ status: "ok", next: { failedAttempts: 0, lockedUntil: null } });
  });
  it("counts wrong attempts and reports how many remain", () => {
    const r = evaluatePinAttempt(fresh, false, now);
    expect(r).toMatchObject({ status: "wrong", attemptsLeft: 4, next: { failedAttempts: 1 } });
  });
  it("locks on the 5th failure for 15 minutes", () => {
    const r = evaluatePinAttempt({ failedAttempts: 4, lockedUntil: null }, false, now);
    expect(r.status).toBe("now_locked");
    if (r.status === "now_locked") {
      expect(r.retryAt.getTime() - now.getTime()).toBe(PIN_LOCK_MINUTES * 60_000);
      expect(r.next.failedAttempts).toBe(5);
    }
  });
  it("rejects every attempt while locked, even a correct PIN", () => {
    const lockedUntil = new Date(now.getTime() + 60_000);
    for (const matches of [true, false]) {
      expect(evaluatePinAttempt({ failedAttempts: 5, lockedUntil }, matches, now)).toEqual({
        status: "locked",
        retryAt: lockedUntil,
      });
    }
  });
  it("starts a fresh window after the lock expires", () => {
    const lockedUntil = new Date(now.getTime() - 1);
    const wrong = evaluatePinAttempt({ failedAttempts: 5, lockedUntil }, false, now);
    expect(wrong).toMatchObject({ status: "wrong", attemptsLeft: 4 });
    expect(evaluatePinAttempt({ failedAttempts: 5, lockedUntil }, true, now).status).toBe("ok");
  });
});
