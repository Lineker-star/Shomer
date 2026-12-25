import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("search remembers recent searches in this browser and can clear them", async ({ page }) => {
  await page.goto("/en/search");
  await expect(page.getByRole("heading", { name: "Recent searches" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Films" }).first()).toBeVisible();
  await page.goto("/en/search?q=harvest");
  await expect(page.getByRole("heading", { name: /Results for/ })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.goto("/en/search");
  await expect(page.getByRole("heading", { name: "Recent searches" })).toBeVisible();
  await expect(page.getByRole("button", { name: "harvest" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "harvest" }).click();
  await expect(page).toHaveURL(/q=harvest/);
  await page.goto("/en/search");
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.getByRole("heading", { name: "Recent searches" })).toHaveCount(0);
});
