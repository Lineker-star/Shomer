import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const tag = Math.random().toString(36).slice(2, 8);

test.describe("CSV title import", () => {
  test.describe.configure({ mode: "serial" });
  let admin: TestAccount;
  test.beforeAll(async () => {
    admin = await createAccount();
    await svc().from("user_roles").insert({ user_id: admin.id, role: "content_admin" });
  });
  test.afterAll(async () => {
    await svc().from("titles").delete().like("slug", `csv-${tag}-%`);
    if (admin) await deleteAccount(admin);
  });

  const csv =
    "slug,type,title,locale,year,age_rating,free,tagline\n" +
    `csv-${tag}-a,film,Imported A,en,2024,all,yes,Hello\n` +
    `csv-${tag}-b,film,Imported B,en,1700,all,no,\n` +
    `Bad Slug,film,Nope,en,,all,no,\n`;

  test("checks the file without saving, then imports only the valid rows", async ({ page }) => {
    test.setTimeout(120_000);
    await signIn(page, admin);
    await page.goto("/en/admin/titles/import");
    await page.locator('input[type="file"]').setInputFiles({
      name: "titles.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv),
    });
    await page.getByRole("button", { name: "Check file" }).click();
    await expect(page.getByText("1 of 3 rows are valid. Nothing was saved.")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText("year must be 1900–2100")).toBeVisible();
    await expect(page.getByText(/slug must be lowercase/)).toBeVisible();
    expect(
      (await svc().from("titles").select("id").like("slug", `csv-${tag}-%`)).data,
    ).toHaveLength(0);

    await page.getByRole("button", { name: "Import valid rows" }).click();
    await expect(page.getByText(/1 titles created\. 0 failed\./)).toBeVisible({ timeout: 30_000 });
    const rows = (await svc().from("titles").select("slug,status").like("slug", `csv-${tag}-%`))
      .data!;
    expect(rows).toEqual([{ slug: `csv-${tag}-a`, status: "draft" }]);
  });

  test("a viewer cannot open the import page", async ({ page }) => {
    const v = await createAccount();
    try {
      await signIn(page, v);
      await page.goto("/en/admin/titles/import");
      await expect(page).toHaveURL(/\/admin\/forbidden/);
    } finally {
      await deleteAccount(v);
    }
  });
});

test.describe("partner statistics", () => {
  test.describe.configure({ mode: "serial" });
  let acc: TestAccount;
  let partnerId = "";
  test.beforeAll(async () => {
    acc = await createAccount();
    const db = svc();
    await db.from("user_roles").insert({ user_id: acc.id, role: "partner" });
    partnerId = (
      await db
        .from("partners")
        .insert({ account_id: acc.id, name: "Stats Studio" })
        .select("id")
        .single()
    ).data!.id;
    await db
      .from("app_config")
      .upsert({ key: "features.partner_portal", value: true, is_public: true });
  });
  test.afterAll(async () => {
    const db = svc();
    await db
      .from("app_config")
      .upsert({ key: "features.partner_portal", value: false, is_public: true });
    await db.from("titles").delete().eq("partner_id", partnerId);
    await db.from("partners").delete().eq("id", partnerId);
    await deleteAccount(acc);
  });

  test("shows only the partner's own figures and exports CSV", async ({ page }) => {
    const db = svc();
    const mine = await db
      .from("titles")
      .insert({
        slug: `stat-${tag}`,
        type: "film",
        original_title: `Stat Film ${tag}`,
        original_locale: "en",
        partner_id: partnerId,
      })
      .select("id")
      .single();
    expect(mine.error).toBeNull();
    await signIn(page, acc);
    await page.goto("/en/partner?days=7");
    await expect(page.getByRole("heading", { name: "Your titles at a glance" })).toBeVisible();
    await expect(page.getByText(`Stat Film ${tag}`)).toBeVisible();
    await expect(page.getByRole("img", { name: /Plays per day, last 7 days/ })).toBeVisible();
    const res = await page.request.get("/api/partner/stats?days=7");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/csv");
    const body = await res.text();
    expect(body).toContain(`stat-${tag}`);
    expect(body).not.toMatch(/csv-/);
  });

  test("anonymous visitors cannot download statistics", async ({ request }) => {
    const res = await request.get("/api/partner/stats", { maxRedirects: 0 });
    expect([302, 303, 307, 404]).toContain(res.status());
  });
});
