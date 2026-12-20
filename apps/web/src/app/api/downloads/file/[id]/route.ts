import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { getEnv } from "@/env";
import { apiError } from "@/lib/api";
import { ownedDevice } from "@/lib/downloads";
import { getSession } from "@/lib/session";
import { adminClient } from "@/lib/supabase-server";

/**
 * Serves the offline file for an ACTIVE licence of the signed-in account on its registered device.
 * TEST MODE serves the bundled clip. The real provider (signed R2 offline_mp4 URL via the media worker) is not wired yet,
 * so production answers 503 rather than pretending.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return apiError(404, "NOT_FOUND");
  const session = await getSession();
  const db = adminClient();
  if (!session || !db) return apiError(401, "UNAUTHENTICATED");
  const { data: lic } = await db
    .from("download_licences")
    .select("status,expires_at,device_id")
    .eq("id", id)
    .eq("account_id", session.userId)
    .maybeSingle();
  if (!lic || lic.status !== "active" || new Date(lic.expires_at) <= new Date())
    return apiError(410, "LICENCE_INVALID");
  if (lic.device_id !== (await ownedDevice(session.userId, req.headers.get("x-shomer-device"))))
    return apiError(403, "WRONG_DEVICE");
  if (getEnv().APP_ENV === "production") return apiError(503, "NO_OFFLINE_PROVIDER");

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
