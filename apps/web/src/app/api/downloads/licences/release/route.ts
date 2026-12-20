import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { getSession } from "@/lib/session";
import { adminClient } from "@/lib/supabase-server";

const body = z.object({ id: z.uuid() });

/** The user deleted a download on the device: free the slot. Only the owner's active licences can be released. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const session = await getSession();
  const db = adminClient();
  if (!session || !db) return apiError(401, "UNAUTHENTICATED");
  await db
    .from("download_licences")
    .update({ status: "revoked", revoked_reason: "user_removed" })
    .eq("id", parsed.data.id)
    .eq("account_id", session.userId)
    .eq("status", "active");
  return apiOk({ ok: true });
}
