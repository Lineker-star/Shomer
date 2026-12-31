import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { r2 } from "@/lib/r2";
import { UPLOAD_PART_BYTES } from "@shomer/core";
import { rateLimit } from "@/lib/ratelimit";
import { getSession } from "@/lib/session";
import {
  canUpload,
  slugify,
  STAFF_BUCKET,
  STAFF_MAX_BYTES,
  STAFF_PROVIDER,
  STAFF_TYPES,
} from "@/lib/staff-upload";
import { adminClient, userClient } from "@/lib/supabase-server";

const TYPES = [
  "film",
  "series",
  "music_video",
  "kids_film",
  "kids_series",
  "documentary",
  "teaching",
  "short",
  "trailer",
] as const;
const body = z.object({
  titleId: z.uuid().optional(),
  episodeId: z.uuid().optional(),
  kind: z.enum(["main", "trailer"]).default("main"),
  title: z.string().trim().min(1).max(200).optional(),
  type: z.enum(TYPES).optional(),
  filename: z.string().max(255),
  contentType: z.string().max(100),
  size: z.number().int().positive(),
});

/** Staff upload step 1: (optionally) create a draft title, register the asset and issue one short-lived signed upload URL. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const b = parsed.data;
  // A trailer belongs to an existing title or series, never to one episode.
  if (b.kind === "trailer" && (!b.titleId || b.episodeId)) return apiError(400, "INVALID");
  const session = await getSession();
  if (!session || !(await canUpload())) return apiError(403, "FORBIDDEN");
  if (!STAFF_TYPES[b.contentType]) return apiError(415, "BAD_TYPE");
  if (b.size > STAFF_MAX_BYTES) return apiError(413, "TOO_LARGE");
  if (!(await rateLimit(`staffup:${session.userId}`, 120, 60 * 60_000)).ok)
    return apiError(429, "RATE_LIMITED");
  const db = await userClient();
  const svc = adminClient();
  if (!db || !svc) return apiError(503, "UNAVAILABLE");

  let titleId = b.titleId;
  let slug: string | null = null;
  if (titleId) {
    const { data } = await db.from("titles").select("id,slug").eq("id", titleId).maybeSingle();
    if (!data) return apiError(404, "NOT_FOUND");
    slug = data.slug;
  } else {
    if (!b.title || !b.type) return apiError(400, "INVALID");
    const kids = b.type === "kids_film" || b.type === "kids_series";
    const base = slugify(b.title);
    for (let i = 0; i < 4 && !titleId; i++) {
      const candidate = i === 0 ? base : `${base}-${randomUUID().slice(0, 4)}`;
      const { data, error } = await db
        .from("titles")
        .insert({
          type: b.type,
          slug: candidate,
          original_title: b.title,
          original_locale: "en",
          age_rating: kids ? "all" : "13",
          is_kids_safe: kids,
          kids_review_status: kids ? "pending" : "none",
          is_free: false,
          created_by: session.userId,
        })
        .select("id")
        .single();
      if (data) {
        titleId = data.id;
        slug = candidate;
        await db
          .from("title_translations")
          .insert({ title_id: data.id, locale: "en", title: b.title, source: "original" });
        await db.from("access_rules").insert({ title_id: data.id, requirement: "plan" });
      } else if (error && error.code !== "23505") {
        console.error("staff upload: title insert failed", error.code, error.message);
        return apiError(500, "ERROR");
      }
    }
    if (!titleId) return apiError(409, "SLUG_TAKEN");
  }

  const store = r2();
  // An episode upload attaches the video to that episode (it must belong to the title).
  if (b.episodeId) {
    const { data: ep } = await svc
      .from("episodes")
      .select("id,season_id,series_seasons!inner(series_title_id)")
      .eq("id", b.episodeId)
      .maybeSingle();
    if (!ep || ep.series_seasons.series_title_id !== titleId) return apiError(404, "NOT_FOUND");
  }
  const path = `${store ? "masters/" : ""}titles/${titleId}/${randomUUID()}.${STAFF_TYPES[b.contentType]}`;
  const { data: asset, error: aerr } = await svc
    .from("video_assets")
    .insert({
      ...(b.episodeId ? { episode_id: b.episodeId } : { title_id: titleId }),
      kind: b.kind,
      status: "awaiting_upload",
      provider: store ? "r2hls" : STAFF_PROVIDER,
      r2_prefix: path,
      source_filename: b.filename.slice(0, 255),
      size_bytes: b.size,
    })
    .select("id")
    .single();
  if (aerr || !asset) {
    console.error("staff upload: asset insert failed", aerr?.code, aerr?.message);
    return apiError(500, "ERROR");
  }
  if (store) {
    // Cloudflare R2: the browser uploads straight to the private masters bucket. Anything bigger than one part goes up in
    // parts (signed by ../parts), so a dropped connection only repeats the part it interrupted.
    if (b.size > UPLOAD_PART_BYTES) {
      try {
        await store.createUpload(path, b.contentType);
      } catch (e) {
        console.error("staff upload: multipart start failed", (e as Error).name);
        await svc
          .from("video_assets")
          .update({ status: "failed", error: "storage refused the upload" })
          .eq("id", asset.id);
        return apiError(502, "STORAGE");
      }
      return apiOk({ titleId, slug, assetId: asset.id, path, multipart: true });
    }
    const url = await store.presignPut(path, b.contentType);
    return apiOk({ titleId, slug, assetId: asset.id, path, url });
  }
  const { data: signed, error } = await svc.storage.from(STAFF_BUCKET).createSignedUploadUrl(path);
  if (error || !signed) {
    console.error("staff upload: signed url failed", error?.message);
    return apiError(500, "ERROR");
  }
  return apiOk({
    titleId,
    slug,
    assetId: asset.id,
    path,
    token: signed.token,
    bucket: STAFF_BUCKET,
  });
}
