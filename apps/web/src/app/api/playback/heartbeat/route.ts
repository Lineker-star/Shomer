import type { NextRequest } from "next/server";
import { z } from "zod";
import { isCompleted, STALE_AFTER_S } from "@shomer/core";
import { apiError, apiOk, readJson, sameOrigin } from "@/lib/api";
import { getActiveProfile, getSession } from "@/lib/session";
import { adminClient, userClient } from "@/lib/supabase-server";

const body = z.object({
  sessionId: z.uuid(),
  positionS: z.number().min(0).max(86_400),
  durationS: z.number().positive().max(86_400).nullish(),
  /** "end" closes the session (also used from sendBeacon on unload). */
  end: z.boolean().optional(),
  watchedS: z.number().min(0).max(86_400).optional(),
});

/** Keeps the stream slot alive and saves progress. Ownership is checked against the account, never trusted from the client. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError(403, "BAD_ORIGIN");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "INVALID");
  const [session, profile] = await Promise.all([getSession(), getActiveProfile()]);
  const admin = adminClient();
  const db = await userClient();
  if (!session || !profile || !admin || !db) return apiError(401, "UNAUTHENTICATED");
  const b = parsed.data;

  const { data: ps } = await admin
    .from("playback_sessions")
    .select("id,title_id,episode_id,profile_id,ended_at,last_heartbeat_at")
    .eq("id", b.sessionId)
    .eq("account_id", session.userId)
    .maybeSingle();
  if (!ps || ps.profile_id !== profile.id) return apiError(404, "NOT_FOUND");
  if (ps.ended_at) return apiError(410, "SESSION_ENDED");
  // A session that went quiet long enough may have lost its slot to another device: make the client start again.
  const quietS = (Date.now() - new Date(ps.last_heartbeat_at).getTime()) / 1000;
  if (quietS > STALE_AFTER_S * 20) return apiError(410, "SESSION_EXPIRED");

  const now = new Date().toISOString();
  await admin
    .from("playback_sessions")
    .update(b.end ? { last_heartbeat_at: now, ended_at: now } : { last_heartbeat_at: now })
    .eq("id", ps.id);

  // Screen-time limit reached mid-stream: end the session and tell the player.
  if (!b.end && profile.isKids) {
    const { data: lim } = await admin
      .from("viewer_profiles")
      .select("daily_limit_min")
      .eq("id", profile.id)
      .maybeSingle();
    if (lim?.daily_limit_min != null) {
      const { data: used } = await admin.rpc("profile_screen_seconds", { p_profile: profile.id });
      if ((used ?? 0) >= lim.daily_limit_min * 60) {
        await admin.from("playback_sessions").update({ ended_at: now }).eq("id", ps.id);
        return apiError(403, "SCREEN_TIME_LIMIT");
      }
    }
  }

  const position = Math.floor(b.positionS);
  const duration = b.durationS ? Math.floor(b.durationS) : null;
  const completed = isCompleted({ positionS: position, durationS: duration });
  // Progress is written as the viewer (RLS: owns_profile), so a forged profile id cannot be saved.
  const { error } = await db.from("watch_progress").upsert(
    {
      profile_id: profile.id,
      title_id: ps.title_id,
      episode_id: ps.episode_id,
      position_s: completed ? 0 : position,
      duration_s: duration,
      completed,
    },
    { onConflict: "profile_id,episode_key" },
  );
  if (error) return apiError(500, "PROGRESS_FAILED");
  if (b.end && b.watchedS && b.watchedS >= 5) {
    await db.from("watch_history").insert({
      profile_id: profile.id,
      title_id: ps.title_id,
      episode_id: ps.episode_id,
      seconds_watched: Math.floor(b.watchedS),
    });
  }
  return apiOk({ ok: true, completed });
}
