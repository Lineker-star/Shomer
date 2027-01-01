"use client";

import {
  CAPTION_BACKGROUNDS,
  CAPTION_COLORS,
  CAPTION_SIZES,
  type CaptionStyle,
  DEFAULT_CAPTION_STYLE,
} from "@shomer/core";

export type CaptionStyleLabels = Record<
  | "button"
  | "size"
  | "color"
  | "background"
  | "sample"
  | "reset"
  | "note"
  | CaptionStyle["size"]
  | CaptionStyle["color"]
  | CaptionStyle["background"],
  string
>;

const FIELDS = [
  ["size", CAPTION_SIZES],
  ["color", CAPTION_COLORS],
  ["background", CAPTION_BACKGROUNDS],
] as const;

/** Size, colour and background of the captions, with a live sample. */
export function CaptionSettings(props: {
  id: string;
  labels: CaptionStyleLabels;
  value: CaptionStyle;
  onChange: (next: CaptionStyle) => void;
}) {
  const { labels: L, value } = props;
  return (
    <div
      id={props.id}
      role="group"
      aria-label={L.button}
      className="grid gap-3 rounded-md border border-border p-3"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {FIELDS.map(([key, options]) => (
          <label key={key} className="grid gap-1 text-sm">
            <span className="text-text-2">{L[key]}</span>
            <select
              value={value[key]}
              onChange={(e) => props.onChange({ ...value, [key]: e.target.value } as CaptionStyle)}
              className="min-h-11 w-full rounded-md border border-border bg-surface-2 px-2"
            >
              {options.map((o) => (
                <option key={o} value={o}>
                  {L[o]}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <p className="grid min-h-20 place-items-center overflow-hidden rounded-md bg-gradient-to-r from-slate-700 to-slate-500 p-3 text-center">
        <span
          className="cap-preview px-1"
          data-cap-size={value.size}
          data-cap-color={value.color}
          data-cap-background={value.background}
        >
          {L.sample}
        </span>
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-60 text-xs text-text-2">{L.note}</p>
        <button
          type="button"
          onClick={() => props.onChange(DEFAULT_CAPTION_STYLE)}
          className="inline-flex min-h-11 items-center rounded-md bg-surface-2 px-3 text-sm text-text hover:bg-border"
        >
          {L.reset}
        </button>
      </div>
    </div>
  );
}
