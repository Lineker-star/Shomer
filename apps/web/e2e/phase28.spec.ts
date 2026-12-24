import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test("offline banner appears when the connection drops and goes when it returns", async ({
  page,
  context,
}) => {
  await page.goto("/en/explore");
  await expect(page.getByText("You are offline")).toHaveCount(0);
  await context.setOffline(true);
  await expect(page.getByText("You are offline")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("You are offline")).toHaveCount(0);
});

test("swiping in from the left edge goes back on an inner page", async ({ page }) => {
  await page.goto("/en/explore");
  await page.goto("/en/pricing");
  await expect(page).toHaveURL(/pricing/);
  await expect(page.getByRole("button", { name: "Back" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    const fire = (type: string, x: number) => {
      const t = new Touch({ identifier: 1, target: document.body, clientX: x, clientY: 300 });
      window.dispatchEvent(
        new TouchEvent(type, {
          touches: type === "touchend" ? [] : [t],
          changedTouches: [t],
          bubbles: true,
        }),
      );
    };
    fire("touchstart", 8);
    fire("touchend", 160);
  });
  await expect(page).toHaveURL(/explore/);
});
