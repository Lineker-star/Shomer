import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, sameOrigin } from "@/lib/api";
import { ensureCover } from "@/lib/cover";
import { canUpload } from "@/lib/staff-upload";
import { getSession } from "@/lib/session";

const MAX = 8 * 1024 * 1024;

/**
 * Automatic cover: the browser sends a frame grabbed from the uploaded video (or nothing, when the browser could not
 * decode it, and a brand placeholder is made instead). Only missing posters/backdrops are created.
 */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  if (!(await getSession()) || !(await canUpload())) return apiError(403, "FORBIDDEN");
  const form = await req.formData().catch(() => null);
  const titleId = z.uuid().safeParse(form?.get("titleId"));
  const file = form?.get("file");
  if (!titleId.success) return apiError(400, "INVALID");
  if (file instanceof File && file.size > MAX) return apiError(400, "INVALID");
  const frame =
    file instanceof File && file.size > 0 ? Buffer.from(await file.arrayBuffer()) : null;
  return apiOk({ ok: true, created: await ensureCover(titleId.data, frame) });
}
