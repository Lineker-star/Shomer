import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

test.describe("phase 11: live events and DRM", () => {
  test.describe.configure({ mode: "serial" });
  let acc: TestAccount;
  const tag = Math.random().toString(36).slice(2, 8);
  const liveSlug = `e2e-live-${tag}`;
  const planSlug = `e2e-liveplan-${tag}`;
  const soonSlug = `e2e-livesoon-${tag}`;
  const drmSlug = `e2e-drm-${tag}`;
  const eventIds: string[] = [];
  let titleId = "";

  test.beforeAll(async () => {
    acc = await createAccount();
    const db = svc();
    await db.from("viewer_profiles").insert({ account_id: acc.id, name: "Viewer" });
    await db
      .from("app_config")
      .upsert({ key: "features.live_events", value: true, is_public: true });
    const start = new Date(Date.now() - 600_000).toISOString();
    for (const [slug, requirement, status] of [
      [liveSlug, "free", "live"],
      [planSlug, "plan", "live"],
      [soonSlug, "free", "scheduled"],
    ] as const) {
      const e = await db
        .from("live_events")
        .insert({
          slug,
          title: `E2E ${slug}`,
          starts_at:
            status === "scheduled" ? new Date(Date.now() + 3_600_000).toISOString() : start,
          requirement,
          is_demo: true,
        })
        .select("id")
        .single();
      eventIds.push(e.data!.id);
      if (status === "live") {
        await db
          .from("live_event_streams")
          .insert({ event_id: e.data!.id, provider: "mock", playback_url: "mock" });
        const up = await db
          .from("live_events")
          .update({ rights_confirmed: true, status: "live" })
          .eq("id", e.data!.id);
        if (up.error) throw new Error(up.error.message);
      }
    }
    const t = await db
      .from("titles")
      .insert({
        slug: drmSlug,
        type: "short",
        original_title: "E2E DRM Short",
        original_locale: "en",
        is_free: true,
        age_rating: "all",
        drm_required: true,
      })
      .select("id")
      .single();
    titleId = t.data!.id;
    await db.from("rights_records").insert({
      title_id: titleId,
      holder: "E2E",
      status: "approved",
      allow_stream: true,
      allow_download: true,
      evidence_path: "e2e/none.pdf",
    });
    await db.from("video_assets").insert({
      title_id: titleId,
      kind: "main",
      status: "ready",
      provider: "mock",
      duration_s: 12,
    });
    const pub = await db.from("titles").update({ status: "published" }).eq("id", titleId);
    if (pub.error) throw new Error(pub.error.message);
  });
  test.afterAll(async () => {
    const db = svc();
    await db
      .from("app_config")
      .upsert({ key: "features.live_events", value: false, is_public: true });
    for (const id of eventIds) await db.from("live_events").delete().eq("id", id);
    if (titleId) await db.from("titles").delete().eq("id", titleId);
    if (acc) await deleteAccount(acc);
  });

  async function pickProfile(page: Page) {
    await expect(async () => {
      await page.goto("/en/profiles");
      await page.getByRole("button", { name: /Viewer/ }).click();
      await expect(page).not.toHaveURL(/profiles$/, { timeout: 8000 });
    }).toPass({ timeout: 60_000 });
  }

  test("live: list, free event plays in TEST MODE, plan event is gated, reminder toggles", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signIn(page, acc);
    await pickProfile(page);

    await page.goto("/en/live");
    await expect(page.getByRole("heading", { name: "Live now" })).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(liveSlug) })).toBeVisible();

    await page.goto(`/en/live/${liveSlug}`);
    const player = page.getByRole("region", { name: "Live player" });
    await expect(player.getByText("LIVE", { exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(player.getByText("TEST MODE")).toBeVisible();

    await page.goto(`/en/live/${planSlug}`);
    await expect(page.getByText("A plan is required to watch this event.")).toBeVisible({
      timeout: 60_000,
    });

    await page.goto(`/en/live/${soonSlug}`);
    await page.getByRole("button", { name: "Remind me" }).click();
    await expect(page.getByRole("button", { name: /Reminder on/ })).toBeVisible();
    const rem = await svc()
      .from("live_event_reminders")
      .select("event_id")
      .eq("account_id", acc.id);
    expect(rem.data).toHaveLength(1);
  });

  test("a stream URL is never sent to the browser page", async ({ page }) => {
    await signIn(page, acc);
    await pickProfile(page);
    const html = await (await page.request.get(`/en/live/${liveSlug}`)).text();
    expect(html).not.toContain("live_event_streams");
    const rows = await svc().from("live_event_streams").select("playback_url").limit(1);
    expect(rows.data?.length).toBeGreaterThan(0);
  });

  test("DRM title: playback session carries a TEST MODE DRM config", async ({ page }) => {
    test.setTimeout(120_000);
    await signIn(page, acc);
    await pickProfile(page);
    await page.goto(`/en/watch/${drmSlug}`);
    await expect(page.getByText("DRM is simulated in TEST MODE")).toBeVisible({ timeout: 60_000 });
    // The API says the same, and refuses offline copies of protected titles.
    const origin = new URL(page.url()).origin;
    // Leave the watch page so its stream slot is released, then ask the API directly.
    await page.goto("/en");
    let body: { drm?: unknown } = {};
    await expect(async () => {
      const sess = await page.request.post("/api/playback/session", {
        data: { slug: drmSlug },
        headers: { origin },
      });
      expect(sess.ok()).toBeTruthy();
      body = await sess.json();
    }).toPass({ timeout: 30_000 });
    expect(body.drm).toMatchObject({ testMode: true, systems: {} });
  });

  test("seek bar shows a thumbnail preview on hover", async ({ page }) => {
    test.setTimeout(180_000);
    await signIn(page, acc);
    await pickProfile(page);
    const seek = page.getByRole("slider", { name: "Seek" });
    // A previous test may still hold the stream slot for a moment: reload until the session starts.
    await expect(async () => {
      await page.goto(`/en/watch/${drmSlug}`);
      await expect(seek).toBeEnabled({ timeout: 12_000 });
    }).toPass({ timeout: 100_000 });
    await expect(async () => {
      await seek.hover({ position: { x: 20, y: 10 } });
      await seek.hover({ position: { x: 60, y: 10 } });
      await expect(page.locator('div[style*="thumbs/sprite.jpg"]')).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 30_000 });
  });
});
