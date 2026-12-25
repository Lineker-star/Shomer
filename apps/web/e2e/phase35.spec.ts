import { AxeBuilder } from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

const TITLE = "/en/title/demo-harvest-of-grace";
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test("phone: title page is tabbed and the footer is collapsed", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(TITLE);
  await page.waitForLoadState("networkidle");
  const tabs = page.getByRole("tablist", { name: "Sections" });
  await expect(tabs).toBeVisible();
  await expect(page.locator('[data-tabpane="details"]')).toBeVisible();
  await expect(page.locator('[data-tabpane="discussion"]')).toBeHidden();
  await tabs.getByRole("tab", { name: "Discussion" }).click();
  await expect(page.locator('[data-tabpane="discussion"]')).toBeVisible();
  await expect(page.locator('[data-tabpane="details"]')).toBeHidden();
  await tabs.getByRole("tab", { name: "More like this" }).click();
  await expect(page.locator('[data-tabpane="discussion"]')).toBeHidden();
  // Footer: one collapsed row on phones, links hidden until opened.
  const legal = page.locator("footer details");
  await expect(legal).toBeVisible();
  await expect(legal.getByRole("link", { name: "Privacy" })).toBeHidden();
  await legal.locator("summary").click();
  await expect(legal.getByRole("link", { name: "Privacy" }).first()).toBeVisible();
  // The page is no longer an endless scroll.
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(height).toBeLessThan(2600);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("desktop width shows every section (no tabs)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(TITLE);
  await expect(page.getByRole("tablist", { name: "Sections" })).toBeHidden();
  await expect(page.locator('[data-tabpane="details"]')).toBeVisible();
  await expect(page.locator('[data-tabpane="discussion"]')).toBeVisible();
});

test.describe("member on a phone", () => {
  test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");
  let member: TestAccount;
  const svc = () =>
    createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    });
  test.beforeAll(async () => {
    member = await createAccount();
  });
  test.afterAll(async () => {
    await deleteAccount(member);
  });

  test("unread badge, notification inbox, tabbed account", async ({ page }) => {
    test.setTimeout(150_000);
    await svc()
      .from("notifications")
      .insert({
        account_id: member.id,
        category: "announcements",
        payload: { key: "newTitle", slug: "demo-harvest-of-grace", name: "Harvest of Grace" },
        dedupe_key: "e2e-new-title",
      });
    await signIn(page, member);
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Name").fill("Grace");
    await page.getByRole("button", { name: "Create profile" }).click();
    await expect(page).toHaveURL(/profiles\/manage\?saved=1/, { timeout: 60_000 });
    await page.goto("/en");
    await expect(page.getByRole("link", { name: /Notifications \(\d+\)/ })).toBeVisible();
    await page.goto("/en/notifications");
    await expect(page.getByText("New on Shomerr: Harvest of Grace")).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("link", { name: /New on Shomerr/ }).click();
    await expect(page).toHaveURL(/title\/demo-harvest-of-grace/, { timeout: 60_000 });

    await page.goto("/en/account");
    await page.waitForLoadState("networkidle");
    await expect(page.locator('[data-tabpane="profile"]').first()).toBeVisible();
    await expect(page.locator('[data-tabpane="security"]').first()).toBeHidden();
    await page
      .getByRole("tablist", { name: "Sections" })
      .getByRole("tab", { name: "Security" })
      .click();
    await expect(page.locator('[data-tabpane="security"]').first()).toBeVisible();
    await expect(page.locator('[data-tabpane="profile"]').first()).toBeHidden();
  });

  test("announcements function is not callable by members", async () => {
    const anon = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false } },
    );
    const { error } = await anon.rpc("notify_new_title", {
      p_title_id: "00000000-0000-0000-0000-000000000000",
    });
    expect(error).not.toBeNull();
  });
});
