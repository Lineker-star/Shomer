/**
 * Scrubbing for error/analytics payloads (SPEC 16): remove personal data and secrets before anything leaves the
 * server. Kids profiles are never tracked at all (see `shouldTrack`).
 */
const SENSITIVE_KEY =
  /pass(word)?|pin|token|secret|authorization|cookie|api[-_]?key|email|phone|voucher|code|signature|session/i;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER = /(bearer|basic)\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;

export function scrubString(s: string): string {
  return s.replace(JWT, "[jwt]").replace(BEARER, "$1 [redacted]").replace(EMAIL, "[email]");
}

export function scrub(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[deep]";
  if (typeof value === "string") return scrubString(value);
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => scrub(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>))
      out[k] = SENSITIVE_KEY.test(k) ? "[redacted]" : scrub(v, depth + 1);
    return out;
  }
  return value;
}

/** Analytics only for adult profiles that are not kids profiles; unknown context means no tracking. */
export function shouldTrack(
  ctx: { isKids?: boolean | null; consent?: boolean } | null | undefined,
): boolean {
  return !!ctx && ctx.isKids === false && ctx.consent !== false;
}
