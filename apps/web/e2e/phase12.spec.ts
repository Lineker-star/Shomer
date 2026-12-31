import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

test.describe("phase 12: promo codes, gifts, group seats", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(120_000);
  let payer: TestAccount;
  let buyer: TestAccount;
  let friend: TestAccount;
  let owner: TestAccount;
  let member: TestAccount;
  let standard = "";
  let group = "";
  const promoCode = `E2E${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  let promoId = "";

  test.beforeAll(async () => {
    [payer, buyer, friend, owner, member] = [
      await createAccount(),
      await createAccount(),
      await createAccount(),
      await createAccount(),
      await createAccount(),
    ];
    const db = svc();
    standard = (await db.from("plans").select("id").eq("code", "standard").single()).data!.id;
    group = (await db.from("plans").select("id").eq("code", "group").single()).data!.id;
    const p = await db
      .from("promo_codes")
      .insert({ code: promoCode, percent_off: 25 })
      .select("id")
      .single();
    promoId = p.data!.id;
  });
  test.afterAll(async () => {
    const db = svc();
    await db.from("promo_codes").delete().eq("id", promoId);
    for (const x of [payer, buyer, friend, owner, member]) if (x) await deleteAccount(x);
  });

  const pay = async (page: Page, path: string) => {
    await page.goto(path);
    await page.getByLabel("Mobile money number").fill("+237670000001");
    await page.getByRole("button", { name: /^Pay / }).click();
    await expect(page).toHaveURL(/\/en\/checkout\/pending\//);
    await page.getByRole("button", { name: "Simulate successful payment" }).click();
    await expect(page.getByText("Payment confirmed")).toBeVisible();
  };

  test("a promo code lowers the price on the server, once per account", async ({ page }) => {
    await signIn(page, payer);
    await page.goto(`/en/checkout/${standard}?currency=XAF&interval=month`);
    await page.getByLabel("Promo code").fill(promoCode.toLowerCase());
    await page.getByRole("button", { name: "Apply code" }).click();
    await expect(page.getByText(/Promo applied/)).toBeVisible();
    await page.getByLabel("Mobile money number").fill("+237670000001");
    await page.getByRole("button", { name: /^Pay / }).click();
    await expect(page).toHaveURL(/\/en\/checkout\/pending\//);
    const txId = page.url().split("/").pop()!;
    const tx = await svc().from("transactions").select("amount_minor").eq("id", txId).single();
    expect(tx.data!.amount_minor).toBe(1500); // 2000 XAF minus 25 %
    await page.getByRole("button", { name: "Simulate successful payment" }).click();
    await expect(page.getByText("Payment confirmed")).toBeVisible();
    const row = await svc().from("promo_codes").select("redeemed_count").eq("id", promoId).single();
    expect(row.data!.redeemed_count).toBe(1);
    // The same account cannot reuse it.
    await page.goto(`/en/checkout/${standard}?currency=XAF&interval=month&promo=${promoCode}`);
    await expect(page.getByText("You have already used this promo code.")).toBeVisible();
  });

  test("a gift gives the payer a code, and the recipient gets the plan", async ({ page }) => {
    await signIn(page, buyer);
    await pay(page, `/en/checkout/${standard}?currency=XAF&interval=month&gift=1`);
    expect(
      (await svc().from("subscriptions").select("id").eq("account_id", buyer.id)).data,
    ).toHaveLength(0);
    await page.goto("/en/account/gifts");
    const code = (await page.locator("strong.font-mono").first().textContent())!.trim();
    expect(code).toMatch(/^SHMR-/);
    await page.context().clearCookies();
    await signIn(page, friend);
    await page.goto("/en/account/billing");
    await page.getByLabel("Voucher code").fill(code);
    await page.getByRole("button", { name: "Redeem" }).click();
    await expect(page.getByText("Gift redeemed. Enjoy!")).toBeVisible();
    expect(
      (await svc().from("subscriptions").select("status").eq("account_id", friend.id)).data![0]
        .status,
    ).toBe("active");
    // A used gift cannot be redeemed again.
    await page.getByLabel("Voucher code").fill(code);
    await page.getByRole("button", { name: "Redeem" }).click();
    await expect(page.getByText("This code has already been used.")).toBeVisible();
  });

  test("a group owner invites a member who then follows the owner's plan", async ({ page }) => {
    await svc().rpc("grant_subscription", {
      p_account: owner.id,
      p_plan: group,
      p_days: 30,
      p_provider: "test",
      p_ref: "e2e",
    });
    await signIn(page, owner);
    await page.goto("/en/account/group");
    await page.getByRole("button", { name: "Create an invite code" }).click();
    await expect(page.getByText("Invite code created.")).toBeVisible();
    const code = (await page.locator("span.font-mono").first().textContent())!.trim();
    expect(code).toMatch(/^GRP-/);
    await page.context().clearCookies();
    await signIn(page, member);
    await page.goto("/en/account/group");
    await page.getByLabel("Invite code").fill(code);
    await page.getByRole("button", { name: "Join", exact: true }).click();
    await expect(page.getByText("You joined the group.")).toBeVisible();
    const s = await svc()
      .from("subscriptions")
      .select("status,provider")
      .eq("account_id", member.id);
    expect(s.data).toEqual([{ status: "active", provider: "group" }]);
    // Reusing a taken code fails.
    await page.goto("/en/account/group");
    await page.getByLabel("Invite code").fill(code);
    await page.getByRole("button", { name: "Join", exact: true }).click();
    await expect(page.getByText("This invite code has already been used.")).toBeVisible();
  });
});

test.describe("phase 12: optional sign-in methods are off until the owner enables them", () => {
  test("Google and phone appear only when their flags are on", async ({ page }) => {
    test.setTimeout(90_000);
    const db = svc();
    const set = (key: string, value: boolean) =>
      db.from("app_config").update({ value }).eq("key", key);
    await page.goto("/en/sign-in");
    await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
    await expect(page.getByLabel("Phone number")).toHaveCount(0);
    try {
      await set("auth.google_enabled", true);
      await set("auth.phone_enabled", true);
      await page.goto("/en/sign-in");
      await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
      await expect(page.getByLabel("Phone number")).toBeVisible();
      await expect(page.getByRole("button", { name: "Send me a code" })).toBeVisible();
    } finally {
      await set("auth.google_enabled", false);
      await set("auth.phone_enabled", false);
    }
  });
});

test.describe("phase 12: printable voucher cards", () => {
  test("finance can generate printable cards; others cannot", async ({ page }) => {
    test.setTimeout(90_000);
    const staff = await createAccount();
    const plain = await createAccount();
    const db = svc();
    await db.from("user_roles").insert({ user_id: staff.id, role: "finance" });
    const plan = (await db.from("plans").select("id").eq("code", "standard").single()).data!.id;
    const form = {
      locale: "en",
      name: "E2E print",
      planId: plan,
      days: "30",
      count: "3",
      format: "print",
    };
    try {
      await signIn(page, staff);
      const r = await page.request.post("/api/admin/vouchers", {
        form,
        headers: { Origin: `http://localhost:${process.env.E2E_PORT ?? 3100}` },
      });
      expect(r.status()).toBe(200);
      expect(r.headers()["content-type"]).toContain("text/html");
      expect(r.headers()["cache-control"]).toContain("no-store");
      const html = await r.text();
      expect(html.match(/SHMR-[A-Z2-9]{4}-[A-Z2-9]{4}/g)).toHaveLength(3);
      await page.context().clearCookies();
      await signIn(page, plain);
      const denied = await page.request.post("/api/admin/vouchers", {
        form,
        headers: { Origin: `http://localhost:${process.env.E2E_PORT ?? 3100}` },
        maxRedirects: 0,
      });
      expect(denied.status()).not.toBe(200);
    } finally {
      await db.from("voucher_batches").delete().eq("name", "E2E print");
      await deleteAccount(staff);
      await deleteAccount(plain);
    }
  });
});
