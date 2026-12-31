import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

test.describe("ratings and New & Popular", () => {
  let acc: TestAccount;
  test.beforeAll(async () => {
    acc = await createAccount();
  });
  test.afterAll(async () => {
    await deleteAccount(acc);
  });

  test("rate a title, change it, clear it; New & Popular page is accessible", async ({ page }) => {
    test.setTimeout(180_000);
    await signIn(page, acc);
    await page.getByLabel("Name").fill("Rater");
    await page.getByRole("button", { name: "Create profile" }).click();
    await expect(page).toHaveURL(/profiles\/manage\?saved=1/);

    await page.goto("/en/title/demo-harvest-of-grace");
    const love = page.getByRole("button", { name: "Love this!" });
    const like = page.getByRole("button", { name: "I like this" });
    await expect(love).toHaveAttribute("aria-pressed", "false");
    await page.waitForLoadState("networkidle");
    await love.click();
    await expect(page.getByRole("button", { name: "Love this!" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await like.click();
    await expect(page.getByRole("button", { name: "I like this" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByRole("button", { name: "Love this!" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await page.getByRole("button", { name: "I like this" }).click();
    await expect(page.getByRole("button", { name: "I like this" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    await page.getByRole("button", { name: "I like this" }).click();
    await expect(page.getByRole("button", { name: "I like this" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.waitForLoadState("networkidle");
    await page.goto("/en/my-list");
    await expect(page.getByRole("heading", { name: "Titles you liked" })).toBeVisible();

    await page.goto("/en/new");
    await expect(page.getByRole("heading", { name: "New & Popular", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Just added" })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
});
