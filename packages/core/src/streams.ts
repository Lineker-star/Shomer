/** A session counts as active until it ends or stops sending heartbeats. Clients heartbeat every 20 s. */
export const HEARTBEAT_INTERVAL_S = 20;
export const STALE_AFTER_S = 75;
export const TOKEN_TTL_S = 4 * 60 * 60;

export interface SessionFacts {
  id: string;
  endedAt: Date | null;
  lastHeartbeatAt: Date;
}

export function isSessionActive(s: SessionFacts, now: Date): boolean {
  return s.endedAt === null && now.getTime() - s.lastHeartbeatAt.getTime() < STALE_AFTER_S * 1000;
}

/** Active streams, optionally excluding the session being (re)started. */
export function countActiveStreams(
  sessions: SessionFacts[],
  now: Date,
  excludeId?: string,
): number {
  return sessions.filter((s) => s.id !== excludeId && isSessionActive(s, now)).length;
}

/** Data Saver caps quality at 360p, whatever the plan allows. */
export function effectiveQuality<Q extends string>(
  planMax: Q,
  dataSaver: boolean,
  order: readonly Q[],
  saverCap: Q,
): Q {
  if (!dataSaver) return planMax;
  return order.indexOf(planMax) <= order.indexOf(saverCap) ? planMax : saverCap;
}

/** Estimated data use per hour for a bitrate, in megabytes (shown next to the quality menu). */
export function mbPerHour(kbps: number): number {
  return Math.round((kbps * 3600) / 8 / 1000);
}
