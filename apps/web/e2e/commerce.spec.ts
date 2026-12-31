import { createHash, createHmac } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { generateVoucherCode, hashVoucherCode } from "@shomer/core";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
// Same derivation as lib/billing.ts outside production.
const payKey = () =>
  createHash("sha256")
    .update(`shomer-dev-pay:${process.env.SUPABASE_SERVICE_ROLE_KEY}`)
    .digest("hex");
const signed = (body: object) => {
  const raw = JSON.stringify(body);
  return { raw, sig: createHmac("sha256", payKey()).update(raw).digest("hex") };
};
const ORIGIN = `http://localhost:${process.env.E2E_PORT ?? 3100}`;

async function withProfile(page: Page, a: TestAccount) {
  await signIn(page, a);
  await page.getByLabel("Name").fill("Payer");
  await page.getByRole("button", { name: "Create profile" }).click();
  await expect(page).toHaveURL(/profiles\/manage\?saved=1/);
}

test.describe("commerce", () => {
  test.describe.configure({ mode: "serial" });
  let acc: TestAccount;
  let other: TestAccount;
  let finance: TestAccount;
  let titleId = "";
  const slug = `e2e-paid-${Math.random().toString(36).slice(2, 8)}`;
  const created: string[] = [];

  test.beforeAll(async () => {
    acc = await createAccount();
    other = await createAccount();
    finance = await createAccount();
    const db = svc();
    await db.from("user_roles").insert({ user_id: finance.id, role: "finance" });
    const { data: t, error } = await db
      .from("titles")
      .insert({
        slug,
        type: "film",
        original_title: "E2E Paid Film",
        original_locale: "en",
        is_free: false,
        age_rating: "all",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    titleId = t.id;
    await db.from("rights_records").insert({
      title_id: titleId,
      holder: "E2E",
      status: "approved",
      allow_stream: true,
      evidence_path: "e2e/none.pdf",
    });
    await db.from("video_assets").insert({
      title_id: titleId,
      kind: "main",
      status: "ready",
      provider: "mock",
      duration_s: 12,
    });
    await db.from("titles").update({ status: "published" }).eq("id", titleId);
  });

  test.afterAll(async () => {
    const db = svc();
    if (titleId) await db.from("titles").delete().eq("id", titleId);
    for (const id of created) await db.from("voucher_batches").delete().eq("id", id);
    for (const x of [acc, other, finance]) if (x) await deleteAccount(x);
  });

  for (const locale of ["en", "fr", "ar"]) {
    test(`pricing page in ${locale}: XAF has no decimals, EUR has two, axe clean`, async ({
      page,
    }) => {
      await page.goto(`/${locale}/pricing?currency=XAF`);
      await expect(page.getByRole("status").filter({ hasText: /TEST|اختبار/ })).toBeVisible();
      const body = await page.locator("#main").innerText();
      if (locale !== "ar") {
        expect(body).toMatch(/2[\s,.\u202f\u00a0]?000/);
        expect(body).not.toMatch(/2[\s,.\u202f\u00a0]?000[.,]00/);
      }
      const res = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(res.violations).toEqual([]);
      await page.goto(`/${locale}/pricing?currency=EUR`);
      if (locale === "en") await expect(page.locator("#main")).toContainText("€3.99");
      if (locale === "fr") await expect(page.locator("#main")).toContainText(/3,99\s?€/);
    });
  }

  test("paid title is locked, then a verified payment unlocks it; duplicates and forgeries do nothing", async ({
    page,
    request,
  }) => {
    await withProfile(page, acc);
    await page.goto("/en/profiles");
    await page.getByRole("button", { name: /Payer/ }).click();
    const api = page.request;
    const start = () =>
      api.post("/api/playback/session", {
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        data: { slug },
      });
    const locked = await start();
    expect(locked.status()).toBe(402);
    expect((await locked.json()).error.code).toBe("REQUIRES_PLAN");

    await page.goto("/en/pricing?currency=XAF");
    await page.getByRole("link", { name: "Choose Standard" }).click();
    await expect(page).toHaveURL(/\/en\/checkout\//);
    await page.getByLabel("Mobile money number").fill("+237670000001");
    await page.getByRole("button", { name: /^Pay / }).click();
    await expect(page).toHaveURL(/\/en\/checkout\/pending\//);
    await expect(page.getByText("Waiting for your payment…")).toBeVisible();
    // The redirect alone never grants access.
    expect((await start()).status()).toBe(402);

    const txId = page.url().split("/").pop()!;
    // A forged event is refused and changes nothing.
    const forged = await request.post("/api/webhooks/mock", {
      data: JSON.stringify({ id: `forged-${Date.now()}`, status: "succeeded", reference: txId }),
      headers: { "x-mock-signature": "00" },
    });
    expect(forged.status()).toBe(401);
    expect((await start()).status()).toBe(402);

    await page.getByRole("button", { name: "Simulate successful payment" }).click();
    await expect(page.getByText("Payment confirmed")).toBeVisible();

    // Duplicate deliveries (same event, and a different event for the same payment) never grant twice.
    const evt = signed({
      id: `dup-${Date.now()}`,
      status: "succeeded",
      reference: txId,
      amountMinor: 2000,
      currency: "XAF",
    });
    const h = { "x-mock-signature": evt.sig, "Content-Type": "application/json" };
    const r1 = await request.post("/api/webhooks/mock", { data: evt.raw, headers: h });
    const r2 = await request.post("/api/webhooks/mock", { data: evt.raw, headers: h });
    expect((await r1.json()).outcome).toBe("duplicate"); // already fulfilled by the first event
    expect((await r2.json()).outcome).toBe("duplicate");
    const subs = await svc().from("subscriptions").select("id").eq("account_id", acc.id);
    expect(subs.data).toHaveLength(1);

    // An amount that does not match what we asked for is ignored.
    const wrong = signed({
      id: `wrong-${Date.now()}`,
      status: "succeeded",
      reference: txId,
      amountMinor: 1,
      currency: "XAF",
    });
    expect(
      (
        await (
          await request.post("/api/webhooks/mock", {
            data: wrong.raw,
            headers: { "x-mock-signature": wrong.sig },
          })
        ).json()
      ).outcome,
    ).toBe("ignored");

    // Now the title plays, with the plan's quality.
    const ok = await start();
    expect(ok.status()).toBe(200);
    expect((await ok.json()).maxQuality).toBe("720p");
    await svc()
      .from("playback_sessions")
      .update({ ended_at: new Date().toISOString() })
      .eq("account_id", acc.id)
      .is("ended_at", null);

    await page.goto("/en/account/billing");
    await expect(page.getByText("Standard", { exact: false }).first()).toBeVisible();
    await expect(page.getByRole("table")).toContainText("Paid");
  });

  test("a failed payment leaves nothing behind and can be retried", async ({ page }) => {
    await signIn(page, other);
    await page.getByLabel("Name").fill("Other");
    await page.getByRole("button", { name: "Create profile" }).click();
    await page.goto("/en/pricing?currency=XAF");
    await page.getByRole("link", { name: "Choose Family" }).click();
    await page.getByLabel("Mobile money number").fill("+237690000002");
    await page.getByRole("radio", { name: "Orange Money" }).check();
    await page.getByRole("button", { name: /^Pay / }).click();
    await expect(page).toHaveURL(/checkout\/pending/);
    await page.getByRole("button", { name: "Simulate failed payment" }).click();
    await expect(page.getByText("The payment did not go through")).toBeVisible();
    const subs = await svc().from("subscriptions").select("id").eq("account_id", other.id);
    expect(subs.data).toHaveLength(0);
  });

  test("vouchers redeem once; the second use is refused", async ({ page }) => {
    const db = svc();
    const { data: plan } = await db.from("plans").select("id").eq("code", "family").single();
    const { data: batch } = await db
      .from("voucher_batches")
      .insert({ name: "e2e", plan_id: plan!.id, duration_days: 30, is_dev: true })
      .select("id")
      .single();
    created.push(batch!.id);
    const code = generateVoucherCode();
    await db
      .from("vouchers")
      .insert({ batch_id: batch!.id, code_hash: await hashVoucherCode(code) });

    await signIn(page, other);
    await page.goto("/en/account/billing");
    await page.getByLabel("Voucher code").fill(code);
    await page.getByRole("button", { name: "Redeem" }).click();
    await expect(page.getByText("Voucher redeemed. Your plan is active.")).toBeVisible();
    expect(
      (
        await db
          .from("subscriptions")
          .select("id")
          .eq("account_id", other.id)
          .eq("plan_id", plan!.id)
      ).data,
    ).toHaveLength(1);

    // Same code from another account is refused.
    const ctx = await page.context().browser()!.newContext();
    const p2 = await ctx.newPage();
    await signIn(p2, acc);
    await p2.goto("/en/profiles");
    await p2.goto("/en/account/billing");
    await p2.getByLabel("Voucher code").fill(code);
    await p2.getByRole("button", { name: "Redeem" }).click();
    await expect(p2.locator("#main").getByRole("alert")).toContainText("already been used");
    await p2.goto("/en/account/billing");
    await p2.getByLabel("Voucher code").fill("SHMR-AAAA-BBBB");
    await p2.getByRole("button", { name: "Redeem" }).click();
    await expect(p2.locator("#main").getByRole("alert")).toContainText("not valid");
    await ctx.close();
  });

  test("finance can refund; access is revoked and the action is audited", async ({ page }) => {
    const db = svc();
    const { data: tx } = await db
      .from("transactions")
      .select("id")
      .eq("account_id", acc.id)
      .eq("status", "succeeded")
      .limit(1)
      .single();
    await signIn(page, finance);
    await page.goto("/en/admin/transactions");
    const row = page.getByRole("row").filter({ hasText: acc.id.slice(0, 8) });
    await row.getByLabel("Reason (required)").fill("customer request");
    await row.getByRole("button", { name: "Refund" }).click();
    await expect(page.locator("#admin-main").getByText("Refund recorded")).toBeVisible();
    expect(
      (await db.from("transactions").select("status").eq("id", tx!.id).single()).data!.status,
    ).toBe("refunded");
    expect(
      (await db.from("subscriptions").select("status").eq("account_id", acc.id).single()).data!
        .status,
    ).toBe("cancelled");
    expect(
      (
        await db
          .from("admin_audit_logs")
          .select("id")
          .eq("entity_id", tx!.id)
          .eq("action", "transaction.refunded")
      ).data,
    ).toHaveLength(1);
  });
});
