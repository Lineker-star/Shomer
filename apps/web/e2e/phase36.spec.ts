import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test("phone home: swipe rails (no arrow buttons), compact, 44px targets", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/en");
  await page.waitForLoadState("networkidle");
  // Touch devices swipe: the rail arrows are not rendered visibly.
  await expect(page.getByRole("button", { name: "Next", exact: true }).first()).toBeHidden();
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(h).toBeLessThan(5200);
  const squashed = await page.evaluate(
    () =>
      [...document.querySelectorAll<HTMLElement>("a")].filter((a) => {
        const b = a.getBoundingClientRect();
        return (
          b.width > 0 && /see all/i.test(a.textContent ?? "") && (b.height > 60 || b.width < 40)
        );
      }).length,
  );
  expect(squashed).toBe(0);
  const small = await page.evaluate(
    () =>
      [...document.querySelectorAll<HTMLElement>("summary")].filter(
        (e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 44,
      ).length,
  );
  expect(small).toBe(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("phone: tab bar steps aside for the keyboard and scrolls to top on re-tap", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto("/en/search");
  await page.waitForLoadState("networkidle");
  await page.locator("#page-search").fill("grace");
  await page.locator("#page-search").press("Enter");
  await expect(page).toHaveURL(/q=grace/);
  await page.waitForLoadState("networkidle");
  const nav = page.getByRole("navigation", { name: "Main tabs" });
  await expect(nav).toBeVisible();
  await page.locator("#page-search").focus();
  await expect(nav).toBeHidden();
  await page.locator("#page-search").blur();
  await expect(nav).toBeVisible();
  await page.goto("/en/explore");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => window.scrollTo(0, 900));
  // The bar slides away on scroll down and returns on scroll up.
  await expect(nav).toHaveAttribute("data-away", "true");
  await page.evaluate(() => window.scrollBy(0, -40));
  await expect(nav).not.toHaveAttribute("data-away", "true");
  await nav.getByRole("link", { name: "Explore" }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(50);
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 900 }, hasTouch: false, isMobile: false });
  test("keeps rail arrows", async ({ page }) => {
    await page.goto("/en");
    await expect(page.getByRole("button", { name: "Next", exact: true }).first()).toBeVisible();
  });
});
