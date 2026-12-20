import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { MASTER_BUCKET, ownEditableSubmission, submissionId } from "@/lib/partner-master";
import { adminClient } from "@/lib/supabase-server";

const body = z.object({ submissionId, path: z.string().max(300) });

/** Records the uploaded master after checking the object really exists under the partner's own prefix. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const own = await ownEditableSubmission(parsed.data.submissionId);
  if (!own) return apiError(403, "FORBIDDEN");
  const dir = `partners/${own.submission.partner_id}/${own.submission.id}`;
  const { path } = parsed.data;
  if (
    !path.startsWith(`${dir}/`) ||
    path.includes("..") ||
    path.slice(dir.length + 1).includes("/")
  )
    return apiError(400, "INVALID");
  const svc = adminClient();
  if (!svc) return apiError(503, "UNAVAILABLE");
  const { data: files } = await svc.storage.from(MASTER_BUCKET).list(dir, { limit: 100 });
  const file = files?.find((f) => `${dir}/${f.name}` === path);
  const size = Number(file?.metadata?.size ?? 0);
  if (!file || !size) return apiError(404, "NOT_UPLOADED");
  const old = (
    await own.db
      .from("partner_submissions")
      .select("master_path")
      .eq("id", own.submission.id)
      .single()
  ).data?.master_path;
  const { error } = await own.db
    .from("partner_submissions")
    .update({ master_path: path, master_size: size })
    .eq("id", own.submission.id);
  if (error) return apiError(500, "ERROR");
  if (old && old !== path) await svc.storage.from(MASTER_BUCKET).remove([old]);
  return apiOk({ ok: true, size });
}
