import "server-only";

/**
 * The visitor's country as told by the network edge, or null. On Vercel only Vercel's own header counts: it overwrites
 * whatever the visitor sends, while `cf-ipcountry` would pass through and let anyone choose their territory.
 */
export function visitorCountry(h: Pick<Headers, "get">): string | null {
  const v = process.env.VERCEL
    ? h.get("x-vercel-ip-country")
    : (h.get("cf-ipcountry") ?? h.get("x-vercel-ip-country"));
  return v && /^[A-Za-z]{2}$/.test(v) ? v.toUpperCase() : null;
}
