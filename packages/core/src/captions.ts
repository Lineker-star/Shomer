/** Turns an uploaded WebVTT or SubRip (.srt) file into clean WebVTT. Returns null when it holds no usable cue. */
export function toVtt(input: string): string | null {
  const text = input
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trim();
  const cues: string[] = [];
  for (const block of text.split(/\n[ \t]*\n+/)) {
    const lines = block.split("\n");
    const at = lines.findIndex((l) => l.includes("-->"));
    if (at < 0) continue;
    const m = /^\s*([\d:.,]+)\s*-->\s*([\d:.,]+)(.*)$/.exec(lines[at]!);
    const start = m ? stamp(m[1]!) : null;
    const end = m ? stamp(m[2]!) : null;
    // Only the basic text tags survive; anything else (HTML, font colours) is removed.
    const body = lines
      .slice(at + 1)
      .map((l) => l.replace(/<(?!\/?[biu]>)[^>]*>/gi, "").trimEnd())
      .filter((l) => l.trim() !== "");
    if (!start || !end || end.s <= start.s || body.length === 0) continue;
    const settings = (m![3] ?? "").trim().replace(/[^\w:%.,\- ]/g, "");
    cues.push(`${start.t} --> ${end.t}${settings ? ` ${settings}` : ""}\n${body.join("\n")}`);
  }
  return cues.length ? `WEBVTT\n\n${cues.join("\n\n")}\n` : null;
}

function stamp(raw: string): { t: string; s: number } | null {
  const m = /^(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})$/.exec(raw);
  if (!m) return null;
  const [h, min, sec] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])];
  const ms = m[4]!.padEnd(3, "0");
  if (min > 59 || sec > 59) return null;
  const p = (n: number) => String(n).padStart(2, "0");
  return {
    t: `${p(h)}:${p(min)}:${p(sec)}.${ms}`,
    s: h * 3600 + min * 60 + sec + Number(ms) / 1000,
  };
}
