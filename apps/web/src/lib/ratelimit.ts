import "server-only";
import { headers } from "next/headers";

/**
 * Minimal fixed-window rate limiter. In-memory, so it is per server instance: good enough for development and a
 * single node, NOT a distributed limit. Phase 8 swaps the store for Upstash Redis behind this same function.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: boolean; retryAfterS: number } {
  // End-to-end tests sign in many times from one IP; never enabled in production.
  if (process.env.E2E_NO_RATELIMIT === "1" && process.env.APP_ENV !== "production")
    return { ok: true, retryAfterS: 0 };
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 5000) for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
    return { ok: true, retryAfterS: 0 };
  }
  b.count += 1;
  return { ok: b.count <= limit, retryAfterS: Math.ceil((b.resetAt - now) / 1000) };
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
}
