import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, signIn } from "./helpers";

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });

const profileFor = async (accountId: string, name: string) =>
  (
    await svc()
      .from("viewer_profiles")
      .insert({ account_id: accountId, name })
      .select("id")
      .single()
  ).data!.id as string;

// Needs real R2: run against a server started with the R2_* vars (E2E_PORT=3000 REAL_UPLOAD=1 FFMPEG_BIN=ffmpeg).
test("series: upload an episode, publish it, add captions, watch it", async ({ page }) => {
  test.skip(!process.env.REAL_UPLOAD, "set REAL_UPLOAD=1 (needs R2)");
  const file = join(tmpdir(), `episode-${Date.now()}.mp4`);
  execFileSync(process.env.FFMPEG_BIN ?? "ffmpeg", [
    ..."-y -loglevel error -f lavfi -i testsrc=duration=6:size=320x180:rate=15".split(" "),
    ..."-f lavfi -i sine=duration=6 -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest".split(" "),
    file,
  ]);
  const admin = await createAccount();
  await svc().from("user_roles").insert({ user_id: admin.id, role: "content_admin" });
  await profileFor(admin.id, "Tester");
  const slug = `zz-series-${Date.now()}`;
  const { data: t } = await svc()
    .from("titles")
    .insert({
      type: "series",
      slug,
      original_title: "Series test",
      original_locale: "en",
      age_rating: "all",
      is_free: true,
    })
    .select("id")
    .single();
  const { data: season } = await svc()
    .from("series_seasons")
    .insert({ series_title_id: t!.id, number: 1 })
    .select("id")
    .single();
  const { data: ep } = await svc()
    .from("episodes")
    .insert({ season_id: season!.id, number: 1 })
    .select("id")
    .single();
  await svc()
    .from("episode_translations")
    .insert({ episode_id: ep!.id, locale: "en", title: "First" });
  await svc().from("access_rules").insert({ title_id: t!.id, requirement: "free" });
  try {
    await signIn(page, admin);
    await page.waitForLoadState("networkidle");
    const adminUrl = `/en/admin/titles/${t!.id}`;
    await page.goto(adminUrl);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Publish episode", exact: true }).click();
    await expect(page.getByText("This episode has no video that is ready")).toBeVisible();

    await page.goto(adminUrl);

    await page.waitForLoadState("networkidle");
    const video = page.getByRole("region", { name: "Video", exact: true });
    await video.getByLabel("Choose a video").setInputFiles(file);
    await expect(video.getByText(/^Ready/)).toBeVisible({ timeout: 60_000 });

    await video.getByLabel("Language").selectOption("fr");
    await video.getByLabel("Caption file").setInputFiles({
      name: "fr.srt",
      mimeType: "application/x-subrip",
      buffer: Buffer.from("1\r\n00:00:00,500 --> 00:00:05,000\r\nDieu est fidèle\r\n"),
    });
    await video.getByRole("button", { name: "Upload captions" }).click();
    await expect(page.getByText("Captions uploaded.")).toBeVisible();

    await page.getByRole("button", { name: "Publish episode", exact: true }).click();
    await expect(page.getByRole("button", { name: "Unpublish episode" })).toBeVisible({
      timeout: 40_000,
    });

    await svc().from("titles").update({ status: "published" }).eq("id", t!.id);
    await page.goto(`/en/profiles`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Tester/ }).click();
    await page.waitForURL((u) => !u.pathname.endsWith("/profiles"));
    await page.goto(`/en/watch/${slug}?e=${ep!.id}`);
    await page.waitForLoadState("networkidle");
    const track = page.locator('video track[srclang="fr"]');
    await expect(track).toBeAttached({ timeout: 30_000 });
    const src = (await track.getAttribute("src"))!;
    const vtt = await page.request.get(src);
    expect(vtt.status()).toBe(200);
    expect(await vtt.text()).toContain("Dieu est fidèle");
    // Another track id or a broken token gets nothing.
    expect((await page.request.get(src.replace(/[^/]+$/, ep!.id))).status()).toBe(404);
    expect((await page.request.get(src.replace("/captions/", "/captions/x"))).status()).toBe(403);
    await expect
      .poll(() => page.locator("video").evaluate((v: HTMLVideoElement) => v.duration), {
        timeout: 30_000,
      })
      .toBeGreaterThan(5);
  } finally {
    // Remove the uploaded objects through the app, then the rows.
    await svc().from("titles").update({ status: "unpublished" }).eq("id", t!.id);
    await svc().from("episodes").update({ status: "unpublished" }).eq("id", ep!.id);
    await page.goto(`/en/admin/titles/${t!.id}`).catch(() => undefined);
    await page.waitForLoadState("networkidle");
    for (const name of ["Delete captions", "Delete video"]) {
      const b = page.getByRole("button", { name });
      if (await b.count()) {
        await b.first().click();
        await expect(b).toHaveCount(0);
      }
    }
    await svc().from("titles").delete().eq("id", t!.id);
    await deleteAccount(admin);
  }
});

test("community: report and block a post, then staff review it", async ({ page }) => {
  const [author, viewer] = [await createAccount(), await createAccount()];
  const body = `Safety check ${Date.now()}`;
  const profile_id = await profileFor(author.id, "Author");
  await profileFor(viewer.id, "Viewer");
  await svc().from("user_roles").insert({ user_id: viewer.id, role: "content_admin" });
  await svc()
    .from("community_posts")
    .insert({ profile_id, account_id: author.id, kind: "prayer", body });
  try {
    await signIn(page, viewer);
    await page.getByRole("button", { name: /Viewer/ }).click();
    await page.waitForURL((u) => !u.pathname.endsWith("/profiles"));
    await page.goto("/en/community");
    await page.waitForLoadState("networkidle");
    const post = page.getByRole("listitem").filter({ hasText: body });
    await post.getByText("Report or block").click();
    await post.getByLabel("What is wrong with it?").selectOption("spam");
    await post.getByRole("button", { name: "Send report" }).click();
    await expect(page.getByText("Our team will review it")).toBeVisible();
    await expect(post).toBeVisible();

    await post.getByText("Report or block").click();
    await post.getByRole("button", { name: "Block this person" }).click();
    await expect(page.getByText("You will not see this person")).toBeVisible();
    await expect(post).toHaveCount(0);

    await page.goto("/en/admin/moderation");

    await page.waitForLoadState("networkidle");
    const row = page.getByRole("listitem").filter({ hasText: body });
    await expect(row.getByText("1 report", { exact: true })).toBeVisible();
    await row.getByRole("button", { name: "Remove it" }).click();
    await expect(row).toHaveCount(0);
    const { data } = await svc().from("community_posts").select("hidden_at").eq("body", body);
    expect(data?.[0]?.hidden_at).not.toBeNull();

    await page.goto("/en/account");

    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Unblock everyone" }).click();
    await expect(page.getByRole("button", { name: "Unblock everyone" })).toHaveCount(0);
  } finally {
    await deleteAccount(author);
    await deleteAccount(viewer);
  }
});

test("forgotten password: the emailed code leads to a new password", async ({ page }) => {
  test.skip(!process.env.RESEND_API_KEY, "needs RESEND_API_KEY");
  // Resend's own test inbox: a real send that reaches nobody.
  const email = `delivered+reset${Date.now()}@resend.dev`;
  const { data: user } = await svc().auth.admin.createUser({
    email,
    password: "Old-password-123",
    email_confirm: true,
  });
  try {
    await page.goto("/en/forgot-password");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("main").getByRole("button").first().click();
    await page.waitForURL(/\/sign-in\?code=/, { timeout: 30_000 });
    await page.waitForLoadState("networkidle");
    // The code only exists in the email, so swap in a known one.
    const secret = process.env.PLAYBACK_JWT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const code_hash = createHash("sha256").update(`${secret}:login:${email}:123456`).digest("hex");
    await svc().from("login_email_codes").update({ code_hash }).eq("email", email);
    await page.locator('input[name="code"]').fill("123456");
    await page.locator('form:has(input[name="code"]) button[type="submit"]').first().click();
    await page.waitForURL(/\/reset-password/, { timeout: 30_000 });
    await page.waitForLoadState("networkidle");
    await page.getByLabel("New password").fill("New-password-456");
    await page.locator('form:has(input[name="password"]) button[type="submit"]').click();
    await page.waitForURL(/\/account/, { timeout: 30_000 });
    const c = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false } },
    );
    expect(
      (await c.auth.signInWithPassword({ email, password: "New-password-456" })).error,
    ).toBeNull();
  } finally {
    await svc().from("login_email_codes").delete().eq("email", email);
    if (user.user) await svc().auth.admin.deleteUser(user.user.id);
  }
});

test("a first visit is never reloaded by the service worker", async ({ page }) => {
  let loads = 0;
  page.on("response", (r) => {
    if (r.request().resourceType() === "document") loads++;
  });
  await page.goto("/en/sign-up");
  await page.getByLabel("Email address").fill("typing@example.com");
  // Development servers do not register the service worker; production builds do.
  if (process.env.E2E_PORT)
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.waitForTimeout(3000);
  expect(loads).toBe(1);
  await expect(page.getByLabel("Email address")).toHaveValue("typing@example.com");
});

test("account forms show their result on a slow connection", async ({ page }) => {
  // A streamed loading skeleton on this route once made the router drop the redirect that carries the result.
  const a = await createAccount();
  await profileFor(a.id, "Slow");
  try {
    await signIn(page, a);
    await page.getByRole("button", { name: /Slow/ }).click();
    await page.waitForURL((u) => !u.pathname.endsWith("/profiles"));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 400,
      downloadThroughput: 50_000,
      uploadThroughput: 30_000,
    });
    for (let i = 0; i < 3; i++) {
      await page.goto("/en/account", { waitUntil: "networkidle", timeout: 60_000 });
      await page.getByRole("button", { name: "Save preferences" }).click();
      await expect(page).toHaveURL(/prefs=1/);
    }
  } finally {
    await deleteAccount(a);
  }
});
