import type { NextRequest } from "next/server";
import { z } from "zod";
import { missingParts } from "@shomer/core";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { r2 } from "@/lib/r2";
import { canUpload, STAFF_BUCKET, STAFF_PROVIDER } from "@/lib/staff-upload";
import { adminClient } from "@/lib/supabase-server";

const body = z.object({
  assetId: z.uuid(),
  failed: z.boolean().optional(),
  /** Length read by the browser; only used to fill in what nobody has entered. */
  durationS: z.number().int().min(1).max(86_400).optional(),
});

/** Staff upload step 2: confirm the object exists, then queue the asset for processing. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  if (!(await canUpload())) return apiError(403, "FORBIDDEN");
  const svc = adminClient();
  if (!svc) return apiError(503, "UNAVAILABLE");
  const { data: asset } = await svc
    .from("video_assets")
    .select("id,kind,title_id,episode_id,provider,r2_prefix,status,size_bytes")
    .eq("id", parsed.data.assetId)
    .maybeSingle();
  // A repeated confirmation (the first answer was lost on the way) is a success, not an error.
  if (asset?.provider === "r2hls" && asset.status === "ready" && !parsed.data.failed)
    return apiOk({ ok: true, size: Number(asset.size_bytes ?? 0) });
  if (
    !asset ||
    (asset.provider !== STAFF_PROVIDER && asset.provider !== "r2hls") ||
    !asset.r2_prefix ||
    asset.status !== "awaiting_upload"
  )
    return apiError(404, "NOT_FOUND");
  if (parsed.data.failed) {
    if (asset.provider === "r2hls")
      await r2()
        ?.abortUpload(asset.r2_prefix)
        .catch(() => undefined);
    await svc
      .from("video_assets")
      .update({ status: "failed", error: "upload interrupted" })
      .eq("id", asset.id);
    return apiOk({ ok: true });
  }
  if (asset.provider === "r2hls") {
    const store = r2();
    if (!store) return apiError(503, "UNAVAILABLE");
    const uploadId = await store.openUpload(asset.r2_prefix);
    if (uploadId) {
      const parts = await store.listParts(asset.r2_prefix, uploadId);
      if (missingParts(Number(asset.size_bytes ?? 0), parts).length)
        return apiError(409, "PARTS_MISSING");
      try {
        await store.completeUpload(asset.r2_prefix, uploadId, parts);
      } catch (e) {
        console.error("staff upload: joining parts failed", (e as Error).name);
        return apiError(502, "STORAGE");
      }
    }
    const size = await store.masterSize(asset.r2_prefix);
    if (!size) return apiError(404, "NOT_UPLOADED");
    // No conversion: the original plays as uploaded, so it is ready (and publishable) straight away.
    const { error: e1 } = await svc
      .from("video_assets")
      .update({
        status: "ready",
        delivery: "direct",
        size_bytes: size,
        error: null,
        ...(parsed.data.durationS ? { duration_s: parsed.data.durationS } : {}),
      })
      .eq("id", asset.id);
    if (e1) return apiError(500, "ERROR");
    if (parsed.data.durationS && asset.kind === "main") {
      const duration_s = parsed.data.durationS;
      if (asset.title_id)
        await svc
          .from("titles")
          .update({ duration_s })
          .eq("id", asset.title_id)
          .is("duration_s", null);
      if (asset.episode_id)
        await svc
          .from("episodes")
          .update({ duration_s })
          .eq("id", asset.episode_id)
          .is("duration_s", null);
    }
    return apiOk({ ok: true, size });
  }
  const slash = asset.r2_prefix.lastIndexOf("/");
  const dir = asset.r2_prefix.slice(0, slash);
  const name = asset.r2_prefix.slice(slash + 1);
  const { data: files } = await svc.storage.from(STAFF_BUCKET).list(dir, { limit: 100 });
  const file = files?.find((f) => f.name === name);
  const size = Number(file?.metadata?.size ?? 0);
  if (!file || !size) return apiError(404, "NOT_UPLOADED");
  const { error } = await svc
    .from("video_assets")
    .update({ status: "queued", size_bytes: size })
    .eq("id", asset.id);
  if (error) return apiError(500, "ERROR");
  return apiOk({ ok: true, size });
}
