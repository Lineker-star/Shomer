import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("native-style phone chrome", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("tab roots keep the header; inner pages use a back bar and go back", async ({ page }) => {
    await page.goto("/en");
    await expect(page.locator("header.site-header")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main tabs" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Back" })).toHaveCount(0);

    await page.getByRole("link", { name: "Explore" }).last().click();
    await page.goto("/en/pricing");
    await expect(page.getByRole("button", { name: "Back" })).toBeVisible();
    await expect(page.locator("header.site-header")).toBeHidden();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: "Back" }).click();
    await expect(page).not.toHaveURL(/pricing/);
  });

  test("a title page keeps one big play button pinned above the tab bar", async ({ page }) => {
    await page.goto("/en/explore");
    await page.locator('a[href*="/title/"]').first().click();
    await expect(page).toHaveURL(/\/title\//);
    const cta = page.getByRole("link", { name: /Sign in to watch|Play/ });
    await expect(cta).toHaveCount(1);
    const box = await cta.boundingBox();
    expect(box!.width).toBeGreaterThan(300);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844 - 56);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
    ).toBe(false);
  });

  test("no sideways scrolling and the tab bar shows an active marker", async ({ page }) => {
    await page.goto("/en/explore");
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(over).toBe(false);
    await expect(page.getByRole("link", { name: "Explore" }).last()).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

test("desktop has no back bar", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/en/pricing");
  await expect(page.getByRole("button", { name: "Back" })).toBeHidden();
  await expect(page.locator("header.site-header")).toBeVisible();
});
