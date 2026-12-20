import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

test.describe("partner portal", () => {
  test.describe.configure({ mode: "serial" });
  let acc: TestAccount;
  let partnerId = "";

  test.beforeAll(async () => {
    acc = await createAccount();
    const db = svc();
    await db.from("user_roles").insert({ user_id: acc.id, role: "partner" });
    const p = await db
      .from("partners")
      .insert({ account_id: acc.id, name: "E2E Studio" })
      .select("id")
      .single();
    partnerId = p.data!.id;
    await db
      .from("app_config")
      .upsert({ key: "features.partner_portal", value: true, is_public: true });
  });
  test.afterAll(async () => {
    const db = svc();
    await db
      .from("app_config")
      .upsert({ key: "features.partner_portal", value: false, is_public: true });
    await db.from("partners").delete().eq("id", partnerId);
    await deleteAccount(acc);
  });

  test("partner submits a title, staff asks for changes, partner sees the note", async ({
    page,
  }) => {
    await signIn(page, acc);
    await page.goto("/en/partner/new");
    await page.getByLabel("Title", { exact: true }).fill("E2E Partner Film");
    await page.getByLabel("Rights holder").fill("E2E Studio");
    await page.getByRole("button", { name: "Submit for review" }).click();
    await expect(page.getByText("Submitted for review.")).toBeVisible();
    // Submitted: no longer editable.
    await expect(page.getByText(/cannot be edited/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Save draft" })).toHaveCount(0);

    const db = svc();
    const sub = await db
      .from("partner_submissions")
      .update({ status: "changes_requested", review_note: "Please add the licence letter" })
      .eq("partner_id", partnerId)
      .select("id")
      .single();
    await page.goto(`/en/partner/${sub.data!.id}`);
    await expect(page.getByText("Please add the licence letter")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save draft" })).toBeVisible();
    await page.goto("/en/partner");
    await expect(page.getByRole("link", { name: /E2E Partner Film/ })).toBeVisible();
  });

  test("portal is hidden when the flag is off", async ({ page }) => {
    await svc()
      .from("app_config")
      .upsert({ key: "features.partner_portal", value: false, is_public: true });
    await signIn(page, acc);
    const res = await page.goto("/en/partner");
    expect(res?.status()).toBe(404);
  });
});
