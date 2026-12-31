import { expect, test, type Page } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn } from "./helpers";

const LOCALES = ["en", "fr", "ar", "es", "pt", "de", "ru", "zh-Hans", "zh-Hant", "sw", "hi", "it"];
const WIDTHS = [360, 390, 768, 1024, 1280, 1366, 1440, 1536, 1600, 1920];

/** Every page width that scrolls sideways, as "locale@width+pixels". */
async function overflows(page: Page) {
  const bad: string[] = [];
  for (const locale of LOCALES) {
    await page.goto(`/${locale}/pricing`, { waitUntil: "load" });
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      const extra = await page.evaluate(async () => {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return document.documentElement.scrollWidth - document.documentElement.clientWidth;
      });
      if (extra > 0) bad.push(`${locale}@${width}+${extra}`);
    }
  }
  return bad;
}

test("the header fits every language and screen width (guest)", async ({ page }) => {
  expect(await overflows(page)).toEqual([]);
});

test("the header fits every language and screen width (member)", async ({ page }) => {
  test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");
  test.setTimeout(180_000);
  const acc = await createAccount();
  try {
    await signIn(page, acc);
    await page.getByLabel("Name").fill("Marie-Emmanuelle Nkoulou");
    await page.getByRole("button", { name: "Create profile" }).click();
    await expect(page).toHaveURL(/profiles\/manage\?saved=1/);
    expect(await overflows(page)).toEqual([]);
  } finally {
    await deleteAccount(acc);
  }
});
