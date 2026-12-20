import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { startLiveSession } from "@/lib/live";
import { rateLimit } from "@/lib/ratelimit";
import { getActiveProfile, getSession } from "@/lib/session";

const body = z.object({ slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/) });

/** Starts a live viewing session. The stream URL is only ever returned here, after the access checks. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const [session, profile] = await Promise.all([getSession(), getActiveProfile()]);
  if (!session) return apiError(401, "UNAUTHENTICATED");
  if (!profile) return apiError(409, "NO_PROFILE");
  const limit = await rateLimit(`live:${session.userId}`, 30, 60_000);
  if (!limit.ok) return apiError(429, "RATE_LIMITED", { "Retry-After": String(limit.retryAfterS) });
  const res = await startLiveSession({
    accountId: session.userId,
    suspended: session.suspended,
    profile,
    slug: parsed.data.slug,
  });
  if (!res.ok) return apiError(res.status, res.code);
  return apiOk(res);
}
