import type { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api";
import { visitorCountry } from "@/lib/country";
import { r2 } from "@/lib/r2";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { getActiveProfile, getSession } from "@/lib/session";
import { findTrailer } from "@/lib/trailer";

/** A one-hour signed link to a title's trailer. Open to guests; the same rules as the title page decide. */
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("slug") ?? "";
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return apiError(400, "INVALID");
  if (!(await rateLimit(`trailer:${await clientIp()}`, 60, 10 * 60_000)).ok)
    return apiError(429, "RATE_LIMITED");
  const [session, profile] = await Promise.all([getSession(), getActiveProfile()]);
  const res = await findTrailer({
    slug,
    profile,
    suspended: session?.suspended ?? false,
    country: visitorCountry(req.headers),
  });
  if (!res.ok) return apiError(res.status, res.code);
  const url = await r2()?.presignGet(res.key, 3600);
  return url ? apiOk({ url }) : apiError(503, "UNAVAILABLE");
}
