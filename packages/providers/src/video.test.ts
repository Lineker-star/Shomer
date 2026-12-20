import { describe, expect, it } from "vitest";
import { createVideoProvider } from "./video";

const asset = { id: "a", provider: "mock", r2Prefix: null };

describe("video providers", () => {
  it("mock is labelled test mode and uses the app route", () => {
    const p = createVideoProvider({ provider: "mock" });
    expect(p.testMode).toBe(true);
    expect(p.urlsFor(asset, "tok").manifestUrl).toBe("/api/playback/media/tok/master.m3u8");
  });
  it("r2hls points at the worker and needs a URL", () => {
    const p = createVideoProvider({ provider: "r2hls", workerUrl: "https://media.example.com/" });
    expect(p.testMode).toBe(false);
    expect(p.urlsFor(asset, "tok").manifestUrl).toBe("https://media.example.com/v/tok/master.m3u8");
    expect(() => createVideoProvider({ provider: "r2hls" })).toThrow();
  });
});

describe("audio-only rendition", () => {
  it("mock serves the audio manifest for audio_only assets", () => {
    const p = createVideoProvider({ provider: "mock" });
    expect(p.urlsFor({ ...asset, kind: "audio_only" }, "tok").manifestUrl).toBe(
      "/api/playback/media/tok/audio/master.m3u8",
    );
  });
});
