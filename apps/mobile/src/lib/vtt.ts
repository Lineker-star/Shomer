export interface Cue {
  start: number;
  end: number;
  text: string;
}

function seconds(ts: string): number {
  const parts = ts.trim().replace(",", ".").split(":").map(Number);
  if (parts.some((n) => Number.isNaN(n))) return NaN;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

/** Minimal WebVTT parser: cue timings and plain text (tags stripped). Ignores NOTE/STYLE/REGION blocks. */
export function parseVtt(src: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of src.replace(/\r/g, "").split(/\n{2,}/)) {
    const lines = block.split("\n");
    const i = lines.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const [a, b] = (lines[i] ?? "").split("-->");
    const start = seconds(a ?? "");
    const end = seconds((b ?? "").trim().split(/\s+/)[0] ?? "");
    const text = lines
      .slice(i + 1)
      .join("\n")
      .replace(/<[^>]+>/g, "")
      .trim();
    if (!Number.isNaN(start) && !Number.isNaN(end) && text) cues.push({ start, end, text });
  }
  return cues;
}

export function cueAt(cues: Cue[], t: number): Cue | null {
  return cues.find((c) => t >= c.start && t < c.end) ?? null;
}
