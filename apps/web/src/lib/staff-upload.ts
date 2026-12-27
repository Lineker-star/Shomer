import "server-only";
import { getMyRoles } from "./admin/ctx";
import { ensureCover } from "./cover";
import { r2 } from "./r2";
import { adminClient } from "./supabase-server";

export const STAFF_BUCKET = "staff-masters";
export const STAFF_MAX_BYTES = 5 * 1024 ** 3;
export const STAFF_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/x-matroska": "mkv",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/flac": "flac",
};
export const STAFF_PROVIDER = "staff-upload";

export async function canUpload(): Promise<boolean> {
  const roles = await getMyRoles();
  return roles.includes("super_admin") || roles.includes("content_admin");
}

export const slugify = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "untitled";

/**
 * Uploads that were queued for conversion (or stuck/failed in it) are made playable as uploaded: if the original file is
 * in storage, the asset becomes ready (delivery "direct"). Run before publishing so nothing waits on a converter.
 */
export async function promoteOriginals(titleId: string): Promise<void> {
  // Every published title has a cover: a missing poster/backdrop gets the brand placeholder (a real frame replaces nothing).
  await ensureCover(titleId, null);
  const svc = adminClient();
  const store = r2();
  if (!svc || !store) return;
  const { data } = await svc
    .from("video_assets")
    .select("id,r2_prefix")
    .eq("title_id", titleId)
    .eq("provider", "r2hls")
    .eq("kind", "main")
    .in("status", ["queued", "processing", "failed"])
    .not("r2_prefix", "is", null);
  for (const a of data ?? []) {
    const size = a.r2_prefix ? await store.masterSize(a.r2_prefix) : null;
    if (!size) continue;
    await svc
      .from("video_assets")
      .update({ status: "ready", delivery: "direct", size_bytes: size, error: null })
      .eq("id", a.id);
    await svc
      .from("video_jobs")
      .update({ status: "failed" })
      .eq("asset_id", a.id)
      .in("status", ["queued", "processing"]);
  }
}
