import { describe, expect, it } from "vitest";
import { toVtt } from "./captions";

describe("toVtt", () => {
  it("converts SubRip (BOM, CRLF, commas, counters)", () => {
    const srt =
      "\uFEFF1\r\n00:00:01,500 --> 00:00:03,000\r\nHello\r\nworld\r\n\r\n2\r\n00:01:00,000 --> 00:01:02,250\r\nBye\r\n";
    expect(toVtt(srt)).toBe(
      "WEBVTT\n\n00:00:01.500 --> 00:00:03.000\nHello\nworld\n\n00:01:00.000 --> 00:01:02.250\nBye\n",
    );
  });
  it("keeps WebVTT cues and settings, accepts short timestamps, drops notes", () => {
    const vtt = "WEBVTT\n\nNOTE hi\n\nintro\n00:01.000 --> 00:02.000 align:start\n<i>Amen</i>\n";
    expect(toVtt(vtt)).toBe("WEBVTT\n\n00:00:01.000 --> 00:00:02.000 align:start\n<i>Amen</i>\n");
  });
  it("strips unsafe tags", () => {
    expect(
      toVtt('1\n00:00:01,000 --> 00:00:02,000\n<font color="red">Hi</font><script>x\n'),
    ).toContain("\nHix\n");
  });
  it("skips bad cues and refuses files without any", () => {
    expect(toVtt("just text")).toBeNull();
    expect(toVtt("")).toBeNull();
    expect(toVtt("1\n00:00:05,000 --> 00:00:02,000\nbackwards")).toBeNull();
    expect(toVtt("1\n00:99:05,000 --> 01:00:02,000\nbad")).toBeNull();
    expect(toVtt("1\n00:00:01,000 --> 00:00:02,000\n")).toBeNull();
  });
});
