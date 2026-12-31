import { AxeBuilder } from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
const TITLE = "/en/title/demo-harvest-of-grace";

test("guests can look but not interact, stream or download", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(TITLE);
  await expect(page.getByRole("heading", { name: "Discussion" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Sign in to join the discussion/ })).toBeVisible();
  await expect(page.getByLabel("Share your thoughts")).toHaveCount(0);
  await expect(page.getByText("Sign in to rate this title")).toBeVisible();
  await expect(page.getByRole("button", { name: "Love this!" })).toHaveCount(0);
  await page.goto("/en/watch/demo-harvest-of-grace");
  await expect(page).toHaveURL(/sign-in/);
  const dl = await page.request.post("/api/downloads/licences", {
    headers: { origin: `http://localhost:${process.env.E2E_PORT ?? 3100}` },
    data: { slug: "demo-harvest-of-grace" },
  });
  expect(dl.status()).toBe(401);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test.describe("members and statistics", () => {
  let member: TestAccount;
  let analyst: TestAccount;
  test.beforeAll(async () => {
    member = await createAccount();
    analyst = await createAccount();
    await svc().from("user_roles").insert({ user_id: analyst.id, role: "analyst" });
  });
  test.afterAll(async () => {
    await deleteAccount(member);
    await deleteAccount(analyst);
  });

  test("a member comments, likes and deletes a comment", async ({ page }) => {
    test.setTimeout(180_000);
    const { data: t } = await svc()
      .from("titles")
      .select("id")
      .eq("slug", "demo-harvest-of-grace")
      .single();
    await svc().from("title_comments").delete().eq("title_id", t!.id);
    await signIn(page, member);
    await page.getByLabel("Name").fill("Grace");
    await page.getByRole("button", { name: "Create profile" }).click();
    await expect(page).toHaveURL(/profiles\/manage\?saved=1/);
    await page.goto(TITLE);
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Share your thoughts").fill("A blessing to watch with family.");
    await page.getByRole("button", { name: "Post comment" }).click();
    await expect(page.getByText("A blessing to watch with family.")).toBeVisible({
      timeout: 60_000,
    });
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Like · 0/ }).click();
    await expect(page.getByRole("button", { name: /Like · 1/ })).toBeVisible({ timeout: 60_000 });
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Share your thoughts").fill("See https://spam.example now");
    await page.getByRole("button", { name: "Post comment" }).click();
    await expect(page.getByText("Links are not allowed in comments.")).toBeVisible({
      timeout: 60_000,
    });
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("No comments yet")).toBeVisible({ timeout: 60_000 });
  });

  test("traffic is counted and shown to analysts", async ({ page }) => {
    test.setTimeout(180_000);
    const origin = `http://localhost:${process.env.E2E_PORT ?? 3100}`;
    const visitor = "e2e0000000000000";
    const post = (kind: string, title?: string) =>
      page.request.post("/api/track", {
        headers: { origin },
        data: { kind, path: "/en/title/demo-harvest-of-grace", visitor, title },
      });
    expect((await post("page_view")).status()).toBe(200);
    expect((await post("click", "demo-harvest-of-grace")).status()).toBe(200);
    const bad = await page.request.post("/api/track", {
      headers: { origin: "https://evil.example" },
      data: { kind: "page_view", path: "/", visitor },
    });
    expect(bad.status()).toBe(403);
    const { count } = await svc()
      .from("analytics_events")
      .select("id", { count: "exact", head: true })
      .eq("visitor", visitor);
    expect(count).toBe(2);
    try {
      await signIn(page, analyst);
      await page.goto("/en/admin/traffic");
      await expect(
        page.getByRole("heading", { name: "Traffic and activity", level: 1 }),
      ).toBeVisible();
      await expect(page.getByText("Guests (never signed in)")).toBeVisible();
      await expect(page.getByText("Streams started")).toBeVisible();
      await expect(page.getByText("Downloads (licences)")).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    } finally {
      await svc().from("analytics_events").delete().eq("visitor", visitor);
    }
  });
});
