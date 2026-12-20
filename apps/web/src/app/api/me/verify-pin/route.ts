import type { NextRequest } from "next/server";
import { z } from "zod";
import { isValidPinFormat } from "@shomer/core";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { verifyPin } from "@/lib/pin-server";
import { rateLimit } from "@/lib/ratelimit";
import { getSession } from "@/lib/session";

const body = z.object({ pin: z.string().max(8) });

/** Checks the account's parental PIN (used by the native app to leave a kids profile). Lockout lives in the database. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success || !isValidPinFormat(parsed.data.pin)) return apiError(400, "INVALID");
  const session = await getSession();
  if (!session) return apiError(401, "UNAUTHENTICATED");
  if (!(await rateLimit(`pinv:${session.userId}`, 12, 15 * 60_000)).ok)
    return apiError(429, "RATE_LIMITED");
  const r = await verifyPin(session.userId, parsed.data.pin);
  if (r.status === "ok" || r.status === "no_pin") return apiOk({ ok: true });
  if (r.status === "wrong") return apiError(403, "WRONG_PIN");
  return apiError(423, "LOCKED");
}
