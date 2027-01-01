import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { signPlaybackToken } from "@shomer/core";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
// Same derivation as lib/playback.ts outside production.
const secret = () =>
  process.env.PLAYBACK_JWT_SECRET ||
  createHash("sha256")
    .update(`shomer-dev-playback:${process.env.SUPABASE_SERVICE_ROLE_KEY}`)
    .digest("hex");
const ORIGIN = `http://localhost:${process.env.E2E_PORT ?? 3100}`;
const json = { "Content-Type": "application/json", Origin: ORIGIN };

test.describe("playback", () => {
  test.describe.configure({ mode: "serial" });
  let acc: TestAccount;
  let titleId = "";
  let assetId = "";
  const slug = `e2e-play-${Math.random().toString(36).slice(2, 8)}`;

  test.beforeAll(async () => {
    acc = await createAccount();
    const db = svc();
    const { data: t, error } = await db
      .from("titles")
      .insert({
        slug,
        type: "film",
        original_title: "E2E Playback Film",
        original_locale: "en",
        is_free: true,
        age_rating: "all",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    titleId = t.id;
    await db.from("rights_records").insert({
      title_id: titleId,
      holder: "E2E",
      status: "approved",
      allow_stream: true,
      evidence_path: "e2e/none.pdf",
    });
    const { data: a } = await db
      .from("video_assets")
      .insert({
        title_id: titleId,
        kind: "main",
        status: "ready",
        provider: "mock",
        duration_s: 12,
      })
      .select("id")
      .single();
    assetId = a!.id;
    await db.from("subtitle_tracks").insert([
      { title_id: titleId, locale: "en", status: "approved", source: "human", r2_key: "mock:en" },
      {
        title_id: titleId,
        locale: "fr",
        status: "draft_machine",
        source: "machine",
        r2_key: "mock:fr",
      },
    ]);
    const pub = await db.from("titles").update({ status: "published" }).eq("id", titleId);
    if (pub.error) throw new Error(pub.error.message);
  });

  test.afterAll(async () => {
    if (titleId) await svc().from("titles").delete().eq("id", titleId);
    if (acc) await deleteAccount(acc);
  });

  test("anonymous viewers cannot start playback", async ({ request }) => {
    const r = await request.post("/api/playback/session", { headers: json, data: { slug } });
    expect(r.status()).toBe(401);
  });

  test("signed-in viewer: player starts, captions only when approved, TEST MODE shown", async ({
    page,
  }) => {
    await signIn(page, acc);
    await page.getByLabel("Name").fill("Viewer");
    await page.getByRole("button", { name: "Create profile" }).click();
    await expect(page).toHaveURL(/profiles\/manage\?saved=1/);

    await page.goto(`/en/title/${slug}`);
    await page.getByRole("link", { name: "Play", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/en/watch/${slug}`));
    await expect(page.getByText("TEST MODE — sample clip")).toBeVisible();
    // Manifest loaded: quality menu lists the ladder, capped to the free plan's 480p.
    const quality = page.getByLabel("Quality");
    await expect(quality.locator("option")).toHaveCount(4, { timeout: 30_000 }); // Auto + 240/360/480
    // Only the approved caption is offered.
    const captions = page.getByLabel("Captions", { exact: true });
    await expect(captions.locator("option")).toHaveText(["Captions off", "English"]);

    // The caption look is chosen here, shown on the video and remembered on this device.
    await captions.selectOption("en");
    const styleButton = page.getByRole("button", { name: "Caption style" });
    await styleButton.click();
    const panel = page.getByRole("group", { name: "Caption style" });
    await panel.getByLabel("Text size").selectOption("xlarge");
    await panel.getByLabel("Text colour").selectOption("yellow");
    await panel.getByLabel("Background").selectOption("none");
    const video = page.locator("video");
    await expect(video).toHaveAttribute("data-cap-size", "xlarge");
    await expect(video).toHaveAttribute("data-cap-color", "yellow");
    await expect(video).toHaveAttribute("data-cap-background", "none");
    await expect(panel.locator(".cap-preview")).toHaveCSS("color", "rgb(255, 225, 77)");
    await page.reload();
    await expect(video).toHaveAttribute("data-cap-size", "xlarge");
    await styleButton.click();
    await expect(panel.getByLabel("Text colour")).toHaveValue("yellow");
    await panel.getByRole("button", { name: "Reset" }).click();
    await expect(video).toHaveAttribute("data-cap-size", "normal");
    await expect(quality.locator("option")).toHaveCount(4, { timeout: 30_000 });

    const canH264 = await page.evaluate(
      () => document.createElement("video").canPlayType('video/mp4; codecs="avc1.42E01E"') !== "",
    );
    if (canH264) {
      await page.getByRole("button", { name: "Play", exact: true }).click();
      await expect
        .poll(() => page.evaluate(() => document.querySelector("video")!.currentTime), {
          timeout: 30_000,
        })
        .toBeGreaterThan(1);
    }
  });

  test("stream limit, resume across devices, Data Saver and token checks", async ({
    page,
    request,
  }) => {
    // The previous test left a player open: free its stream slot (a closed tab can take up to ~75 s to expire).
    await svc()
      .from("playback_sessions")
      .update({ ended_at: new Date().toISOString() })
      .eq("account_id", acc.id)
      .is("ended_at", null);
    await signIn(page, acc);
    await page.goto("/en/profiles");
    await page.getByRole("button", { name: /Viewer/ }).click();
    await expect(page).not.toHaveURL(/profiles$/);
    const api = page.request;
    const start = () => api.post("/api/playback/session", { headers: json, data: { slug } });

    const first = await start();
    expect(first.status()).toBe(200);
    const s1 = await first.json();
    expect(s1.testMode).toBe(true);
    expect(s1.maxQuality).toBe("480p");
    expect(s1.subtitles.map((x: { locale: string }) => x.locale)).toEqual(["en"]);

    // Free plan = 1 simultaneous stream.
    const second = await start();
    expect(second.status()).toBe(429);
    expect((await second.json()).error.code).toBe("STREAM_LIMIT_REACHED");

    // Progress saved; ending frees the slot; the next session resumes where we stopped.
    const hb = await api.post("/api/playback/heartbeat", {
      headers: json,
      data: { sessionId: s1.sessionId, positionS: 42, durationS: 100, end: true, watchedS: 42 },
    });
    expect(hb.status()).toBe(200);
    const again = await start();
    expect(again.status()).toBe(200);
    const s2 = await again.json();
    expect(s2.resumeAt).toBe(42);

    // Continue Watching shows the unfinished title and can remove it.
    await page.goto("/en");
    await expect(page.getByRole("heading", { name: "Continue watching" })).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "42% watched" })).toBeVisible();

    // The ended session's token no longer works; the new one does.
    const old = await request.get(s1.manifestUrl);
    expect(old.status()).toBe(410);
    const good = await api.get(s2.manifestUrl);
    expect(good.status()).toBe(200);
    expect(await good.text()).toContain("v2/index.m3u8");

    // Another account cannot touch this session (404, not 403, to avoid confirming it exists).
    const other = await createAccount();
    try {
      const ctx = await page.context().browser()!.newContext();
      const p2 = await ctx.newPage();
      await signIn(p2, other);
      await p2.getByLabel("Name").fill("Other");
      await p2.getByRole("button", { name: "Create profile" }).click();
      await expect(p2).toHaveURL(/profiles\/manage\?saved=1/);
      const steal = await p2.request.post("/api/playback/heartbeat", {
        headers: json,
        data: { sessionId: s2.sessionId, positionS: 1 },
      });
      expect(steal.status()).toBe(404);
      await ctx.close();
    } finally {
      await deleteAccount(other);
    }

    // Data Saver caps at 360p: the master playlist hides 480p and the 480p rendition is refused.
    await api.post("/api/playback/heartbeat", {
      headers: json,
      data: { sessionId: s2.sessionId, positionS: 1, end: true },
    });
    const { data: vp } = await svc()
      .from("viewer_profiles")
      .select("id")
      .eq("account_id", acc.id)
      .limit(1);
    await svc().from("viewer_profiles").update({ data_saver: true }).eq("id", vp![0]!.id);
    const s3 = await (await start()).json();
    expect(s3.maxQuality).toBe("360p");
    const master = await (await api.get(s3.manifestUrl)).text();
    expect(master).toContain("v1/index.m3u8");
    expect(master).not.toContain("v2/index.m3u8");
    const capped = await api.get(s3.manifestUrl.replace("master.m3u8", "v2/index.m3u8"));
    expect(capped.status()).toBe(403);
    await api.post("/api/playback/heartbeat", {
      headers: json,
      data: { sessionId: s3.sessionId, positionS: 1, end: true },
    });
  });

  test("forged, tampered and expired tokens are rejected", async ({ request }) => {
    const exp = Math.floor(Date.now() / 1000);
    const forged = await request.get("/api/playback/media/not-a-token/master.m3u8");
    expect(forged.status()).toBe(403);
    const wrong = await signPlaybackToken(
      { sid: "x", aid: assetId, exp: exp + 600, maxh: 480 },
      "some-other-secret-0123456789",
    );
    expect((await request.get(`/api/playback/media/${wrong}/master.m3u8`)).status()).toBe(403);
    const expired = await signPlaybackToken(
      { sid: "x", aid: assetId, exp: exp - 5, maxh: 480 },
      secret(),
    );
    expect((await request.get(`/api/playback/media/${expired}/master.m3u8`)).status()).toBe(410);
    // Valid signature but the session does not exist.
    const ghost = await signPlaybackToken(
      { sid: "00000000-0000-0000-0000-000000000000", aid: assetId, exp: exp + 600, maxh: 480 },
      secret(),
    );
    expect((await request.get(`/api/playback/media/${ghost}/master.m3u8`)).status()).toBe(410);
    // Path traversal is refused even with a valid-looking path.
    expect(
      (await request.get(`/api/playback/media/${ghost}/..%2F..%2Fpackage.json`)).status(),
    ).not.toBe(200);
  });
});
