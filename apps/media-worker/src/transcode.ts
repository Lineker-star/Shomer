/**
 * Transcoder CLI (system FFmpeg, no Docker):
 *   node --experimental-strip-types src/transcode.ts <input> <outDir> [--encrypt] [--no-offline] [--audio-only]
 * With --audio-only it writes ONLY an audio HLS asset (master.m3u8 + a0/) to be registered as a separate `audio_only` asset.
 * Output: master.m3u8 + vN/ renditions, thumbs/sprite.jpg + thumbs.vtt, offline.mp4 (480p), and (with --encrypt)
 * AES-128 segments. The key is written to <outDir>/key.bin.SECRET and must be stored encrypted by the caller,
 * then DELETED from disk; it is never uploaded with the segments. AES-128 is not DRM (see docs/SECURITY.md).
 * Set FFMPEG_PATH when ffmpeg is not on PATH.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import {
  audioOnlyArgs,
  hlsArgs,
  parseDimensions,
  parseDuration,
  planLadder,
  spriteVtt,
} from "./ladder.ts";

const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";

function run(args: string[]): string {
  const r = spawnSync(ffmpeg, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.error)
    throw new Error(
      `cannot run ffmpeg (${ffmpeg}): ${r.error.message}. Install it (winget install Gyan.FFmpeg) or set FFMPEG_PATH.`,
    );
  return `${r.stdout}\n${r.stderr}`;
}

const [input, outDir, ...flags] = process.argv.slice(2);
if (!input || !outDir) {
  console.error("usage: transcode <input> <outDir> [--encrypt] [--no-offline] [--audio-only]");
  process.exit(2);
}
const encrypt = flags.includes("--encrypt");

if (flags.includes("--audio-only")) {
  mkdirSync(`${outDir}/a0`, { recursive: true });
  run(audioOnlyArgs(input, outDir));
  console.log(`done: ${outDir}/master.m3u8 (audio only)`);
  process.exit(0);
}

const info = run(["-hide_banner", "-i", input]);
const dim = parseDimensions(info);
const duration = parseDuration(info);
if (!dim || !duration) {
  console.error("input has no readable video stream");
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
const ladder = planLadder(dim.width, dim.height);
console.log(
  `source ${dim.width}x${dim.height}, ${duration.toFixed(1)} s -> ${ladder.map((r) => r.name).join(", ")}`,
);

let keyInfoPath: string | undefined;
if (encrypt) {
  const key = randomBytes(16);
  writeFileSync(`${outDir}/key.bin.SECRET`, key);
  // The key URI is a placeholder; the media worker serves the real key per playback token.
  writeFileSync(`${outDir}/key.info`, `/key\n${outDir}/key.bin.SECRET\n`);
  keyInfoPath = `${outDir}/key.info`;
  console.log("AES-128 enabled: store key.bin.SECRET encrypted, then delete it from disk");
}

for (let i = 0; i < ladder.length; i++) mkdirSync(`${outDir}/v${i}`, { recursive: true });
run(
  hlsArgs(input, outDir, ladder, {
    encrypt,
    segmentSeconds: 4,
    ...(keyInfoPath ? { keyInfoPath } : {}),
  }),
);

// Seek-preview sprite sheet: one 160x90 thumb every 5 s, 10 per row.
mkdirSync(`${outDir}/thumbs`, { recursive: true });
const every = 5;
const rows = Math.ceil(Math.ceil(duration / every) / 10);
run([
  "-y",
  "-i",
  input,
  "-vf",
  `fps=1/${every},scale=160:90,tile=10x${rows}`,
  "-frames:v",
  "1",
  `${outDir}/thumbs/sprite.jpg`,
]);
writeFileSync(`${outDir}/thumbs/thumbs.vtt`, spriteVtt(duration, every, 10, 160, 90, "sprite.jpg"));

if (!flags.includes("--no-offline")) {
  run([
    "-y",
    "-i",
    input,
    "-vf",
    "scale=-2:480",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-b:v",
    "900k",
    "-c:a",
    "aac",
    "-b:a",
    "96k",
    "-movflags",
    "+faststart",
    `${outDir}/offline.mp4`,
  ]);
}
console.log(`done: ${outDir}/master.m3u8`);
console.log(
  "captions: run Whisper separately (e.g. `whisper <input> --output_format vtt`) and upload the draft for human approval.",
);
