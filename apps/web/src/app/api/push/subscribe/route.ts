import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { rateLimit } from "@/lib/ratelimit";
import { getActiveProfile, getSession } from "@/lib/session";
import { adminClient } from "@/lib/supabase-server";

const body = z.object({
  endpoint: z.url().max(1000).startsWith("https://"),
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
});

/** Stores this browser's push subscription for the account. Never for Kids profiles (SPEC: no push to kids). */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const [session, profile] = await Promise.all([getSession(), getActiveProfile()]);
  const db = adminClient();
  if (!session || !db) return apiError(401, "UNAUTHENTICATED");
  if (!profile || profile.isKids) return apiError(403, "KIDS_PROFILE");
  if (!(await rateLimit(`pushsub:${session.userId}`, 10, 60 * 60_000)).ok)
    return apiError(429, "RATE_LIMITED");
  const { error } = await db.from("push_subscriptions").upsert(
    {
      account_id: session.userId,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      user_agent: (req.headers.get("user-agent") ?? "").slice(0, 200),
    },
    { onConflict: "endpoint" },
  );
  if (error) return apiError(500, "ERROR");
  return apiOk({ ok: true });
}
