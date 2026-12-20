import { readFile } from "node:fs/promises";
import { join, normalize } from "node:path";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { verifyPlaybackToken } from "@shomer/core";
import { getEnv } from "@/env";
import { playbackSecret } from "@/lib/playback";
import { adminClient } from "@/lib/supabase-server";

/**
 * TEST MODE media: serves the bundled test clip (apps/web/mock-media) behind the same signed token the real
 * R2 media worker checks. The token is the first path segment so relative segment URLs inherit it.
 * Never used with real content; the real provider is `r2hls` (apps/media-worker).
 */
const TYPES: Record<string, string> = {
  ".m3u8": "application/vnd.apple.mpegurl",
  ".ts": "video/mp2t",
  ".vtt": "text/vtt; charset=utf-8",
  ".jpg": "image/jpeg",
};

// Remember "session is alive" for a few seconds so a burst of segment requests costs one lookup.
const alive = new Map<string, number>();

async function sessionAlive(sid: string): Promise<boolean> {
  const hit = alive.get(sid);
  if (hit && hit > Date.now()) return true;
  const db = adminClient();
  if (!db) return false;
  const { data } = await db
    .from("playback_sessions")
    .select("ended_at")
    .eq("id", sid)
    .maybeSingle();
  if (!data || data.ended_at) return false;
  alive.set(sid, Date.now() + 15_000);
  if (alive.size > 2000) alive.clear();
  return true;
}

const deny = (status: number, code: string) =>
  NextResponse.json({ error: { code } }, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(_req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const [token, ...rest] = path;
  const secret = playbackSecret();
  if (!token || !secret || getEnv().APP_ENV === "production") return deny(404, "NOT_FOUND");
  const res = await verifyPlaybackToken(token, secret, new Date());
  if (!res.ok) return deny(res.error === "EXPIRED" ? 410 : 403, res.error);
  if (!(await sessionAlive(res.claims.sid))) return deny(410, "SESSION_ENDED");

  const rel = normalize(rest.join("/"));
  const ext = rel.slice(rel.lastIndexOf("."));
  if (
    !TYPES[ext] ||
    rel.startsWith("..") ||
    rel.includes(":") ||
    /(^|[\\/])\.\.([\\/]|$)/.test(rel)
  ) {
    return deny(404, "NOT_FOUND");
  }
  // Enforce the quality cap carried in the token: rendition folders v0/v1/v2 = 240/360/480 p in the test ladder.
  const rendition = /^v(\d)\//.exec(rel.replace(/\\/g, "/"));
  const heights = [240, 360, 480];
  if (rendition && heights[Number(rendition[1])]! > res.claims.maxh)
    return deny(403, "QUALITY_CAPPED");

  try {
    let body = await readFile(join(process.cwd(), "mock-media", rel));
    if (rel === "master.m3u8") {
      // Hide renditions above the cap from the master playlist (the player can never pick them).
      const lines = body.toString("utf8").split("\n");
      const out: string[] = [];
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        const h = /RESOLUTION=\d+x(\d+)/.exec(line);
        if (line.startsWith("#EXT-X-STREAM-INF") && h && Number(h[1]) > res.claims.maxh) {
          i += 1; // drop the URI line too
          continue;
        }
        out.push(line);
      }
      body = Buffer.from(out.join("\n"));
    }
    return new NextResponse(new Uint8Array(body), {
      headers: { "Content-Type": TYPES[ext]!, "Cache-Control": "private, no-store" },
    });
  } catch {
    return deny(404, "NOT_FOUND");
  }
}
