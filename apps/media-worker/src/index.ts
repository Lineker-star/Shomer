/**
 * Cloudflare Worker for HLS delivery from R2. Every request is /v/<token>/<path>:
 *   - the token (HMAC, same format as the web app) must be valid and unexpired;
 *   - the master playlist is filtered to the token's quality cap (Data Saver / plan limit);
 *   - segments and playlists are streamed from R2 with Range support;
 *   - `key` returns the AES-128 key for the asset in the token (never listed in any playlist URL).
 * Objects live under assets/<assetId>/..., keys under keys/<assetId>.bin (a private bucket).
 * NOTE: this worker has not been exercised against real R2 yet (no Cloudflare account in development).
 */
import { verifyPlaybackToken } from "@shomer/core";

interface R2ObjectBody {
  body: ReadableStream;
  httpEtag: string;
  size: number;
  range?: { offset: number; length: number };
  text(): Promise<string>;
}
interface R2Bucket {
  get(
    key: string,
    opts?: { range?: { offset: number; length?: number } | { suffix: number } },
  ): Promise<R2ObjectBody | null>;
}
export interface Env {
  MEDIA: R2Bucket;
  KEYS: R2Bucket;
  PLAYBACK_JWT_SECRET: string;
  ALLOWED_ORIGIN: string;
}

const TYPES: Record<string, string> = {
  m3u8: "application/vnd.apple.mpegurl",
  ts: "video/mp2t",
  m4s: "video/iso.segment",
  mp4: "video/mp4",
  vtt: "text/vtt; charset=utf-8",
  jpg: "image/jpeg",
};

const json = (status: number, code: string, cors: Record<string, string>) =>
  new Response(JSON.stringify({ error: { code } }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...cors },
  });

export function filterMaster(text: string, maxHeight: number): string {
  const lines = text.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const h = /RESOLUTION=\d+x(\d+)/.exec(line);
    if (line.startsWith("#EXT-X-STREAM-INF") && h && Number(h[1]) > maxHeight) {
      i += 1;
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    // ALLOWED_ORIGIN may list several origins, comma separated; the request's own origin is echoed only if listed.
    const allowed = env.ALLOWED_ORIGIN.split(",").map((o) => o.trim());
    const origin = req.headers.get("Origin") ?? "";
    const cors = {
      "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : (allowed[0] ?? ""),
      "Access-Control-Allow-Headers": "Range",
      "Access-Control-Expose-Headers": "Content-Range, Accept-Ranges, Content-Length",
      Vary: "Origin",
    };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "GET" && req.method !== "HEAD") return json(405, "METHOD", cors);

    const parts = new URL(req.url).pathname.split("/").filter(Boolean);
    if (parts[0] !== "v" || parts.length < 3) return json(404, "NOT_FOUND", cors);
    const [, token, ...rest] = parts as [string, string, ...string[]];
    const res = await verifyPlaybackToken(token, env.PLAYBACK_JWT_SECRET, new Date());
    if (!res.ok) return json(res.error === "EXPIRED" ? 410 : 403, res.error, cors);
    const { aid, maxh } = res.claims;
    if (!/^[0-9a-f-]{36}$/i.test(aid) || rest.some((p) => p === ".." || p.includes("\\"))) {
      return json(404, "NOT_FOUND", cors);
    }

    if (rest.join("/") === "key") {
      const k = await env.KEYS.get(`keys/${aid}.bin`);
      if (!k) return json(404, "NOT_FOUND", cors);
      return new Response(k.body, {
        headers: {
          "Content-Type": "application/octet-stream",
          "Cache-Control": "private, no-store",
          ...cors,
        },
      });
    }

    const path = rest.join("/");
    const ext = path.split(".").pop() ?? "";
    if (!TYPES[ext]) return json(404, "NOT_FOUND", cors);

    if (path === "master.m3u8") {
      const m = await env.MEDIA.get(`assets/${aid}/master.m3u8`);
      if (!m) return json(404, "NOT_FOUND", cors);
      return new Response(filterMaster(await m.text(), maxh), {
        headers: { "Content-Type": TYPES.m3u8!, "Cache-Control": "private, no-store", ...cors },
      });
    }

    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("Range") ?? "");
    const suffix = range && !range[1] && range[2] ? Number(range[2]) : null;
    const validRange = range && (range[1] || suffix) ? range : null;
    const obj = await env.MEDIA.get(
      `assets/${aid}/${path}`,
      validRange
        ? suffix
          ? { range: { suffix } }
          : {
              range: {
                offset: Number(validRange[1]),
                ...(validRange[2]
                  ? { length: Number(validRange[2]) - Number(validRange[1]) + 1 }
                  : {}),
              },
            }
        : undefined,
    );
    if (!obj) return json(404, "NOT_FOUND", cors);
    const headers: Record<string, string> = {
      "Content-Type": TYPES[ext]!,
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, max-age=3600",
      ETag: obj.httpEtag,
      ...cors,
    };
    if (validRange && obj.range) {
      headers["Content-Range"] =
        `bytes ${obj.range.offset}-${obj.range.offset + obj.range.length - 1}/${obj.size}`;
      return new Response(obj.body, { status: 206, headers });
    }
    headers["Content-Length"] = String(obj.size);
    return new Response(obj.body, { headers });
  },
};
