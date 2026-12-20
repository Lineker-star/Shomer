import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, createUser, type TestUser } from "./helpers";

let a: TestUser;
let b: TestUser;
let planId = "";
let batchId = "";

const newTx = async (user: TestUser, kind = "subscription", meta: Record<string, unknown> = {}) => {
  const { data, error } = await admin
    .from("transactions")
    .insert({
      account_id: user.id,
      provider: "mock",
      idempotency_key: `t-${crypto.randomUUID()}`,
      kind,
      status: "pending",
      amount_minor: 2000,
      currency: "XAF",
      metadata: { plan_id: planId, days: 30, ...meta },
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
};

beforeAll(async () => {
  a = await createUser();
  b = await createUser();
  const { data } = await admin.from("plans").select("id").eq("code", "standard").single();
  planId = data!.id;
  const batch = await admin
    .from("voucher_batches")
    .insert({ name: "db-test", plan_id: planId, duration_days: 30, is_dev: true })
    .select("id")
    .single();
  batchId = batch.data!.id;
});
afterAll(async () => {
  await admin.from("voucher_batches").delete().eq("id", batchId);
  await cleanup();
});

describe("fulfil_transaction", () => {
  it("grants a subscription exactly once, even when called twice (duplicate webhooks)", async () => {
    const tx = await newTx(a);
    const first = await admin.rpc("fulfil_transaction", { p_tx: tx });
    const second = await admin.rpc("fulfil_transaction", { p_tx: tx });
    expect(first.data).toBe(true);
    expect(second.data).toBe(false);
    const subs = await admin
      .from("subscriptions")
      .select("id,current_period_end")
      .eq("account_id", a.id);
    expect(subs.data).toHaveLength(1);
  });

  it("extends the same plan instead of stacking a second subscription", async () => {
    const before = await admin
      .from("subscriptions")
      .select("current_period_end")
      .eq("account_id", a.id)
      .single();
    await admin.rpc("fulfil_transaction", { p_tx: await newTx(a) });
    const subs = await admin
      .from("subscriptions")
      .select("current_period_end")
      .eq("account_id", a.id);
    expect(subs.data).toHaveLength(1);
    const gained =
      new Date(subs.data![0]!.current_period_end).getTime() -
      new Date(before.data!.current_period_end).getTime();
    expect(Math.round(gained / 86_400_000)).toBe(30);
  });

  it("never fulfils a failed transaction", async () => {
    const tx = await newTx(b);
    expect((await admin.rpc("close_transaction", { p_tx: tx, p_status: "failed" })).data).toBe(
      true,
    );
    expect((await admin.rpc("fulfil_transaction", { p_tx: tx })).data).toBe(false);
    const subs = await admin.from("subscriptions").select("id").eq("account_id", b.id);
    expect(subs.data).toHaveLength(0);
  });

  it("still fulfils a late confirmation after the transaction expired", async () => {
    const tx = await newTx(b);
    await admin.rpc("close_transaction", { p_tx: tx, p_status: "expired" });
    expect((await admin.rpc("fulfil_transaction", { p_tx: tx })).data).toBe(true);
  });
});

describe("clients cannot run commerce functions or write money tables", () => {
  it("denies fulfil/redeem/grant/refund to signed-in users", async () => {
    const tx = await newTx(a);
    for (const call of [
      a.client.rpc("fulfil_transaction", { p_tx: tx }),
      a.client.rpc("redeem_voucher", { p_account: a.id, p_code_hash: "x" }),
      a.client.rpc("grant_subscription", {
        p_account: a.id,
        p_plan: planId,
        p_days: 9999,
        p_provider: "x",
        p_ref: "x",
      }),
      a.client.rpc("refund_transaction", { p_tx: tx, p_actor: a.id, p_reason: "because" }),
      a.client.rpc("billing_maintenance", { p_grace_days: 3 }),
    ]) {
      const { error } = await call;
      expect(error).not.toBeNull();
    }
  });
  it("lets a user read only their own transactions and never insert or update", async () => {
    const mine = await a.client.from("transactions").select("account_id");
    expect(mine.data!.every((r) => r.account_id === a.id)).toBe(true);
    const ins = await a.client.from("transactions").insert({
      account_id: a.id,
      provider: "mock",
      idempotency_key: "x",
      kind: "subscription",
      status: "succeeded",
      amount_minor: 0,
      currency: "XAF",
    });
    expect(ins.error).not.toBeNull();
    const upd = await a.client
      .from("subscriptions")
      .update({ current_period_end: "2099-01-01" })
      .eq("account_id", a.id);
    expect((upd.data ?? []).length).toBe(0);
  });
});

describe("vouchers", () => {
  const hash = `hash-${crypto.randomUUID()}`;
  it("redeems once and only once, and grants the plan", async () => {
    await admin.from("vouchers").insert({ batch_id: batchId, code_hash: hash });
    const ok = await admin.rpc("redeem_voucher", { p_account: b.id, p_code_hash: hash });
    expect(ok.error).toBeNull();
    const again = await admin.rpc("redeem_voucher", { p_account: a.id, p_code_hash: hash });
    expect(again.error?.message).toContain("VOUCHER_USED");
    const sub = await admin
      .from("subscriptions")
      .select("plan_id,status")
      .eq("account_id", b.id)
      .eq("plan_id", planId);
    expect(sub.data!.length).toBeGreaterThan(0);
  });
  it("rejects unknown and expired codes", async () => {
    expect(
      (await admin.rpc("redeem_voucher", { p_account: a.id, p_code_hash: "nope" })).error?.message,
    ).toContain("VOUCHER_INVALID");
    const exp = await admin
      .from("voucher_batches")
      .insert({
        name: "expired",
        plan_id: planId,
        duration_days: 5,
        expires_at: new Date(Date.now() - 86_400_000).toISOString(),
        is_dev: true,
      })
      .select("id")
      .single();
    const h = `hash-${crypto.randomUUID()}`;
    await admin.from("vouchers").insert({ batch_id: exp.data!.id, code_hash: h });
    expect(
      (await admin.rpc("redeem_voucher", { p_account: a.id, p_code_hash: h })).error?.message,
    ).toContain("VOUCHER_EXPIRED");
    await admin.from("voucher_batches").delete().eq("id", exp.data!.id);
  });
});

describe("refunds and maintenance", () => {
  it("refunds a subscription, revokes it and writes an audit row; needs a reason", async () => {
    const tx = await newTx(a);
    await admin.rpc("fulfil_transaction", { p_tx: tx });
    expect(
      (await admin.rpc("refund_transaction", { p_tx: tx, p_actor: a.id, p_reason: "" })).error
        ?.message,
    ).toContain("REASON_REQUIRED");
    expect(
      (
        await admin.rpc("refund_transaction", {
          p_tx: tx,
          p_actor: a.id,
          p_reason: "customer request",
        })
      ).data,
    ).toBe(true);
    expect(
      (
        await admin.rpc("refund_transaction", {
          p_tx: tx,
          p_actor: a.id,
          p_reason: "customer request",
        })
      ).data,
    ).toBe(false);
    const audit = await admin
      .from("admin_audit_logs")
      .select("action")
      .eq("entity_id", tx)
      .eq("action", "transaction.refunded");
    expect(audit.data).toHaveLength(1);
  });
  it("moves overdue subscriptions to grace then expired and sends each reminder once", async () => {
    const c = await createUser();
    const sub = await admin
      .from("subscriptions")
      .insert({
        account_id: c.id,
        plan_id: planId,
        status: "active",
        current_period_start: new Date(Date.now() - 27 * 86_400_000).toISOString(),
        current_period_end: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      })
      .select("id")
      .single();
    await admin.rpc("billing_maintenance", { p_grace_days: 3 });
    await admin.rpc("billing_maintenance", { p_grace_days: 3 });
    const n = await admin.from("notifications").select("payload").eq("account_id", c.id);
    expect(n.data).toHaveLength(1);
    expect((n.data![0]!.payload as { key: string }).key).toBe("renewal3d");

    await admin
      .from("subscriptions")
      .update({
        current_period_start: new Date(Date.now() - 40 * 86_400_000).toISOString(),
        current_period_end: new Date(Date.now() - 1 * 86_400_000).toISOString(),
      })
      .eq("id", sub.data!.id);
    await admin.rpc("billing_maintenance", { p_grace_days: 3 });
    expect(
      (await admin.from("subscriptions").select("status").eq("id", sub.data!.id).single()).data!
        .status,
    ).toBe("grace");
    await admin
      .from("subscriptions")
      .update({
        current_period_start: new Date(Date.now() - 50 * 86_400_000).toISOString(),
        current_period_end: new Date(Date.now() - 10 * 86_400_000).toISOString(),
      })
      .eq("id", sub.data!.id);
    await admin.rpc("billing_maintenance", { p_grace_days: 3 });
    expect(
      (await admin.from("subscriptions").select("status").eq("id", sub.data!.id).single()).data!
        .status,
    ).toBe("expired");
  });
});
