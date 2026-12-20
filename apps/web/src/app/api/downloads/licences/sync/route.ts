import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { syncLicences } from "@/lib/downloads";
import { nativeContext } from "@/lib/native-ctx";
import { rateLimit } from "@/lib/ratelimit";

const body = z.object({
  licences: z.array(z.object({ id: z.uuid(), played: z.boolean().optional() })).max(100),
});

/** The app sends the licences it holds; the server renews or revokes each (expired/revoked files are then deleted). */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const ctx = await nativeContext(req);
  if (!ctx) return apiError(401, "UNAUTHENTICATED");
  if (!(await rateLimit(`dlsync:${ctx.session.userId}`, 60, 60 * 60_000)).ok)
    return apiError(429, "RATE_LIMITED");
  return apiOk({ licences: await syncLicences(ctx, parsed.data.licences) });
}
