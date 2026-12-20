import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { rateLimit } from "@/lib/ratelimit";
import { getSession } from "@/lib/session";
import { adminClient } from "@/lib/supabase-server";

const body = z.object({
  deviceId: z.uuid().nullish(),
  name: z.string().trim().min(1).max(60),
  platform: z.enum(["android", "ios"]),
  pushToken: z
    .string()
    .regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,80}\]$/)
    .nullish(),
});

/** Registers (or refreshes) a native device for the signed-in account and returns its id. Push tokens are optional. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const session = await getSession();
  const db = adminClient();
  if (!session || !db) return apiError(401, "UNAUTHENTICATED");
  if (!(await rateLimit(`dev:${session.userId}`, 20, 60 * 60_000)).ok)
    return apiError(429, "RATE_LIMITED");
  const b = parsed.data;
  const patch = {
    last_seen_at: new Date().toISOString(),
    revoked_at: null,
    name: b.name,
    ...(b.pushToken ? { push_token: b.pushToken } : {}),
  };
  if (b.deviceId) {
    const { data } = await db
      .from("devices")
      .update(patch)
      .eq("id", b.deviceId)
      .eq("account_id", session.userId)
      .select("id");
    if (data && data.length > 0) return apiOk({ deviceId: b.deviceId });
  }
  const { data, error } = await db
    .from("devices")
    .insert({ account_id: session.userId, platform: b.platform, ...patch })
    .select("id")
    .single();
  if (error || !data) return apiError(500, "ERROR");
  return apiOk({ deviceId: data.id });
}
