/** Parental PIN rules (SPEC 9.7). Pure logic; hashing happens server-side. */

export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 6;
export const PIN_MAX_ATTEMPTS = 5;
export const PIN_LOCK_MINUTES = 15;

export function isValidPinFormat(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_MIN_LENGTH},${PIN_MAX_LENGTH}}$`).test(pin);
}

/** PINs that are trivially guessable are refused when a parent chooses one. */
export function isWeakPin(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin)) return true; // 0000, 1111…
  const asc = "0123456789";
  const desc = "9876543210";
  return asc.includes(pin) || desc.includes(pin);
}

export interface PinState {
  failedAttempts: number;
  lockedUntil: Date | null;
}

export type PinCheck =
  | { status: "locked"; retryAt: Date }
  | { status: "ok"; next: PinState }
  | { status: "wrong"; next: PinState; attemptsLeft: number }
  | { status: "now_locked"; next: PinState; retryAt: Date };

/** Decide the outcome of a PIN attempt. `matches` is the result of the constant-time hash comparison. */
export function evaluatePinAttempt(state: PinState, matches: boolean, now: Date): PinCheck {
  if (state.lockedUntil !== null && state.lockedUntil > now) {
    return { status: "locked", retryAt: state.lockedUntil };
  }
  // An expired lock starts a fresh window.
  const failed = state.lockedUntil !== null ? 0 : state.failedAttempts;
  if (matches) return { status: "ok", next: { failedAttempts: 0, lockedUntil: null } };

  const failedAttempts = failed + 1;
  if (failedAttempts >= PIN_MAX_ATTEMPTS) {
    const retryAt = new Date(now.getTime() + PIN_LOCK_MINUTES * 60_000);
    return { status: "now_locked", next: { failedAttempts, lockedUntil: retryAt }, retryAt };
  }
  return {
    status: "wrong",
    next: { failedAttempts, lockedUntil: null },
    attemptsLeft: PIN_MAX_ATTEMPTS - failedAttempts,
  };
}
