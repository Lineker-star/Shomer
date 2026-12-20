import "server-only";
import { z } from "zod";
import { getSession } from "./session";
import { userClient } from "./supabase-server";
import { partnerPortalEnabled } from "./partner";

export const MASTER_BUCKET = "partner-masters";
export const MASTER_MAX_BYTES = 5 * 1024 ** 3;
export const MASTER_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/x-matroska": "mkv",
};
export const submissionId = z.uuid();

/** Resolves the caller's own, still-editable submission (RLS decides; nothing else is trusted). */
export async function ownEditableSubmission(id: string) {
  if (!(await partnerPortalEnabled())) return null;
  const session = await getSession();
  const db = await userClient();
  if (!session || !db) return null;
  const { data } = await db
    .from("partner_submissions")
    .select("id,partner_id,status")
    .eq("id", id)
    .maybeSingle();
  if (!data || !["draft", "changes_requested"].includes(data.status)) return null;
  return { db, submission: data };
}
