import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { signPlaybackToken } from "@shomer/core";
import { getEnv } from "@/env";
import { apiError } from "@/lib/api";
import { ownedDevice } from "@/lib/downloads";
import { playbackSecret } from "@/lib/playback";
import { r2 } from "@/lib/r2";
import { getSession } from "@/lib/session";
import { adminClient } from "@/lib/supabase-server";

/**
 * Serves the offline file for an ACTIVE licence of the signed-in account on its registered device.
 * TEST MODE serves the bundled clip. With VIDEO_PROVIDER=r2hls (and always in production) it redirects to the media worker
 * with a short-lived token (code written against the worker tests; not yet run against real R2).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return apiError(404, "NOT_FOUND");
  const session = await getSession();
  const db = adminClient();
  if (!session || !db) return apiError(401, "UNAUTHENTICATED");
  const { data: lic } = await db
    .from("download_licences")
    .select("status,expires_at,device_id,title_id,episode_id")
    .eq("id", id)
    .eq("account_id", session.userId)
    .maybeSingle();
  if (!lic || lic.status !== "active" || new Date(lic.expires_at) <= new Date())
    return apiError(410, "LICENCE_INVALID");
  if (lic.device_id !== (await ownedDevice(session.userId, req.headers.get("x-shomer-device"))))
    return apiError(403, "WRONG_DEVICE");
  // An uploaded original is served straight from private storage through a short-lived signed link.
  // The app asks for the link as JSON (?resolve=1) so it never forwards its sign-in header to the storage host.
  const dq = db
    .from("video_assets")
    .select("r2_prefix")
    .eq("kind", "main")
    .eq("status", "ready")
    .eq("delivery", "direct")
    .not("r2_prefix", "is", null)
    .limit(1);
  const { data: direct } = await (
    lic.episode_id ? dq.eq("episode_id", lic.episode_id) : dq.eq("title_id", lic.title_id)
  ).maybeSingle();
  if (direct?.r2_prefix) {
    const store = r2();
    if (!store) return apiError(503, "NO_OFFLINE_PROVIDER");
    const url = await store.presignGet(direct.r2_prefix, 6 * 3600);
    if (req.nextUrl.searchParams.get("resolve") === "1")
      return NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } });
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
  }
  if (req.nextUrl.searchParams.get("resolve") === "1") return NextResponse.json({});
  const env = getEnv();
  if (env.APP_ENV === "production" || env.VIDEO_PROVIDER === "r2hls") {
    // Real delivery: redirect to the media worker with a 30-minute token for the offline rendition (R2 range requests).
    const secret = playbackSecret();
    if (!secret || !env.MEDIA_WORKER_URL) return apiError(503, "NO_OFFLINE_PROVIDER");
    const q = db
      .from("video_assets")
      .select("id,kind")
      .in("kind", ["offline_mp4", "main"])
      .eq("status", "ready")
      .eq("provider", "r2hls");
    const { data: assets } = await (lic.episode_id
      ? q.eq("episode_id", lic.episode_id)
      : q.eq("title_id", lic.title_id));
    // An explicit offline_mp4 asset wins; otherwise the transcoder's offline.mp4 sits next to the main HLS files.
    const asset =
      assets?.find((a) => a.kind === "offline_mp4") ?? assets?.find((a) => a.kind === "main");
    if (!asset) return apiError(404, "NO_OFFLINE_FILE");
    const token = await signPlaybackToken(
      { sid: id, aid: asset.id, exp: Math.floor(Date.now() / 1000) + 1800, maxh: 480 },
      secret,
    );
    return NextResponse.redirect(
      `${env.MEDIA_WORKER_URL.replace(/\/$/, "")}/v/${token}/offline.mp4`,
      302,
    );
  }

  const file = await readFile(join(process.cwd(), "mock-media", "offline.mp4"));
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  const headers = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
  };
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), file.length - 1) : file.length - 1;
    if (start > end || start >= file.length)
      return new NextResponse(null, {
        status: 416,
        headers: { ...headers, "Content-Range": `bytes */${file.length}` },
      });
    return new NextResponse(new Uint8Array(file.subarray(start, end + 1)), {
      status: 206,
      headers: {
        ...headers,
        "Content-Range": `bytes ${start}-${end}/${file.length}`,
        "Content-Length": String(end - start + 1),
      },
    });
  }
  return new NextResponse(new Uint8Array(file), {
    headers: { ...headers, "Content-Length": String(file.length) },
  });
}
