import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";

const envFile = resolve(__dirname, "../.env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const hasAdmin = Boolean(url && service);

const admin = () =>
  createClient(url!, service!, { auth: { persistSession: false, autoRefreshToken: false } });

export interface TestAccount {
  id: string;
  email: string;
  password: string;
}

/** Test users are created pre-confirmed through the admin API (the real email flow is verified manually). */
export async function createAccount(): Promise<TestAccount> {
  const tag = Math.random().toString(36).slice(2, 10);
  const email = `e2e-${tag}@example.com`;
  const password = `Pw-${tag}-Aa1!x`;
  const { data, error } = await admin().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`could not create test user: ${error?.message}`);
  return { id: data.user.id, email, password };
}

export async function deleteAccount(a: TestAccount) {
  await admin().auth.admin.deleteUser(a.id);
}

export async function signIn(page: Page, a: TestAccount, locale = "en") {
  // A click before hydration posts a plain form and drops the fields, so retry the whole step a couple of times.
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.goto(`/${locale}/sign-in?mode=password`);
    await page.getByLabel("Email address").first().fill(a.email);
    await page.getByLabel("Password", { exact: true }).fill(a.password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    try {
      await expect(page).toHaveURL(new RegExp(`/${locale}/profiles`), { timeout: 10_000 });
      return;
    } catch (e) {
      if (attempt === 2) throw e;
    }
  }
}
