import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(
    results.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
    })),
  ).toEqual([]);
}

async function expectNoOverflow(page: Page) {
  const o = await page.evaluate(() => ({
    s: document.documentElement.scrollWidth,
    c: document.documentElement.clientWidth,
  }));
  expect(o.s).toBeLessThanOrEqual(o.c);
}

for (const locale of ["en", "fr", "ar", "zh-Hans"]) {
  test(`landing renders in ${locale} (rails, no overflow, axe)`, async ({ page }) => {
    for (const w of [1280, 390]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(`/${locale}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("main section[aria-label]").first()).toBeVisible();
      await expectNoOverflow(page);
    }
    await expectNoAxeViolations(page);
  });
}

test("explore filters live in the URL and narrow the catalogue", async ({ page }) => {
  await page.goto("/en/explore?type=kids&region=africa");
  await expect(page.getByRole("link", { name: /Pip/ }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /title/ })).toBeVisible();
  await expectNoAxeViolations(page);

  // The form works without JavaScript: it is a plain GET form.
  await page.goto("/en/explore");
  await page.getByLabel("Type").selectOption("series");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/type=series/);
});

test("explore shows an empty state for impossible filters", async ({ page }) => {
  await page.goto("/en/explore?type=music&genre=bible-stories");
  await expect(page.getByText("No titles match these filters.")).toBeVisible();
});

test("search finds titles by translated name, accents and typos", async ({ page }) => {
  await page.goto("/en/search?q=harvset%20of%20grace");
  await expect(page.getByRole("link", { name: /Harvest of Grace/ }).first()).toBeVisible();

  await page.goto("/fr/search?q=riviere");
  await expect(page.getByRole("link", { name: /La Rivière du Retour/ }).first()).toBeVisible();

  await page.goto("/zh-Hans/search?q=灯笼");
  await expect(page.getByRole("link", { name: /灯笼之路/ }).first()).toBeVisible();

  await page.goto("/en/search?q=zzzqqq");
  await expect(page.getByText(/No results for/)).toBeVisible();
  await expectNoAxeViolations(page);
});

test("header search submits to the results page", async ({ page }) => {
  await page.goto("/en");
  await page.getByRole("searchbox", { name: "Search the catalogue" }).fill("lantern");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/search\?q=lantern/);
  await expect(page.getByRole("link", { name: /Lantern/ }).first()).toBeVisible();
});

test("a film detail page shows metadata, a sign-in route to watch, and SEO tags", async ({
  page,
}) => {
  await page.goto("/en/title/demo-harvest-of-grace");
  await expect(page.getByRole("heading", { level: 1, name: "Harvest of Grace" })).toBeVisible();
  // Anonymous visitors get a real link (to sign in), never a dead button.
  const watch = page.getByRole("link", { name: "Sign in to watch" });
  await expect(watch).toHaveAttribute("href", /\/en\/sign-in\?next=/);
  await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveCount(1);
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/); // demo content
  await expectNoAxeViolations(page);
});

test("a series detail page lists episodes", async ({ page }) => {
  await page.goto("/en/title/demo-beyond-the-gate");
  await expect(page.getByRole("heading", { name: "Episodes" })).toBeVisible();
  await expect(page.getByRole("list", { name: /Season 1/ })).toBeVisible();
  await expectNoAxeViolations(page);
});

test("detail page is localised and RTL in Arabic", async ({ page }) => {
  await page.goto("/ar/title/demo-the-lantern-road");
  await expect(page.getByRole("heading", { level: 1, name: "طريق الفانوس" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expectNoOverflow(page);
});

test("unknown and draft-like slugs return 404 with a friendly page", async ({ page }) => {
  const res = await page.goto("/en/title/does-not-exist");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const bad = await page.goto("/en/title/Not_A_Slug");
  expect(bad?.status()).toBe(404);
});

test("legal pages are drafts and clearly say so", async ({ page }) => {
  for (const slug of ["about", "terms", "privacy", "kids-privacy", "refund"]) {
    await page.goto(`/en/${slug}`);
    await expect(page.getByText(/^DRAFT/)).toBeVisible();
  }
  await expectNoAxeViolations(page);
});

test("PWA: manifest, icons, service worker and offline page are served", async ({ request }) => {
  const res = await request.get("/fr/manifest.webmanifest");
  expect(res.status()).toBe(200);
  const m = await res.json();
  expect(m).toMatchObject({
    name: "Shomerr",
    display: "standalone",
    lang: "fr",
    start_url: "/fr?source=pwa",
  });
  expect(m.icons.some((i: { purpose: string }) => i.purpose === "maskable")).toBe(true);
  for (const icon of m.icons) expect((await request.get(icon.src)).status()).toBe(200);
  const sw = await request.get("/sw.js");
  expect(sw.status()).toBe(200);
  expect(await sw.text()).toContain("never caches API responses");
  expect((await request.get("/ar/offline")).status()).toBe(200);
});

test("sitemap and robots: non-production is not indexable", async ({ request }) => {
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /");
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain('hreflang="fr"');
});

test("the language switcher keeps the current page", async ({ page }) => {
  await page.goto("/en/explore?type=films");
  await page.getByRole("link", { name: "Français" }).click();
  await expect(page).toHaveURL(/\/fr\/explore/);
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
});

test("collections and artist pages list published titles", async ({ page }) => {
  await page.goto("/en");
  await page.getByRole("link", { name: "New releases" }).click();
  await expect(page).toHaveURL(/\/en\/collection\/demo-new-releases/);
  await expect(page.getByRole("heading", { level: 1, name: "New releases" })).toBeVisible();
  await expect(page.getByRole("list").getByRole("link").first()).toBeVisible();
  await expectNoAxeViolations(page);
});

test("an artist page shows their works", async ({ page }) => {
  await page.goto("/en/artist/demo-lamp-bearers");
  await expect(page.getByRole("heading", { level: 1, name: /Lamp Bearers/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Works" })).toBeVisible();
  await expect(page.getByRole("list").getByRole("link").first()).toBeVisible();
  await expectNoAxeViolations(page);
});

test("security headers are sent and the health endpoint answers", async ({ request }) => {
  const res = await request.get("/en");
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(health.headers()["cache-control"]).toContain("no-store");
  expect(await health.json()).toEqual({ status: "ok", db: "ok" });
});
