import { describe, expect, it } from "vitest";
import {
  hlsArgs,
  parseDimensions,
  parseDuration,
  planLadder,
  spriteVtt,
  audioOnlyArgs,
} from "./ladder.ts";

describe("planLadder", () => {
  it("never upscales", () => {
    expect(planLadder(1280, 720).map((r) => r.name)).toEqual(["240p", "360p", "480p", "720p"]);
    expect(planLadder(640, 360).map((r) => r.name)).toEqual(["240p", "360p"]);
  });
  it("keeps at least one rung and even widths", () => {
    const l = planLadder(300, 200);
    expect(l).toHaveLength(1);
    expect(l[0]!.width % 2).toBe(0);
    expect(planLadder(1920, 1080).every((r) => r.width % 2 === 0)).toBe(true);
  });
});

describe("hlsArgs", () => {
  const ladder = planLadder(854, 480);
  it("maps one video+audio pair per rung and writes a master playlist", () => {
    const a = hlsArgs("in.mp4", "out", ladder, { encrypt: false, segmentSeconds: 4 });
    expect(a).toContain("master.m3u8");
    expect(a.filter((x) => x === "-map")).toHaveLength(ladder.length * 2);
    expect(a).not.toContain("-hls_key_info_file");
  });
  it("adds AES-128 key info only when encrypting", () => {
    const a = hlsArgs("in.mp4", "out", ladder, {
      encrypt: true,
      segmentSeconds: 4,
      keyInfoPath: "k.info",
    });
    expect(a[a.indexOf("-hls_key_info_file") + 1]).toBe("k.info");
  });
});

describe("parsers", () => {
  it("reads size and duration from ffmpeg output", () => {
    const info =
      "  Duration: 00:01:02.50, start: 0.000000\n  Stream #0:0: Video: h264 (High), yuv420p, 1920x1080 [SAR 1:1], 24 fps";
    expect(parseDimensions(info)).toEqual({ width: 1920, height: 1080 });
    expect(parseDuration(info)).toBeCloseTo(62.5);
    expect(parseDimensions("nothing")).toBeNull();
  });
  it("builds a sprite VTT with tile coordinates", () => {
    const v = spriteVtt(12, 5, 2, 160, 90, "sprite.jpg");
    expect(v).toContain("00:00:00.000 --> 00:00:05.000");
    expect(v).toContain("sprite.jpg#xywh=160,0,160,90");
    expect(v).toContain("sprite.jpg#xywh=0,90,160,90");
  });
});

describe("audioOnlyArgs", () => {
  it("drops video and writes one 64 kbps AAC rendition with a master playlist", () => {
    const a = audioOnlyArgs("in.mp4", "out");
    expect(a).toContain("-vn");
    expect(a).toContain("64k");
    expect(a).toContain("master.m3u8");
    expect(a.at(-1)).toBe("out/a%v/index.m3u8");
  });
});
