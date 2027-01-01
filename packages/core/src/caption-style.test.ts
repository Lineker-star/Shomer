import { describe, expect, it } from "vitest";
import { DEFAULT_CAPTION_STYLE, parseCaptionStyle } from "./caption-style";

describe("parseCaptionStyle", () => {
  it("keeps a valid choice", () => {
    const v = { size: "xlarge", color: "yellow", background: "none" };
    expect(parseCaptionStyle(JSON.stringify(v))).toEqual(v);
  });
  it("uses the defaults when nothing usable is saved", () => {
    for (const s of [null, "", "{oops", "null", "3", "[]"])
      expect(parseCaptionStyle(s)).toEqual(DEFAULT_CAPTION_STYLE);
  });
  it("replaces only the values it does not know", () => {
    expect(parseCaptionStyle('{"size":"huge","color":"cyan","background":1}')).toEqual({
      ...DEFAULT_CAPTION_STYLE,
      color: "cyan",
    });
  });
});
