import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import sharp from "sharp";
import { z } from "zod";
import { processArtwork } from "@/lib/admin/artwork";
import { apiError, apiOk, sameOrigin } from "@/lib/api";
import { canUpload } from "@/lib/staff-upload";
import { getSession } from "@/lib/session";
import { adminClient } from "@/lib/supabase-server";

const MAX = 8 * 1024 * 1024;

/**
 * Automatic cover: the browser grabs a frame from the uploaded video and sends it here. It becomes the poster (2:3, smart
 * crop) and the backdrop (16:9) ONLY where the title has none yet, so an image the admin chose is never replaced.
 */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  if (!(await getSession()) || !(await canUpload())) return apiError(403, "FORBIDDEN");
  const form = await req.formData().catch(() => null);
  const titleId = z.uuid().safeParse(form?.get("titleId"));
  const file = form?.get("file");
  if (!titleId.success || !(file instanceof File) || file.size === 0 || file.size > MAX)
    return apiError(400, "INVALID");
  const db = adminClient();
  if (!db) return apiError(503, "UNAVAILABLE");
  const { data: existing } = await db.from("artwork").select("kind").eq("title_id", titleId.data);
  const have = new Set((existing ?? []).map((a) => a.kind));
  const todo = (["poster", "backdrop"] as const).filter((k) => !have.has(k));
  if (todo.length === 0) return apiOk({ ok: true, created: [] });
  try {
    const src = Buffer.from(await file.arrayBuffer());
    for (const kind of todo) {
      const buf =
        kind === "poster"
          ? await sharp(src, { limitInputPixels: 50_000_000 })
              .rotate()
              .resize(800, 1200, { fit: "cover", position: sharp.strategy.attention })
              .jpeg({ quality: 88 })
              .toBuffer()
          : src;
      const art = await processArtwork(
        db,
        buf,
        `${titleId.data}/${kind}-${randomUUID().slice(0, 8)}`,
      );
      const { error } = await db.from("artwork").insert({
        title_id: titleId.data,
        kind,
        r2_key: art.keys[art.keys.length - 1] ?? null,
        variants: art.variants,
        blurhash: art.blurhash,
      });
      if (error) return apiError(500, "ERROR");
    }
  } catch {
    return apiError(422, "BAD_IMAGE");
  }
  return apiOk({ ok: true, created: todo });
}
