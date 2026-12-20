/** Pure planning for the transcoder: which renditions to make and which ffmpeg arguments to use. */
export interface Rendition {
  name: string;
  height: number;
  width: number;
  videoKbps: number;
  audioKbps: number;
}

const LADDER: Omit<Rendition, "width">[] = [
  { name: "240p", height: 240, videoKbps: 300, audioKbps: 48 },
  { name: "360p", height: 360, videoKbps: 600, audioKbps: 64 },
  { name: "480p", height: 480, videoKbps: 1000, audioKbps: 96 },
  { name: "720p", height: 720, videoKbps: 2200, audioKbps: 128 },
  { name: "1080p", height: 1080, videoKbps: 4500, audioKbps: 128 },
];

/** Even-numbered width for the source aspect ratio. */
const widthFor = (srcW: number, srcH: number, h: number) => Math.round((srcW / srcH) * h * 0.5) * 2;

/** Never upscale: keep every rung at or below the source height (and always at least the smallest). */
export function planLadder(srcWidth: number, srcHeight: number): Rendition[] {
  const rungs = LADDER.filter((r) => r.height <= srcHeight);
  const chosen = rungs.length > 0 ? rungs : [LADDER[0]!];
  return chosen.map((r) => ({ ...r, width: widthFor(srcWidth, srcHeight, r.height) }));
}

export interface PlanOptions {
  encrypt: boolean;
  segmentSeconds: number;
  /** path of the key-info file when encrypting */
  keyInfoPath?: string;
}

/** ffmpeg arguments producing a VOD HLS ladder (one video+audio rendition per rung) and a master playlist. */
export function hlsArgs(
  input: string,
  outDir: string,
  ladder: Rendition[],
  opts: PlanOptions,
): string[] {
  const n = ladder.length;
  const split = `[0:v]split=${n}${ladder.map((_, i) => `[s${i}]`).join("")}`;
  const scales = ladder.map((r, i) => `[s${i}]scale=${r.width}:${r.height}[v${i}]`);
  const args = ["-y", "-i", input, "-filter_complex", [split, ...scales].join(";")];
  ladder.forEach((_, i) => args.push("-map", `[v${i}]`, "-map", "0:a:0?"));
  args.push("-c:v", "libx264", "-preset", "veryfast", "-profile:v", "main");
  const gop = opts.segmentSeconds * 24;
  args.push("-g", String(gop), "-keyint_min", String(gop), "-sc_threshold", "0");
  ladder.forEach((r, i) => {
    args.push(
      `-b:v:${i}`,
      `${r.videoKbps}k`,
      `-maxrate:v:${i}`,
      `${Math.round(r.videoKbps * 1.2)}k`,
    );
    args.push(`-bufsize:v:${i}`, `${r.videoKbps * 2}k`, `-b:a:${i}`, `${r.audioKbps}k`);
  });
  args.push("-c:a", "aac", "-ac", "2");
  args.push("-f", "hls", "-hls_time", String(opts.segmentSeconds), "-hls_playlist_type", "vod");
  args.push("-hls_segment_filename", `${outDir}/v%v/seg%03d.ts`, "-master_pl_name", "master.m3u8");
  if (opts.encrypt && opts.keyInfoPath) args.push("-hls_key_info_file", opts.keyInfoPath);
  args.push("-var_stream_map", ladder.map((_, i) => `v:${i},a:${i}`).join(" "));
  args.push(`${outDir}/v%v/index.m3u8`);
  return args;
}

/** Parses "1920x1080" style dimensions out of ffmpeg's stream description. */
export function parseDimensions(ffmpegInfo: string): { width: number; height: number } | null {
  const m = /Video:[^\n]*?,\s*(\d{2,5})x(\d{2,5})/.exec(ffmpegInfo);
  return m ? { width: Number(m[1]), height: Number(m[2]) } : null;
}

export function parseDuration(ffmpegInfo: string): number | null {
  const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(ffmpegInfo);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
}

/** WebVTT for a thumbnail sprite sheet (one thumb every `every` seconds, `cols` per row). */
export function spriteVtt(
  durationS: number,
  every: number,
  cols: number,
  w: number,
  h: number,
  file: string,
): string {
  const stamp = (s: number) => {
    const hh = String(Math.floor(s / 3600)).padStart(2, "0");
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    const ss = (s % 60).toFixed(3).padStart(6, "0");
    return `${hh}:${mm}:${ss}`;
  };
  const lines = ["WEBVTT", ""];
  for (let i = 0, t = 0; t < durationS; i++, t += every) {
    const x = (i % cols) * w;
    const y = Math.floor(i / cols) * h;
    lines.push(
      `${stamp(t)} --> ${stamp(Math.min(durationS, t + every))}`,
      `${file}#xywh=${x},${y},${w},${h}`,
      "",
    );
  }
  return lines.join("\n");
}

/** ffmpeg arguments for an audio-only HLS asset (music audio-only mode, saves mobile data): one 64 kbps AAC rendition. */
export function audioOnlyArgs(input: string, outDir: string, segmentSeconds = 4): string[] {
  return [
    "-y",
    "-i",
    input,
    "-vn",
    "-map",
    "0:a:0",
    "-c:a",
    "aac",
    "-b:a",
    "64k",
    "-ac",
    "2",
    "-f",
    "hls",
    "-hls_time",
    String(segmentSeconds),
    "-hls_playlist_type",
    "vod",
    "-hls_segment_filename",
    `${outDir}/a%v/seg%03d.ts`,
    "-master_pl_name",
    "master.m3u8",
    "-var_stream_map",
    "a:0",
    `${outDir}/a%v/index.m3u8`,
  ];
}
