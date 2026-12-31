import type { NextRequest } from "next/server";
import { missingParts } from "@shomer/core";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { r2 } from "@/lib/r2";
import { rateLimit } from "@/lib/ratelimit";
import { getSession } from "@/lib/session";
import { canUpload } from "@/lib/staff-upload";
import { adminClient } from "@/lib/supabase-server";

const body = z.object({ assetId: z.uuid(), size: z.number().int().positive() });
const BATCH = 12;

/**
 * Staff upload, large files: which parts storage already holds, and signed one-hour URLs for the next missing ones.
 * Called repeatedly until nothing is missing; also how an interrupted upload continues, even days later.
 */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const session = await getSession();
  if (!session || !(await canUpload())) return apiError(403, "FORBIDDEN");
  if (!(await rateLimit(`staffparts:${session.userId}`, 3000, 60 * 60_000)).ok)
    return apiError(429, "RATE_LIMITED");
  const svc = adminClient();
  const store = r2();
  if (!svc || !store) return apiError(503, "UNAVAILABLE");
  const { data: asset } = await svc
    .from("video_assets")
    .select("id,provider,r2_prefix,status,size_bytes")
    .eq("id", parsed.data.assetId)
    .maybeSingle();
  if (
    !asset?.r2_prefix ||
    asset.provider !== "r2hls" ||
    asset.status !== "awaiting_upload" ||
    Number(asset.size_bytes) !== parsed.data.size
  )
    return apiError(404, "NOT_FOUND");
  const key = asset.r2_prefix;
  const uploadId = await store.openUpload(key);
  if (!uploadId) {
    // Already joined (the confirmation was lost): nothing left to send, only to confirm.
    if ((await store.masterSize(key)) === parsed.data.size)
      return apiOk({ missing: [], parts: [] });
    return apiError(404, "NOT_FOUND");
  }
  const missing = missingParts(parsed.data.size, await store.listParts(key, uploadId));
  const parts = await Promise.all(
    missing
      .slice(0, BATCH)
      .map(async (n) => ({ n, url: await store.presignPart(key, uploadId, n) })),
  );
  return apiOk({ missing, parts });
}
