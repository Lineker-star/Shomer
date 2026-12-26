import "server-only";
import { headers } from "next/headers";
import { adminClient } from "./supabase-server";

/**
 * Fixed-window rate limiter. With UPSTASH_REDIS_REST_URL/TOKEN set it is distributed (Redis INCR + PEXPIRE NX over
 * the REST pipeline); otherwise, or if Redis is unreachable, it falls back to a per-instance in-memory window so a
 * Redis outage never takes sign-in down (and never silently disables limiting).
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

async function redisWindow(
  key: string,
  windowMs: number,
): Promise<{ count: number; ttlMs: number } | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  try {
    const r = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        ["INCR", `rl:${key}`],
        ["PEXPIRE", `rl:${key}`, String(windowMs), "NX"],
        ["PTTL", `rl:${key}`],
      ]),
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    if (!r.ok) return null;
    const out = (await r.json()) as { result?: number }[];
    const count = Number(out[0]?.result);
    const ttl = Number(out[2]?.result);
    if (!Number.isFinite(count)) return null;
    return { count, ttlMs: Number.isFinite(ttl) && ttl > 0 ? ttl : windowMs };
  } catch {
    return null;
  }
}

/** Postgres-backed window shared by every serverless instance (used when Redis is not configured). */
async function dbWindow(
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ ok: boolean; retryAfterS: number } | null> {
  if (process.env.UPSTASH_REDIS_REST_URL) return null;
  const db = adminClient();
  if (!db) return null;
  try {
    const { data, error } = await db.rpc("rate_limit_hit", {
      p_key: key,
      p_limit: limit,
      p_window_ms: windowMs,
    });
    const row = Array.isArray(data) ? data[0] : null;
    if (error || !row) return null;
    return { ok: row.ok, retryAfterS: row.retry_after_s };
  } catch {
    return null;
  }
}

export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ ok: boolean; retryAfterS: number }> {
  // End-to-end tests sign in many times from one IP; never enabled in production.
  if (process.env.E2E_NO_RATELIMIT === "1" && process.env.APP_ENV !== "production")
    return { ok: true, retryAfterS: 0 };
  const shared = await redisWindow(key, windowMs);
  if (shared) return { ok: shared.count <= limit, retryAfterS: Math.ceil(shared.ttlMs / 1000) };
  const shared2 = await dbWindow(key, limit, windowMs);
  if (shared2) return shared2;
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
