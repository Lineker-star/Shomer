/**
 * Transcode runner (runs on a computer with FFmpeg; no Docker).
 *   pnpm --filter @shomer/transcoder run start        # keeps polling
 *   pnpm --filter @shomer/transcoder run once         # handles the queue once and exits
 * It claims queued jobs (claim_next_video_job), downloads the master from the private R2 masters bucket,
 * runs apps/media-worker/src/transcode.ts, uploads the HLS output to the R2 media bucket under assets/<assetId>/
 * and marks the asset ready. Secrets come from apps/web/.env.local (or the process environment) and are never logged.
 */
import { spawnSync } from "node:child_process";
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createClient } from "@supabase/supabase-js";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");

function loadEnv() {
  const p = join(root, "apps/web/.env.local");
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && process.env[m[1]!] === undefined)
      process.env[m[1]!] = m[2]!.trim().replace(/^["']|["']$/g, "");
  }
}
loadEnv();

const need = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`missing ${k} (set it in apps/web/.env.local)`);
  return v;
};
const db = createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${need("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: need("R2_ACCESS_KEY_ID"),
    secretAccessKey: need("R2_SECRET_ACCESS_KEY"),
  },
});
const MASTERS = need("R2_BUCKET_MASTERS");
const MEDIA = need("R2_BUCKET_MEDIA");
const WORKER = process.env.TRANSCODER_WORKER_ID || `pc-${process.pid}`;
const AUDIO = new Set(["mp3", "wav", "m4a", "flac"]);
const TYPES: Record<string, string> = {
  m3u8: "application/vnd.apple.mpegurl",
  ts: "video/mp2t",
  m4s: "video/iso.segment",
  mp4: "video/mp4",
  vtt: "text/vtt",
  jpg: "image/jpeg",
  aac: "audio/aac",
};

function findFfmpeg() {
  if (process.env.FFMPEG_PATH) return;
  if (spawnSync("ffmpeg", ["-version"]).status === 0) return;
  const base = join(process.env.LOCALAPPDATA ?? "", "Microsoft/WinGet/Packages");
  if (!existsSync(base)) return;
  for (const d of readdirSync(base)) {
    if (!d.startsWith("Gyan.FFmpeg")) continue;
    for (const v of readdirSync(join(base, d))) {
      const exe = join(base, d, v, "bin", "ffmpeg.exe");
      if (existsSync(exe)) return void (process.env.FFMPEG_PATH = exe);
    }
  }
}
findFfmpeg();

function* walk(dir: string): Generator<string> {
  for (const n of readdirSync(dir)) {
    const f = join(dir, n);
    if (statSync(f).isDirectory()) yield* walk(f);
    else yield f;
  }
}

/**
 * Poster frame: when a film has no artwork yet, one frame (10% in) becomes a draft poster (2:3 centre crop) and backdrop (16:9),
 * stored like uploaded artwork. Never overwrites artwork an editor added; failures here never fail the conversion.
 */
async function posterFrames(titleId: string, src: string, work: string, durationS: number | null) {
  const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
  const at = String(Math.max(1, Math.floor((durationS ?? 20) * 0.1)));
  const widths = [160, 320, 640, 1280];
  const kinds = [
    { kind: "poster" as const, crop: "crop='min(iw,ih*2/3)':ih" },
    { kind: "backdrop" as const, crop: "crop='min(iw,ih*16/9)':'min(ih,iw*9/16)'" },
  ];
  for (const { kind, crop } of kinds) {
    const { data: have } = await db
      .from("artwork")
      .select("id")
      .eq("title_id", titleId)
      .eq("kind", kind)
      .limit(1);
    if (have?.length) continue;
    const variants: Record<string, string> = {};
    for (const w of widths) {
      const out = join(work, `${kind}-${w}.webp`);
      const r = spawnSync(ffmpeg, [
        "-y",
        "-loglevel",
        "error",
        "-ss",
        at,
        "-i",
        src,
        "-frames:v",
        "1",
        "-vf",
        `${crop},scale=${w}:-2`,
        "-q:v",
        "4",
        out,
      ]);
      if (r.status !== 0 || !existsSync(out)) throw new Error("frame extraction failed");
      const key = `titles/${titleId}/auto-${kind}/${w}.webp`;
      const up = await db.storage.from("artwork").upload(key, readFileSync(out), {
        contentType: "image/webp",
        upsert: true,
        cacheControl: "31536000",
      });
      if (up.error) throw new Error("artwork upload failed");
      variants[String(w)] = key;
    }
    await db
      .from("artwork")
      .insert({ title_id: titleId, kind, r2_key: variants["1280"] ?? null, variants });
  }
}

async function handle(job: { id: string; asset_id: string }) {
  const { data: asset } = await db
    .from("video_assets")
    .select("id,r2_prefix,kind,title_id")
    .eq("id", job.asset_id)
    .single();
  if (!asset?.r2_prefix) throw new Error("asset has no master");
  const ext = asset.r2_prefix.split(".").pop()!.toLowerCase();
  const work = join(tmpdir(), `shomer-${job.id}`);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  try {
    const src = join(work, `master.${ext}`);
    const got = await r2.send(new GetObjectCommand({ Bucket: MASTERS, Key: asset.r2_prefix }));
    await pipeline(got.Body as NodeJS.ReadableStream, createWriteStream(src));
    const out = join(work, "out");
    const args = [
      "--experimental-strip-types",
      "--no-warnings",
      join(root, "apps/media-worker/src/transcode.ts"),
      src,
      out,
      ...(AUDIO.has(ext) ? ["--audio-only"] : []),
    ];
    const r = spawnSync(process.execPath, args, {
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      env: process.env,
    });
    if (r.status !== 0) throw new Error(`transcode failed: ${(r.stderr || r.stdout).slice(-400)}`);
    const m = r.stdout.match(/source (\d+)x(\d+), ([\d.]+) s -> (.+)/);
    let n = 0;
    for (const f of walk(out)) {
      const rel = relative(out, f).split(sep).join("/");
      if (rel.endsWith(".SECRET") || rel === "key.info") continue;
      await r2.send(
        new PutObjectCommand({
          Bucket: MEDIA,
          Key: `assets/${asset.id}/${rel}`,
          Body: readFileSync(f),
          ContentType: TYPES[rel.split(".").pop()!] ?? "application/octet-stream",
        }),
      );
      n++;
    }
    if (asset.title_id && asset.kind === "main" && !AUDIO.has(ext)) {
      await posterFrames(asset.title_id, src, work, m ? Number(m[3]) : null).catch((e) =>
        console.error("poster frame skipped:", e instanceof Error ? e.message : String(e)),
      );
    }
    await db
      .from("video_assets")
      .update({
        status: "ready",
        provider: "r2hls",
        error: null,
        duration_s: m ? Math.max(1, Math.round(Number(m[3]))) : null,
        renditions: m ? m[4]!.split(",").map((x) => x.trim()) : [],
      })
      .eq("id", asset.id);
    await db.from("video_jobs").update({ status: "done", error: null }).eq("id", job.id);
    console.log(`[${new Date().toISOString()}] ready ${asset.id} (${n} files)`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

async function tick(): Promise<boolean> {
  const { data, error } = await db.rpc("claim_next_video_job", { p_worker_id: WORKER });
  if (error) throw new Error(`claim failed: ${error.message}`);
  const job = data as { id: string; asset_id: string; attempts: number } | null;
  if (!job?.id) return false;
  console.log(`[${new Date().toISOString()}] processing asset ${job.asset_id}`);
  try {
    await handle(job);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("job failed:", msg);
    const final = job.attempts >= 3;
    await db
      .from("video_jobs")
      .update({ status: final ? "failed" : "queued", error: msg.slice(0, 500) })
      .eq("id", job.id);
    await db
      .from("video_assets")
      .update({ status: final ? "failed" : "queued", error: msg.slice(0, 500) })
      .eq("id", job.asset_id);
  }
  return true;
}

const once = process.argv.includes("--once");
console.log(
  `transcode runner ${WORKER} started${once ? " (once)" : ""}; ffmpeg: ${process.env.FFMPEG_PATH ?? "PATH"}`,
);
for (;;) {
  const worked = await tick().catch((e) => (console.error(String(e)), false));
  if (once && !worked) break;
  if (!worked) await new Promise((r) => setTimeout(r, 10_000));
}
