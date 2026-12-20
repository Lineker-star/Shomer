import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { listChat, postChat } from "@/lib/live-chat";
import { rateLimit } from "@/lib/ratelimit";
import { getActiveProfile, getSession } from "@/lib/session";

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** Polling read: new visible messages since `after`. Only viewers with an open live session may read. */
export async function GET(req: NextRequest) {
  const s = slug.safeParse(req.nextUrl.searchParams.get("slug"));
  if (!s.success) return apiError(400, "INVALID");
  const session = await getSession();
  if (!session) return apiError(401, "UNAUTHENTICATED");
  if (!(await rateLimit(`chatr:${session.userId}`, 60, 60_000)).ok)
    return apiError(429, "RATE_LIMITED");
  const res = await listChat(s.data, session.userId, req.nextUrl.searchParams.get("after"));
  if (!res.ok) return apiError(res.status, res.code);
  return apiOk({ messages: res.messages });
}

const body = z.object({ slug, text: z.string().max(1000) });

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const [session, profile] = await Promise.all([getSession(), getActiveProfile()]);
  if (!session) return apiError(401, "UNAUTHENTICATED");
  if (!profile || profile.isKids) return apiError(403, "KIDS_PROFILE");
  if (session.suspended) return apiError(403, "ACCOUNT_SUSPENDED");
  const res = await postChat({
    slug: parsed.data.slug,
    accountId: session.userId,
    name: profile.name,
    body: parsed.data.text,
  });
  if (!res.ok) return apiError(res.status, res.code);
  return apiOk({ ok: true });
}
