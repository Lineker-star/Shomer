import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { errorCode } from "@/lib/admin/errors";
import { canUpload, promoteOriginals } from "@/lib/staff-upload";
import { getSession } from "@/lib/session";
import { adminClient, userClient } from "@/lib/supabase-server";

const body = z.object({ titleId: z.uuid() });

/** One-click publish for an uploaded title. The database guard still needs a ready video (and the kids review for kids titles). */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  if (!(await getSession()) || !(await canUpload())) return apiError(403, "FORBIDDEN");
  const db = await userClient();
  if (!db) return apiError(503, "UNAVAILABLE");
  await promoteOriginals(parsed.data.titleId);
  const { error } = await db
    .from("titles")
    .update({ status: "published" })
    .eq("id", parsed.data.titleId);
  if (error) return apiError(409, errorCode(error.message, error.code));
  try {
    await adminClient()?.rpc("notify_new_title", { p_title_id: parsed.data.titleId });
  } catch {
    /* announcements are optional */
  }
  return apiOk({ ok: true });
}
