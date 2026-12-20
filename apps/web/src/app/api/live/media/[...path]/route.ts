import { readFile } from "node:fs/promises";
import { join, normalize } from "node:path";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { verifyPlaybackToken } from "@shomer/core";
import { getEnv } from "@/env";
import { playbackSecret } from "@/lib/playback";
import { adminClient } from "@/lib/supabase-server";

/** TEST MODE live stream: the bundled test clip served behind a token bound to a live session. Never used in production. */
const TYPES: Record<string, string> = {
  ".m3u8": "application/vnd.apple.mpegurl",
  ".ts": "video/mp2t",
};
const deny = (status: number, code: string) =>
  NextResponse.json({ error: { code } }, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(_req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const [token, ...rest] = path;
  const secret = playbackSecret();
  if (!token || !secret || getEnv().APP_ENV === "production") return deny(404, "NOT_FOUND");
  const res = await verifyPlaybackToken(token, secret, new Date());
  if (!res.ok) return deny(res.error === "EXPIRED" ? 410 : 403, res.error);
  const db = adminClient();
  const { data: ls } = db
    ? await db.from("live_sessions").select("ended_at").eq("id", res.claims.sid).maybeSingle()
    : { data: null };
  if (!ls || ls.ended_at) return deny(410, "SESSION_ENDED");
  const rel = normalize(rest.join("/"));
  const ext = rel.slice(rel.lastIndexOf("."));
  if (
    !TYPES[ext] ||
    rel.startsWith("..") ||
    rel.includes(":") ||
    /(^|[\\/])\.\.([\\/]|$)/.test(rel)
  )
    return deny(404, "NOT_FOUND");
  try {
    const body = await readFile(join(process.cwd(), "mock-media", rel));
    return new NextResponse(new Uint8Array(body), {
      headers: { "Content-Type": TYPES[ext]!, "Cache-Control": "private, no-store" },
    });
  } catch {
    return deny(404, "NOT_FOUND");
  }
}
