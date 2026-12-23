/** Hour of day (0–23) in an IANA time zone; falls back to UTC for an unknown zone. */
export function hourInZone(date: Date, timeZone: string | null | undefined): number {
  try {
    const h = new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: timeZone || "UTC",
    }).format(date);
    return Number(h) % 24;
  } catch {
    return date.getUTCHours();
  }
}

/**
 * True when `hour` falls in the quiet window [start, end). The window may wrap midnight (22 → 7).
 * Missing bounds or start === end mean "no quiet hours".
 */
export function isQuietHour(
  hour: number,
  start: number | null | undefined,
  end: number | null | undefined,
): boolean {
  if (start == null || end == null || start === end) return false;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}
