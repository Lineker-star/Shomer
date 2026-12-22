import type { NextRequest } from "next/server";
import { apiError, apiOk, sameOrigin } from "@/lib/api";
import { rateLimit } from "@/lib/ratelimit";
import { getSession } from "@/lib/session";
import { pushConfigured, sendPushToAccount } from "@/lib/webpush";

/** Sends a test notification to the caller's own subscribed browsers. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const session = await getSession();
  if (!session) return apiError(401, "UNAUTHENTICATED");
  if (!pushConfigured()) return apiError(503, "UNCONFIGURED");
  if (!(await rateLimit(`pushtest:${session.userId}`, 5, 60 * 60_000)).ok)
    return apiError(429, "RATE_LIMITED");
  const sent = await sendPushToAccount(session.userId, {
    title: "Shomerr",
    body: "Notifications are on.",
    url: "/notifications",
    tag: "test",
  });
  return apiOk({ sent });
}
