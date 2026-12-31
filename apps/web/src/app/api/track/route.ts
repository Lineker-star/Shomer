import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { getActiveProfile, getSession } from "@/lib/session";
import { adminClient } from "@/lib/supabase-server";

const body = z.object({
  kind: z.enum(["page_view", "click"]),
  path: z.string().min(1).max(300).startsWith("/"),
  visitor: z.string().regex(/^[0-9a-f-]{16,64}$/i),
  title: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .max(120)
    .nullish(),
});

/** Counts a page view or a click on a title. No IP, user agent or personal data is stored; only a random browser id. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  if (/bot|crawl|spider/i.test(req.headers.get("user-agent") ?? "")) return apiOk({});
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const ip = await clientIp();
  if (!(await rateLimit(`track:${ip}`, 120, 60_000)).ok) return apiError(429, "RATE_LIMITED");
  const b = parsed.data;
  // Staff pages and API routes are not part of audience statistics.
  const path = b.path.split("?")[0]!.split("#")[0]!;
  if (/^\/([a-zA-Z-]+\/)?(admin|api|dev)(\/|$)/.test(path)) return apiOk({});
  const db = adminClient();
  if (!db) return apiOk({});
  const session = await getSession();
  // Kids profiles are never part of audience statistics (SPEC, children's privacy).
  if (session && (await getActiveProfile())?.isKids) return apiOk({});
  // Coarse country from the hosting edge (two letters). Never an IP address or a city.
  const cc = req.headers.get("x-vercel-ip-country") ?? "";
  await db.from("analytics_events").insert({
    country: /^[A-Za-z]{2}$/.test(cc) ? cc.toUpperCase() : null,
    kind: b.kind,
    path,
    visitor: b.visitor,
    account_id: session?.userId ?? null,
    title_slug: b.title ?? null,
  });
  return apiOk({});
}
