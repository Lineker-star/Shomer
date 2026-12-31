/** Where a collection stands today: hidden, waiting for its first day, showing, or over. */
export function collectionState(
  c: { is_published: boolean; starts_at: string | null; ends_at: string | null },
  now = Date.now(),
): "off" | "upcoming" | "live" | "ended" {
  if (!c.is_published) return "off";
  if (c.ends_at && Date.parse(c.ends_at) <= now) return "ended";
  if (c.starts_at && Date.parse(c.starts_at) > now) return "upcoming";
  return "live";
}
