import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { issueLicence } from "@/lib/downloads";
import { nativeContext } from "@/lib/native-ctx";
import { rateLimit } from "@/lib/ratelimit";

const body = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  episodeId: z.uuid().nullish(),
});

/** Requests an offline download licence. The server applies rights, plan, territory, device and download limits. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const ctx = await nativeContext(req);
  if (!ctx) return apiError(401, "UNAUTHENTICATED");
  if (!(await rateLimit(`dl:${ctx.session.userId}`, 30, 60 * 60_000)).ok)
    return apiError(429, "RATE_LIMITED");
  const r = await issueLicence({
    ...ctx,
    slug: parsed.data.slug,
    episodeId: parsed.data.episodeId ?? null,
  });
  if (!r.ok) return apiError(r.status, r.code);
  return apiOk(r);
}
