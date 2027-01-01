/** Viewer choices for how captions look. Every value has a matching rule in the web app's globals.css. */
export const CAPTION_SIZES = ["small", "normal", "large", "xlarge"] as const;
export const CAPTION_COLORS = ["white", "yellow", "cyan", "green"] as const;
export const CAPTION_BACKGROUNDS = ["translucent", "solid", "none"] as const;

export interface CaptionStyle {
  size: (typeof CAPTION_SIZES)[number];
  color: (typeof CAPTION_COLORS)[number];
  background: (typeof CAPTION_BACKGROUNDS)[number];
}

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
  size: "normal",
  color: "white",
  background: "translucent",
};

const pick = <T extends string>(all: readonly T[], v: unknown, fallback: T): T =>
  all.find((x) => x === v) ?? fallback;

/** Reads a saved choice. Anything missing, damaged or no longer offered falls back to the default. */
export function parseCaptionStyle(saved: string | null): CaptionStyle {
  let v: Partial<Record<keyof CaptionStyle, unknown>> | null = null;
  try {
    v = JSON.parse(saved ?? "null");
  } catch {
    // Damaged storage: use the defaults.
  }
  return {
    size: pick(CAPTION_SIZES, v?.size, DEFAULT_CAPTION_STYLE.size),
    color: pick(CAPTION_COLORS, v?.color, DEFAULT_CAPTION_STYLE.color),
    background: pick(CAPTION_BACKGROUNDS, v?.background, DEFAULT_CAPTION_STYLE.background),
  };
}
