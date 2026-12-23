import { AxeBuilder } from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });

test.describe("admin reports", () => {
  let analyst: TestAccount;
  let nobody: TestAccount;
  test.beforeAll(async () => {
    analyst = await createAccount();
    nobody = await createAccount();
    await svc().from("user_roles").insert({ user_id: analyst.id, role: "analyst" });
  });
  test.afterAll(async () => {
    await deleteAccount(analyst);
    await deleteAccount(nobody);
  });

  test("an analyst sees the reports, switches period and has no accessibility violations", async ({
    page,
  }) => {
    await signIn(page, analyst);
    await page.goto("/en/admin/reports");
    await expect(page.getByRole("heading", { name: "Reports", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Most played titles" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Retention by sign-up week" })).toBeVisible();
    await page.getByRole("link", { name: "Last 90 days" }).click();
    await expect(page).toHaveURL(/days=90/);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    const csv = await page.request.get("/api/admin/export?kind=revenue&days=30");
    expect(csv.status()).toBe(200);
    expect(await csv.text()).toContain("day,currency,amount_minor,payments");
  });

  test("a viewer without a role is refused", async ({ page }) => {
    await signIn(page, nobody);
    await page.goto("/en/admin/reports");
    await expect(page).toHaveURL(/\/en\/admin\/forbidden/);
  });
});
