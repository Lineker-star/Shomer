import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("landing page offers Android and iPhone install buttons", async ({ page }) => {
  await page.goto("/en");
  await expect(page.getByRole("button", { name: "Install on Android" })).toBeVisible();
  await page.getByRole("button", { name: "Install on iPhone / iPad" }).click();
  const dlg = page.getByRole("dialog", { name: "Install Shomerr" });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText("Add to Home Screen")).toBeVisible();
  const axe = await new AxeBuilder({ page }).include("dialog").analyze();
  expect(axe.violations).toEqual([]);
  await dlg.getByRole("button", { name: "Close" }).click();
  await expect(dlg).toBeHidden();
});

test("the install buttons work on a phone-sized screen without sideways scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/en");
  await expect(page.getByRole("button", { name: "Install on Android" })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});
