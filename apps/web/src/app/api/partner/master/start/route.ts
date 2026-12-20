import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import {
  MASTER_BUCKET,
  MASTER_MAX_BYTES,
  MASTER_TYPES,
  ownEditableSubmission,
  submissionId,
} from "@/lib/partner-master";
import { rateLimit } from "@/lib/ratelimit";
import { adminClient } from "@/lib/supabase-server";

const body = z.object({
  submissionId,
  contentType: z.string().max(100),
  size: z.number().int().positive(),
});

/** Issues a one-file, short-lived signed upload URL after proving the caller owns an editable submission. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const ext = MASTER_TYPES[parsed.data.contentType];
  if (!ext) return apiError(415, "BAD_TYPE");
  if (parsed.data.size > MASTER_MAX_BYTES) return apiError(413, "TOO_LARGE");
  const own = await ownEditableSubmission(parsed.data.submissionId);
  if (!own) return apiError(403, "FORBIDDEN");
  if (!(await rateLimit(`master:${own.submission.partner_id}`, 20, 60 * 60_000)).ok)
    return apiError(429, "RATE_LIMITED");
  const svc = adminClient();
  if (!svc) return apiError(503, "UNAVAILABLE");
  const path = `partners/${own.submission.partner_id}/${own.submission.id}/${randomUUID()}.${ext}`;
  const { data, error } = await svc.storage.from(MASTER_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return apiError(500, "ERROR");
  return apiOk({ path, token: data.token, bucket: MASTER_BUCKET });
}
