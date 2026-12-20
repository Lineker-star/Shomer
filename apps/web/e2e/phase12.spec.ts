import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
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

  const pay = async (page: import("@playwright/test").Page, path: string) => {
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
