import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { getSession } from "@/lib/session";
import { adminClient } from "@/lib/supabase-server";

const body = z.object({ endpoint: z.url().max(1000) });

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const session = await getSession();
  const db = adminClient();
  if (!session || !db) return apiError(401, "UNAUTHENTICATED");
  await db
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", parsed.data.endpoint)
    .eq("account_id", session.userId);
  return apiOk({ ok: true });
}
