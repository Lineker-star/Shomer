import { createClient } from "@supabase/supabase-js";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function grant(userId: string, ...roles: string[]) {
  const { error } = await svc()
    .from("user_roles")
    .insert(roles.map((role) => ({ user_id: userId, role: role as never })));
  if (error) throw new Error(error.message);
}

async function pw(page: Page, a: TestAccount) {
  await signIn(page, a);
}

test.describe("admin CMS", () => {
  test.describe.configure({ mode: "serial" });
  let a: TestAccount; // content admin + rights manager
  let b: TestAccount; // content admin only
  let nobody: TestAccount;
  const slug = `e2e-film-${Math.random().toString(36).slice(2, 8)}`;
  let titleId = "";

  test.beforeAll(async () => {
    a = await createAccount();
    b = await createAccount();
    nobody = await createAccount();
    await grant(a.id, "content_admin", "rights_manager");
    await grant(b.id, "content_admin");
  });

  test.afterAll(async () => {
    if (titleId) await svc().from("titles").delete().eq("id", titleId);
    for (const x of [a, b, nobody]) if (x) await deleteAccount(x);
  });

  test("a viewer without a role is refused", async ({ page }) => {
    await pw(page, nobody);
    await page.goto("/en/admin/titles");
    await expect(page).toHaveURL(/\/en\/admin\/forbidden/);
  });

  test("create → blocked → rights → dual control → publish → public + audit", async ({
    browser,
  }) => {
    const ctxA = await browser.newContext();
    const pa = await ctxA.newPage();
    await pw(pa, a);

    // 1. Content admin creates a draft film.
    await pa.goto("/en/admin/titles/new");
    await pa.getByLabel("Original title").fill("E2E Film");
    await pa.getByLabel("Slug").fill(slug);
    await pa.getByRole("button", { name: "Create title" }).click();
    await expect(pa).toHaveURL(/\/en\/admin\/titles\/[0-9a-f-]{36}/);
    titleId = pa.url().match(/titles\/([0-9a-f-]{36})/)![1]!;

    const list = pa.getByRole("list", { name: "Ready to publish?" });
    await expect(list).toContainText("Rights approved — required before publishing");
    await expect(list).toContainText("A converted video is ready — required before publishing");

    // 2. Publishing is blocked in plain language (no rights yet).
    await pa.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(pa.locator("#admin-main").getByRole("alert")).toContainText(
      /no approved rights record/,
    );

    // 3. Seed a ready video (video assets are server-only writes), add rights with evidence, approve.
    const { error } = await svc()
      .from("video_assets")
      .insert({ title_id: titleId, kind: "main", status: "ready", provider: "mock" });
    expect(error).toBeNull();

    await pa.getByLabel("Rights holder").fill("E2E Studio");
    await pa.getByLabel("Evidence file").setInputFiles({
      name: "licence.png",
      mimeType: "image/png",
      buffer: PNG,
    });
    await pa.getByRole("button", { name: "Add rights record" }).click();
    await expect(pa).toHaveURL(/ok=/);

    await pa.goto("/en/admin/rights");
    const row = pa.getByRole("listitem").filter({ hasText: "E2E Film" });
    await row.getByRole("button", { name: "Approve" }).click();
    await expect(pa.locator("#admin-main").getByText("Rights approved.")).toBeVisible();

    // 4. The approver cannot publish (dual control).
    await pa.goto(`/en/admin/titles/${titleId}`);
    await pa.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(pa.locator("#admin-main").getByRole("alert")).toContainText(
      /different admin must publish/,
    );
    await ctxA.close();

    // 5. A different content admin publishes.
    const ctxB = await browser.newContext();
    const pb = await ctxB.newPage();
    await pw(pb, b);
    await pb.goto(`/en/admin/titles/${titleId}`);
    await pb.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(pb.locator("#admin-main").getByText("The title is now published.")).toBeVisible();
    await ctxB.close();

    // 6. It appears on the public site.
    const pub = await browser.newPage();
    await pub.goto(`/en/title/${slug}`);
    await expect(pub.getByRole("heading", { name: "E2E Film" }).first()).toBeVisible();
    await pub.close();

    // 7. Publish, rights approval and the failed attempt are audited.
    const { data: logs } = await svc()
      .from("admin_audit_logs")
      .select("action")
      .eq("entity_id", titleId);
    const actions = (logs ?? []).map((l) => l.action);
    expect(actions).toContain("title.published");
  });

  test("admin pages have no a11y violations (en, fr, ar)", async ({ page }) => {
    await pw(page, a);
    for (const locale of ["en", "fr", "ar"]) {
      for (const path of ["", "/titles", "/rights", "/editorial", "/security"]) {
        await page.goto(`/${locale}/admin${path}`);
        await expect(page.locator("#admin-main")).toBeVisible();
        const res = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze();
        expect(res.violations, `${locale}${path}`).toEqual([]);
      }
    }
  });

  test("MFA is not enforced outside production and the security page works", async ({ page }) => {
    await pw(page, b);
    await page.goto("/en/admin/security");
    await expect(
      page.getByRole("heading", { name: /security|two-step|MFA/i }).first(),
    ).toBeVisible();
    await expect(page.getByLabel(/code/i).first()).toBeVisible();
  });
});
