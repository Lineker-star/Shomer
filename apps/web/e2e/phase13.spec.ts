import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

test.describe("support tickets", () => {
  test.describe.configure({ mode: "serial" });
  let user: TestAccount;
  let agent: TestAccount;
  const subject = `E2E help ${Math.random().toString(36).slice(2, 8)}`;

  test.beforeAll(async () => {
    user = await createAccount();
    agent = await createAccount();
    await svc().from("user_roles").insert({ user_id: agent.id, role: "support_agent" });
  });
  test.afterAll(async () => {
    await svc().from("support_tickets").delete().eq("subject", subject);
    if (user) await deleteAccount(user);
    if (agent) await deleteAccount(agent);
  });

  test("customer opens a ticket, agent replies, customer sees the reply", async ({ browser }) => {
    test.setTimeout(180_000);
    const cu = await browser.newPage();
    await signIn(cu, user);
    await cu.goto("/en/account/support");
    await cu.getByLabel("Subject").fill(subject);
    await cu.getByLabel("How can we help?").fill("I cannot play any video on my phone.");
    await cu.getByRole("button", { name: "Send request" }).click();
    await expect(cu.getByText("Your request was sent.")).toBeVisible({ timeout: 30_000 });

    const ag = await browser.newPage();
    await signIn(ag, agent);
    await ag.goto("/en/admin/support");
    await ag.getByRole("link", { name: subject }).click();
    await ag.getByLabel("Reply to the customer").fill("Please update the app and try again.");
    await ag.getByRole("button", { name: "Send reply" }).click();
    await expect(ag.getByText("Reply sent.")).toBeVisible({ timeout: 30_000 });

    await cu.goto("/en/account/support");
    await cu.getByRole("link", { name: subject }).click();
    await expect(cu.getByText("Please update the app and try again.")).toBeVisible();
    await expect(cu.getByText("Shomerr support").first()).toBeVisible();
    await cu.close();
    await ag.close();
  });

  test("another customer cannot open that ticket", async ({ page }) => {
    const other = await createAccount();
    try {
      await signIn(page, other);
      const id = (await svc().from("support_tickets").select("id").eq("subject", subject).single())
        .data!.id;
      await page.goto(`/en/account/support?t=${id}`);
      await expect(page.getByText("Please update the app")).toHaveCount(0);
      await expect(page.getByText("I cannot play any video")).toHaveCount(0);
    } finally {
      await deleteAccount(other);
    }
  });
});

test("search with no result is logged anonymously", async ({ page }) => {
  const q = `zzqx${Math.random().toString(36).slice(2, 8)}`;
  await page.goto(`/en/search?q=${q}`);
  await expect(page.getByText(/No results|nothing/i).first()).toBeVisible();
  await expect(async () => {
    const { data } = await svc().from("search_misses").select("id").eq("query", q);
    expect(data?.length ?? 0).toBeGreaterThan(0);
  }).toPass({ timeout: 15_000 });
  await svc().from("search_misses").delete().eq("query", q);
});

test("admin dashboard shows overview figures", async ({ page }) => {
  const a = await createAccount();
  await svc().from("user_roles").insert({ user_id: a.id, role: "analyst" });
  try {
    await signIn(page, a);
    await page.goto("/en/admin");
    await expect(page.getByText("Active subscribers")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Searches with no result" })).toBeVisible();
  } finally {
    await deleteAccount(a);
  }
});
