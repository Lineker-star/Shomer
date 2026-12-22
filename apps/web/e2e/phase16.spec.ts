import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const tag = Math.random().toString(36).slice(2, 8);

test.describe("phone layout and app download", () => {
  test.use({ viewport: { width: 375, height: 800 } });
  for (const path of ["/en", "/en/explore", "/en/download", "/en/pricing", "/fr/sign-in", "/ar"]) {
    test(`no sideways scroll and tab bar present on ${path}`, async ({ page }) => {
      await page.goto(path);
      const o = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(o).toBeLessThanOrEqual(0);
      await expect(
        page.getByRole("navigation", { name: /Main tabs|Onglets principaux|التبويبات الرئيسية/ }),
      ).toBeVisible();
    });
  }
  test("download page explains installing and has no axe violations", async ({ page }) => {
    await page.goto("/en/download");
    await expect(page.getByRole("heading", { name: "Get the Shomerr app" })).toBeVisible();
    await expect(page.getByText(/not published yet/).first()).toBeVisible();
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});

test("the tab bar is hidden on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/en");
  await expect(page.getByRole("navigation", { name: "Main tabs" })).toBeHidden();
});

test.describe("admin upload center, search, bulk and export", () => {
  test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");
  test.describe.configure({ mode: "serial" });
  let admin: TestAccount;
  test.beforeAll(async () => {
    admin = await createAccount();
    await svc().from("user_roles").insert({ user_id: admin.id, role: "content_admin" });
  });
  test.afterAll(async () => {
    const db = svc();
    const { data: ts } = await db.from("titles").select("id").like("slug", `up-${tag}%`);
    for (const t of ts ?? []) {
      const { data: as } = await db.from("video_assets").select("r2_prefix").eq("title_id", t.id);
      const keys = (as ?? []).map((a) => a.r2_prefix).filter((k): k is string => !!k);
      if (keys.length) await db.storage.from("staff-masters").remove(keys);
      await db.from("video_assets").delete().eq("title_id", t.id);
    }
    await db.from("titles").delete().like("slug", `up-${tag}%`);
    if (admin) await deleteAccount(admin);
  });

  test("uploads a file, creates a draft title and queues the asset", async ({ page }) => {
    test.setTimeout(120_000);
    await signIn(page, admin);
    await page.goto("/en/admin/upload");
    await page.locator('input[type="file"]').setInputFiles({
      name: `up ${tag} film.mp4`,
      mimeType: "video/mp4",
      buffer: Buffer.alloc(4096, 1),
    });
    await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue(
      new RegExp(`Up ${tag} Film`, "i"),
    );
    await page.getByRole("button", { name: "Start uploading" }).click();
    await expect(page.getByText("Uploaded and queued for processing")).toBeVisible({
      timeout: 60_000,
    });
    const t = (
      await svc().from("titles").select("id,status,slug").like("slug", `up-${tag}%`).single()
    ).data!;
    expect(t.status).toBe("draft");
    const a = (
      await svc()
        .from("video_assets")
        .select("status,size_bytes,provider")
        .eq("title_id", t.id)
        .single()
    ).data!;
    expect(a).toMatchObject({ status: "queued", size_bytes: 4096, provider: "staff-upload" });
  });

  test("global search finds it, bulk archive works and titles export contains it", async ({
    page,
  }) => {
    await signIn(page, admin);
    await page.goto(`/en/admin/search?q=${tag}`);
    await expect(page.getByRole("link", { name: new RegExp(`Up ${tag} Film`, "i") })).toBeVisible();
    await page.goto(`/en/admin/titles?q=${tag}`);
    await page.getByRole("checkbox").first().check();
    await page.getByLabel("For the selected titles").selectOption("archive");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByText(/1 title updated/)).toBeVisible();
    const res = await page.request.get("/api/admin/export?kind=titles");
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain(`up-${tag}`);
    expect((await page.request.get("/api/admin/export?kind=transactions")).status()).toBe(403);
  });

  test("a viewer cannot upload or export", async ({ page, request }) => {
    const v = await createAccount();
    try {
      await signIn(page, v);
      const r = await page.request.post("/api/admin/upload/start", {
        data: { title: "x", type: "film", filename: "a.mp4", contentType: "video/mp4", size: 10 },
        headers: { origin: new URL(page.url()).origin },
      });
      expect([401, 403]).toContain(r.status());
      expect((await page.request.get("/api/admin/export?kind=titles")).status()).toBe(403);
    } finally {
      await deleteAccount(v);
    }
    expect((await request.get("/api/admin/export?kind=titles")).status()).toBe(403);
  });
});
