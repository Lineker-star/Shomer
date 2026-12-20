import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { getSession } from "@/lib/session";
import { adminClient } from "@/lib/supabase-server";

const body = z.object({ sessionId: z.uuid(), end: z.boolean().optional() });

/** Keeps the live stream slot alive; ownership is checked against the signed-in account. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const [session, db] = [await getSession(), adminClient()];
  if (!session || !db) return apiError(401, "UNAUTHENTICATED");
  const { data: ls } = await db
    .from("live_sessions")
    .select("id,ended_at,event_id")
    .eq("id", parsed.data.sessionId)
    .eq("account_id", session.userId)
    .maybeSingle();
  if (!ls) return apiError(404, "NOT_FOUND");
  if (ls.ended_at) return apiError(410, "SESSION_ENDED");
  const { data: ev } = await db.from("live_events").select("status").eq("id", ls.event_id).single();
  const now = new Date().toISOString();
  const finished = parsed.data.end || ev?.status !== "live";
  await db
    .from("live_sessions")
    .update(finished ? { last_heartbeat_at: now, ended_at: now } : { last_heartbeat_at: now })
    .eq("id", ls.id);
  // The event ending is told to the player so it can show the end screen.
  return apiOk({ ok: true, live: ev?.status === "live" });
}
