/**
 * Offline download licences (SPEC 9.11). Pure rules shared by the server (sync) and the app (offline playback).
 * Honest limit: licences are enforced by app sandboxing and expiry, not DRM (docs/SECURITY.md).
 */
export type LicenceStatus = "active" | "revoked" | "expired";

export interface LicenceFacts {
  status: LicenceStatus;
  expiresAt: Date;
  lastSyncedAt: Date;
}

/** An offline licence must have phoned home within this many days to keep playing (clock-rollback / revocation window). */
export const MAX_OFFLINE_DAYS = 30;
/** Once a downloaded item is first played the licence shortens to this many hours (SPEC: 48 h after first play). */
export const AFTER_FIRST_PLAY_HOURS = 48;

export type LicenceState = "playable" | "expired" | "revoked" | "needs_sync";

export function licenceState(l: LicenceFacts, now: Date): LicenceState {
  if (l.status === "revoked") return "revoked";
  if (l.status === "expired" || l.expiresAt <= now) return "expired";
  const offlineMs = now.getTime() - l.lastSyncedAt.getTime();
  // A clock set far into the past makes this negative; treat that as "must sync" too.
  if (offlineMs > MAX_OFFLINE_DAYS * 86_400_000 || offlineMs < -3_600_000) return "needs_sync";
  return "playable";
}

export type SyncVerdict =
  { keep: true; expiresAt: Date } | { keep: false; reason: string; status: "revoked" | "expired" };

/** Server-side decision at sync time. `entitled` = the download would still be allowed today (rights, plan, title live). */
export function syncVerdict(
  l: { status: LicenceStatus; expiresAt: Date },
  entitled: { ok: true; ttlHours: number } | { ok: false; reason: string },
  now: Date,
): SyncVerdict {
  if (l.status === "revoked") return { keep: false, reason: "revoked", status: "revoked" };
  if (l.expiresAt <= now) return { keep: false, reason: "expired", status: "expired" };
  if (!entitled.ok) return { keep: false, reason: entitled.reason, status: "revoked" };
  // Renewal never extends past a fresh full term, and never shortens a licence that was already running.
  const renewed = new Date(now.getTime() + entitled.ttlHours * 3_600_000);
  return { keep: true, expiresAt: renewed > l.expiresAt ? l.expiresAt : renewed };
}

/** The licence term shortens (never lengthens) when playback starts. */
export function expiryAfterFirstPlay(current: Date, now: Date): Date {
  const limit = new Date(now.getTime() + AFTER_FIRST_PLAY_HOURS * 3_600_000);
  return limit < current ? limit : current;
}

/** Night download window (local time, [startHour, endHour)): scheduled downloads start only inside it. */
export function inNightWindow(now: Date, startHour = 1, endHour = 6): boolean {
  const h = now.getHours();
  return startHour <= endHour ? h >= startHour && h < endHour : h >= startHour || h < endHour;
}
