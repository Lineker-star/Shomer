import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyPlaybackToken } from "@shomer/core";
import { apiError } from "@/lib/api";
import { CAPTION_PREFIX, playbackSecret } from "@/lib/playback";
import { r2 } from "@/lib/r2";
import { adminClient } from "@/lib/supabase-server";

/** An approved caption file, only for the holder of a live playback session of that same title or episode. */
export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ token: string; id: string }> },
) {
  const { token, id } = await ctx.params;
  const secret = playbackSecret();
  const db = adminClient();
  const store = r2();
  if (!secret || !db || !store) return apiError(503, "UNCONFIGURED");
  if (!z.uuid().safeParse(id).success) return apiError(404, "NOT_FOUND");
  const res = await verifyPlaybackToken(token, secret, new Date());
  if (!res.ok) return apiError(res.error === "EXPIRED" ? 410 : 403, res.error);
  const [{ data: session }, { data: track }] = await Promise.all([
    db
      .from("playback_sessions")
      .select("title_id,episode_id,ended_at")
      .eq("id", res.claims.sid)
      .maybeSingle(),
    db
      .from("subtitle_tracks")
      .select("title_id,episode_id,r2_key")
      .eq("id", id)
      .eq("status", "approved")
      .maybeSingle(),
  ]);
  if (!session || session.ended_at) return apiError(410, "SESSION_ENDED");
  const matches = track?.episode_id
    ? track.episode_id === session.episode_id
    : track?.title_id === session.title_id && !session.episode_id;
  if (!track?.r2_key?.startsWith(CAPTION_PREFIX) || !matches) return apiError(404, "NOT_FOUND");
  const text = await store.getText(track.r2_key);
  if (!text) return apiError(404, "NOT_FOUND");
  return new NextResponse(text, {
    headers: { "Content-Type": "text/vtt; charset=utf-8", "Cache-Control": "private, no-store" },
  });
}
