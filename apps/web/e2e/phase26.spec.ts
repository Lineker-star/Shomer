import { AxeBuilder } from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

test("viewing activity lists a watched title and can hide it", async ({ page }) => {
  test.setTimeout(180_000);
  const acc: TestAccount = await createAccount();
  const svc = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
  try {
    await signIn(page, acc);
    await page.getByLabel("Name").fill("Viewer");
    await page.getByRole("button", { name: "Create profile" }).click();
    await expect(page).toHaveURL(/profiles\/manage\?saved=1/);
    await page.goto("/en/history");
    await expect(page.getByText("Nothing watched yet.")).toBeVisible();

    const { data: prof } = await svc
      .from("viewer_profiles")
      .select("id")
      .eq("account_id", acc.id)
      .single();
    const { data: title } = await svc
      .from("titles")
      .select("id,original_title")
      .eq("slug", "demo-harvest-of-grace")
      .single();
    await svc
      .from("watch_history")
      .insert({ profile_id: prof!.id, title_id: title!.id, seconds_watched: 600 });

    await page.goto("/en/history");
    await expect(page.getByRole("link", { name: title!.original_title })).toBeVisible();
    await expect(page.getByText("10 min")).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Hide" }).click();
    await expect(page.getByText("Nothing watched yet.")).toBeVisible();
  } finally {
    await deleteAccount(acc);
  }
});
