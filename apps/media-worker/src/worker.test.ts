import { describe, expect, it } from "vitest";
import { signPlaybackToken } from "@shomer/core";
import worker, { filterMaster, type Env } from "./index.ts";

const SECRET = "worker-test-secret-0123456789";
const AID = "11111111-1111-1111-1111-111111111111";
const master = `#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=426x240
v0/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=2,RESOLUTION=1280x720
v3/index.m3u8
`;
const bucket = (files: Record<string, string>) => ({
  async get(key: string) {
    const v = files[key];
    return v === undefined
      ? null
      : { body: new Response(v).body!, httpEtag: '"e"', size: v.length, text: async () => v };
  },
});
const env: Env = {
  MEDIA: bucket({
    [`assets/${AID}/master.m3u8`]: master,
    [`assets/${AID}/v0/seg000.ts`]: "x",
    [`assets/${AID}/offline.mp4`]: "mp4data",
  }),
  KEYS: bucket({ [`keys/${AID}.bin`]: "k" }),
  PLAYBACK_JWT_SECRET: SECRET,
  ALLOWED_ORIGIN: "https://app.example",
};
const tok = (over = {}) =>
  signPlaybackToken(
    { sid: "s", aid: AID, exp: Math.floor(Date.now() / 1000) + 600, maxh: 360, ...over },
    SECRET,
  );
const get = (path: string) => worker.fetch(new Request(`https://m.example${path}`), env);

describe("media worker", () => {
  it("filters the master playlist to the quality cap", () => {
    const out = filterMaster(master, 360);
    expect(out).toContain("v0/index.m3u8");
    expect(out).not.toContain("v3/index.m3u8");
  });
  it("serves with a valid token and rejects forged / expired ones", async () => {
    expect((await get(`/v/${await tok()}/master.m3u8`)).status).toBe(200);
    expect((await get(`/v/${await tok()}/v0/seg000.ts`)).status).toBe(200);
    expect((await get(`/v/nope.nope/master.m3u8`)).status).toBe(403);
    expect((await get(`/v/${await tok({ exp: 1 })}/master.m3u8`)).status).toBe(410);
    const other = await signPlaybackToken(
      { sid: "s", aid: AID, exp: 9999999999, maxh: 360 },
      "another-secret-0123456789",
    );
    expect((await get(`/v/${other}/master.m3u8`)).status).toBe(403);
  });
  it("serves the key only with a token and never lists unknown file types", async () => {
    expect((await get(`/v/${await tok()}/key`)).status).toBe(200);
    expect((await get(`/key`)).status).toBe(404);
    expect((await get(`/v/${await tok()}/secret.exe`)).status).toBe(404);
  });
  it("serves the offline rendition behind a short-lived download token", async () => {
    const r = await get(`/v/${await tok()}/offline.mp4`);
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("video/mp4");
    expect((await get(`/v/${await tok({ exp: 1 })}/offline.mp4`)).status).toBe(410);
    expect((await get(`/v/bad.token/offline.mp4`)).status).toBe(403);
  });
});
