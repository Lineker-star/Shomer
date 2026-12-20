import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const locales = [
  { code: "en", dir: "ltr" },
  { code: "fr", dir: "ltr" },
  { code: "ar", dir: "rtl" },
  { code: "zh-Hans", dir: "ltr" },
  { code: "hi", dir: "ltr" },
] as const;

for (const { code, dir } of locales) {
  test.describe(`/dev/ui in ${code}`, () => {
    test("renders with the right lang/dir and without layout overflow", async ({ page }) => {
      for (const viewport of [
        { width: 1280, height: 900 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(viewport);
        await page.goto(`/${code}/dev/ui`);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute("lang", code);
        await expect(page.locator("html")).toHaveAttribute("dir", dir);
        await page.evaluate(() => document.fonts.ready);

        const overflow = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          client: document.documentElement.clientWidth,
        }));
        expect(overflow.scroll, `horizontal overflow at ${viewport.width}px`).toBeLessThanOrEqual(
          overflow.client,
        );

        await page.screenshot({
          path: `test-results/gallery-${code}-${viewport.width}.png`,
          fullPage: true,
        });
      }
    });

    test("has no axe violations (WCAG 2.2 AA)", async ({ page }) => {
      await page.goto(`/${code}/dev/ui`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
        .analyze();
      const summary = results.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
      }));
      expect(summary).toEqual([]);
    });
  });
}

test("the gallery is served when APP_ENV is not production", async ({ request }) => {
  const res = await request.get("/en/dev/ui");
  expect(res.status()).toBe(200);
});
