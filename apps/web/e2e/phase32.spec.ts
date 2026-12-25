import { createHash } from "node:crypto";
import { AxeBuilder } from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { hasAdmin } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
const secret = () =>
  process.env.PLAYBACK_JWT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "dev-only-secret";
const hash = (email: string, code: string) =>
  createHash("sha256").update(`${secret()}:login:${email}:${code}`).digest("hex");

test("a new visitor signs up with email and password, confirms with an emailed code, and is signed in", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const email = `delivered+e2e${Date.now()}@resend.dev`;
  const db = svc();
  try {
    await page.goto("/en/sign-up");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("Correct-horse-9");
    await page.getByRole("button", { name: "Validate" }).click();
    await expect(page).toHaveURL(/sign-in\?code=/);
    await expect(page.getByText(/We sent a 6-digit code/)).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    // The real email was sent through Resend; replace the stored code with a known one to continue.
    await db
      .from("login_email_codes")
      .update({ code_hash: hash(email, "123456") })
      .eq("email", email)
      .is("used_at", null);

    await page.getByLabel("6-digit code").fill("000000");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.locator("#main").getByRole("alert")).toContainText("That code is not right");

    await page.getByLabel("6-digit code").fill("123456");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/en\/profiles/);

    await page.goto("/en/account");
    await expect(page.getByText(email)).toBeVisible();

    // The password chosen at sign-up also works for later sign-ins.
    await page.context().clearCookies();
    await page.goto("/en/sign-in?mode=password");
    await page.getByLabel("Email address").first().fill(email);
    await page.getByLabel("Password", { exact: true }).fill("Correct-horse-9");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/profiles/);
  } finally {
    const { data } = await db.auth.admin.listUsers({ perPage: 200 });
    const u = data?.users.find((x) => x.email === email);
    if (u) await db.auth.admin.deleteUser(u.id);
    await db.from("login_email_codes").delete().eq("email", email);
  }
});
