import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { startPlayback } from "@/lib/playback";
import { visitorCountry } from "@/lib/country";
import { rateLimit } from "@/lib/ratelimit";
import { DEVICE_COOKIE, getActiveProfile, getSession } from "@/lib/session";

const body = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  episodeId: z.uuid().nullish(),
  audioOnly: z.boolean().optional(),
});

/** Starts a playback session: the server decides access (decideAccess), enforces stream limits, signs a token. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const [session, profile] = await Promise.all([getSession(), getActiveProfile()]);
  if (!session) return apiError(401, "UNAUTHENTICATED");
  if (!profile) return apiError(409, "NO_PROFILE");
  const limit = await rateLimit(`play:${session.userId}`, 30, 60_000);
  if (!limit.ok) return apiError(429, "RATE_LIMITED", { "Retry-After": String(limit.retryAfterS) });

  const device =
    (await cookies()).get(DEVICE_COOKIE)?.value ?? req.headers.get("x-shomer-device") ?? undefined;
  const res = await startPlayback({
    accountId: session.userId,
    suspended: session.suspended,
    profile,
    deviceId: device && /^[0-9a-f-]{36}$/i.test(device) ? device : null,
    slug: parsed.data.slug,
    episodeId: parsed.data.episodeId ?? null,
    audioOnly: parsed.data.audioOnly ?? false,
    // Country comes from the edge, never from the client body.
    country: visitorCountry(req.headers) ?? "ZZ",
  });
  if (!res.ok) return apiError(res.status, res.code);
  return apiOk(res);
}
