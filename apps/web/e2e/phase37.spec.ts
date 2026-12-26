import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test("phone: bottom bar has Community, guests can read the wall but not post", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/en");
  const nav = page.getByRole("navigation", { name: "Main tabs" });
  await expect(nav.getByRole("link")).toHaveCount(5);
  await expect(nav.getByRole("link", { name: "Community" })).toBeVisible();
  await page.goto("/en/community");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: "Community", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /Sign in to share/ })).toBeVisible();
  await expect(page.getByLabel("Your message")).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Community" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  // Search stays one tap away in the header.
  await expect(page.getByRole("link", { name: "Search the catalogue" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test.describe("member posts on the wall", () => {
  test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");
  let member: TestAccount;
  test.beforeAll(async () => {
    member = await createAccount();
  });
  test.afterAll(async () => {
    await deleteAccount(member);
  });

  test("post, react, delete", async ({ page }) => {
    test.setTimeout(240_000);
    await signIn(page, member);
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Name").fill("Esther");
    await page.getByRole("button", { name: "Create profile" }).click();
    await expect(page).toHaveURL(/profiles\/manage\?saved=1/, { timeout: 60_000 });
    await page.goto("/en/community");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("What are you sharing?").selectOption("prayer");
    await page.getByLabel("Your message").fill("Please pray for our church in Douala.");
    await page.getByRole("button", { name: "Post", exact: true }).click();
    await expect(page.getByText("Shared. Thank you.")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("Please pray for our church in Douala.")).toBeVisible();
    // Links are refused.
    await page.getByLabel("Your message").fill("visit https://example.com now");
    await page.getByRole("button", { name: "Post", exact: true }).click();
    await expect(page.getByText("Links are not allowed here.")).toBeVisible({ timeout: 60_000 });
    // React, then delete.
    await page
      .getByRole("button", { name: /I prayed · 0/ })
      .first()
      .click();
    await expect(page.getByRole("button", { name: /I prayed · 1/ }).first()).toHaveAttribute(
      "aria-pressed",
      "true",
      { timeout: 60_000 },
    );
    await page.getByRole("button", { name: "Delete" }).first().click();
    await expect(page.getByText("Please pray for our church in Douala.")).toHaveCount(0, {
      timeout: 60_000,
    });
  });
});
