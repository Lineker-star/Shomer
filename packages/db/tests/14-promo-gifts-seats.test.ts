import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createUser, rand, type TestUser } from "./helpers";

let owner: TestUser;
let buyer: TestUser;
let friend: TestUser;
let m1: TestUser;
let m2: TestUser;
let stranger: TestUser;
let finance: TestUser;
let planId = "";
let groupPlan = "";
const promoIds: string[] = [];
const giftIds: string[] = [];
const txIds: string[] = [];

beforeAll(async () => {
  [owner, buyer, friend, m1, m2, stranger, finance] = [
    await createUser(),
    await createUser(),
    await createUser(),
    await createUser(),
    await createUser(),
    await createUser(),
    await createUser(["finance"]),
  ];
  planId = (await admin.from("plans").select("id").eq("code", "standard").single()).data!.id;
  groupPlan = (await admin.from("plans").select("id").eq("code", "group").single()).data!.id;
});
afterAll(async () => {
  await admin.from("promo_codes").delete().in("id", promoIds);
  await admin.from("gifts").delete().in("id", giftIds);
  await admin
    .from("subscriptions")
    .delete()
    .in("account_id", [owner.id, buyer.id, friend.id, m1.id, m2.id]);
  await admin.from("transactions").delete().in("id", txIds);
  await cleanup();
});

const promo = async (extra: Record<string, unknown>) => {
  const code = `T${rand(4).toUpperCase()}`;
  const r = await admin
    .from("promo_codes")
    .insert({ code, ...extra })
    .select("id")
    .single();
  expect(r.error).toBeNull();
  promoIds.push(r.data!.id);
  return { code, id: r.data!.id as string };
};
const quote = (code: string, account: string, amount = 2000) =>
  admin.rpc("quote_promo", {
    p_code: code,
    p_account: account,
    p_plan: planId,
    p_currency: "XAF",
    p_amount: amount,
  });
const pendingTx = async (account: string, metadata: Record<string, unknown>) => {
  const r = await admin
    .from("transactions")
    .insert({
      account_id: account,
      provider: "mock",
      idempotency_key: `t:${rand(8)}`,
      kind: "subscription",
      status: "pending",
      amount_minor: 1000,
      currency: "XAF",
      metadata: metadata as never,
    })
    .select("id")
    .single();
  txIds.push(r.data!.id);
  return r.data!.id as string;
};

describe("promo codes", () => {
  it("quotes percent and fixed discounts and rejects bad ones", async () => {
    const p = await promo({ percent_off: 25 });
    const q = await quote(p.code.toLowerCase(), buyer.id);
    expect(q.error).toBeNull();
    expect(q.data![0].discount_minor).toBe(500);
    const f = await promo({ amount_off_minor: 300, currency: "XAF" });
    expect((await quote(f.code, buyer.id)).data![0].discount_minor).toBe(300);
    expect((await quote(f.code, buyer.id, 300)).error?.message).toBe("PROMO_NOT_APPLICABLE");
    const eur = await promo({ amount_off_minor: 100, currency: "EUR" });
    expect((await quote(eur.code, buyer.id)).error?.message).toBe("PROMO_NOT_APPLICABLE");
    expect((await quote("NOPE", buyer.id)).error?.message).toBe("PROMO_INVALID");
    const old = await promo({
      percent_off: 10,
      expires_at: new Date(Date.now() - 3_600_000).toISOString(),
    });
    expect((await quote(old.code, buyer.id)).error?.message).toBe("PROMO_EXPIRED");
    const other = await promo({ percent_off: 10, plan_id: groupPlan });
    expect((await quote(other.code, buyer.id)).error?.message).toBe("PROMO_NOT_APPLICABLE");
    const off = await promo({ percent_off: 10, is_active: false });
    expect((await quote(off.code, buyer.id)).error?.message).toBe("PROMO_INVALID");
  });
  it("cannot make a free or 100% code", async () => {
    expect(
      (await admin.from("promo_codes").insert({ code: "FREE100", percent_off: 100 })).error,
    ).not.toBeNull();
    expect(
      (
        await admin
          .from("promo_codes")
          .insert({ code: "BOTH", percent_off: 10, amount_off_minor: 5, currency: "XAF" })
      ).error,
    ).not.toBeNull();
  });
  it("is recorded once on fulfilment and respects the redemption cap", async () => {
    const p = await promo({ percent_off: 50, max_redemptions: 1 });
    const tx = await pendingTx(buyer.id, {
      plan_id: planId,
      days: 30,
      promo_id: p.id,
      discount_minor: 1000,
    });
    expect((await admin.rpc("fulfil_transaction", { p_tx: tx })).data).toBe(true);
    expect((await admin.rpc("fulfil_transaction", { p_tx: tx })).data).toBe(false);
    const row = (await admin.from("promo_codes").select("redeemed_count").eq("id", p.id).single())
      .data!;
    expect(row.redeemed_count).toBe(1);
    expect((await quote(p.code, buyer.id)).error?.message).toBe("PROMO_EXHAUSTED");
    expect((await quote(p.code, friend.id)).error?.message).toBe("PROMO_EXHAUSTED");
    const again = await promo({ percent_off: 50 });
    const tx2 = await pendingTx(buyer.id, {
      plan_id: planId,
      days: 30,
      promo_id: again.id,
      discount_minor: 1,
    });
    await admin.rpc("fulfil_transaction", { p_tx: tx2 });
    expect((await quote(again.code, buyer.id)).error?.message).toBe("PROMO_USED");
    expect((await quote(again.code, friend.id)).error).toBeNull();
  });
  it("is staff-only for reading and writing", async () => {
    expect((await buyer.client.from("promo_codes").select("id")).data).toHaveLength(0);
    expect((await anon().from("promo_codes").select("id")).data ?? []).toHaveLength(0);
    expect(
      (await buyer.client.from("promo_codes").insert({ code: "HACK", percent_off: 90 })).error,
    ).not.toBeNull();
    expect((await finance.client.from("promo_codes").select("id")).data!.length).toBeGreaterThan(0);
    expect(
      (
        await buyer.client.rpc("quote_promo", {
          p_code: "x",
          p_account: buyer.id,
          p_plan: planId,
          p_currency: "XAF",
          p_amount: 1,
        })
      ).error,
    ).not.toBeNull();
    expect((await buyer.client.from("promo_redemptions").select("id")).data).toHaveLength(0);
  });
});

describe("gifts", () => {
  const mkGift = async () => {
    const code = `GIFT${rand(6).toUpperCase()}`;
    const g = await admin
      .from("gifts")
      .insert({ purchaser_id: buyer.id, plan_id: planId, days: 30, code })
      .select("id")
      .single();
    giftIds.push(g.data!.id);
    return { code, id: g.data!.id as string };
  };
  it("is useless until paid, then redeemable exactly once by someone else", async () => {
    const g = await mkGift();
    expect(
      (await admin.rpc("redeem_gift", { p_account: friend.id, p_code: g.code })).error?.message,
    ).toBe("GIFT_INVALID");
    const before = (await admin.from("subscriptions").select("id").eq("account_id", buyer.id)).data!
      .length;
    const tx = await pendingTx(buyer.id, { plan_id: planId, days: 30, gift_id: g.id });
    await admin.rpc("fulfil_transaction", { p_tx: tx });
    expect((await admin.from("gifts").select("status").eq("id", g.id).single()).data!.status).toBe(
      "paid",
    );
    // The payer got nothing.
    expect(
      (await admin.from("subscriptions").select("id").eq("account_id", buyer.id)).data,
    ).toHaveLength(before);
    const r = await admin.rpc("redeem_gift", {
      p_account: friend.id,
      p_code: g.code.toLowerCase(),
    });
    expect(r.error).toBeNull();
    expect(
      (await admin.from("subscriptions").select("status").eq("account_id", friend.id)).data![0]
        .status,
    ).toBe("active");
    expect(
      (await admin.rpc("redeem_gift", { p_account: stranger.id, p_code: g.code })).error?.message,
    ).toBe("GIFT_USED");
  });
  it("is void and the recipient loses access when the payment is refunded", async () => {
    const g = await mkGift();
    const tx = await pendingTx(buyer.id, { plan_id: planId, days: 30, gift_id: g.id });
    await admin.rpc("fulfil_transaction", { p_tx: tx });
    await admin.rpc("redeem_gift", { p_account: stranger.id, p_code: g.code });
    expect(
      (
        await admin.rpc("refund_transaction", {
          p_tx: tx,
          p_actor: finance.id,
          p_reason: "customer request",
        })
      ).data,
    ).toBe(true);
    expect((await admin.from("gifts").select("status").eq("id", g.id).single()).data!.status).toBe(
      "void",
    );
    const s = (await admin.from("subscriptions").select("status").eq("account_id", stranger.id))
      .data!;
    expect(s.every((x) => x.status === "cancelled")).toBe(true);
  });
  it("shows the code to the purchaser only", async () => {
    const g = await mkGift();
    expect((await buyer.client.from("gifts").select("code").eq("id", g.id)).data).toHaveLength(1);
    expect((await friend.client.from("gifts").select("code").eq("id", g.id)).data).toHaveLength(0);
    expect((await anon().from("gifts").select("code")).data ?? []).toHaveLength(0);
    expect(
      (await buyer.client.from("gifts").update({ status: "paid" }).eq("id", g.id)).error,
    ).not.toBeNull();
    expect(
      (
        await buyer.client
          .from("gifts")
          .insert({ plan_id: planId, days: 30, code: "FREEFREE", status: "paid" })
      ).error,
    ).not.toBeNull();
  });
});

describe("group seats", () => {
  it("needs a group plan, enforces the seat cap, and members follow the owner", async () => {
    expect((await admin.rpc("create_group_seat", { p_owner: owner.id })).error?.message).toBe(
      "NO_GROUP_PLAN",
    );
    await admin.from("plans").update({ seats: 2 }).eq("id", groupPlan);
    try {
      await admin.rpc("grant_subscription", {
        p_account: owner.id,
        p_plan: groupPlan,
        p_days: 30,
        p_provider: "test",
        p_ref: rand(),
      });
      const c1 = (await admin.rpc("create_group_seat", { p_owner: owner.id })).data as string;
      const c2 = (await admin.rpc("create_group_seat", { p_owner: owner.id })).data as string;
      expect(c1).toMatch(/^GRP-[0-9A-F]{16}$/);
      expect((await admin.rpc("create_group_seat", { p_owner: owner.id })).error?.message).toBe(
        "SEAT_LIMIT",
      );
      expect(
        (await admin.rpc("claim_group_seat", { p_account: owner.id, p_code: c1 })).error?.message,
      ).toBe("SEAT_OWN");
      expect(
        (await admin.rpc("claim_group_seat", { p_account: m1.id, p_code: "GRP-NOPE" })).error
          ?.message,
      ).toBe("SEAT_INVALID");
      expect(
        (await admin.rpc("claim_group_seat", { p_account: m1.id, p_code: c1 })).error,
      ).toBeNull();
      expect(
        (await admin.rpc("claim_group_seat", { p_account: m2.id, p_code: c1 })).error?.message,
      ).toBe("SEAT_TAKEN");
      expect(
        (await admin.rpc("claim_group_seat", { p_account: m1.id, p_code: c2 })).error?.message,
      ).toBe("SEAT_ALREADY_MEMBER");
      const ms = (
        await admin.from("subscriptions").select("status,plan_id,provider").eq("account_id", m1.id)
      ).data!;
      expect(ms).toEqual([{ status: "active", plan_id: groupPlan, provider: "group" }]);
      // Visibility: owner and member see the seat, nobody else.
      expect((await owner.client.from("group_seats").select("id")).data).toHaveLength(2);
      expect((await m1.client.from("group_seats").select("id")).data).toHaveLength(1);
      expect((await stranger.client.from("group_seats").select("id")).data).toHaveLength(0);
      // Owner extends: the member follows.
      await admin.rpc("grant_subscription", {
        p_account: owner.id,
        p_plan: groupPlan,
        p_days: 30,
        p_provider: "test",
        p_ref: rand(),
      });
      await admin.rpc("sync_group_seats");
      const o = (
        await admin
          .from("subscriptions")
          .select("current_period_end")
          .eq("account_id", owner.id)
          .single()
      ).data!;
      const m = (
        await admin
          .from("subscriptions")
          .select("current_period_end")
          .eq("account_id", m1.id)
          .single()
      ).data!;
      expect(new Date(m.current_period_end).getTime()).toBe(
        new Date(o.current_period_end).getTime(),
      );
      // Revoking cuts the member off and frees the seat count? (revoked seats do not count against the cap).
      const seat = (await admin.from("group_seats").select("id").eq("member_id", m1.id).single())
        .data!;
      expect(
        (await admin.rpc("revoke_group_seat", { p_owner: stranger.id, p_seat: seat.id })).data,
      ).toBe(false);
      expect(
        (await admin.rpc("revoke_group_seat", { p_owner: owner.id, p_seat: seat.id })).data,
      ).toBe(true);
      expect(
        (await admin.from("subscriptions").select("status").eq("account_id", m1.id).single()).data!
          .status,
      ).toBe("cancelled");
      expect((await admin.rpc("create_group_seat", { p_owner: owner.id })).error).toBeNull();
      // When the owner's plan ends, remaining members are cut off by the sync.
      const m2c = (await admin.rpc("claim_group_seat", { p_account: m2.id, p_code: c2 })).error;
      expect(m2c).toBeNull();
      await admin.from("subscriptions").update({ status: "cancelled" }).eq("account_id", owner.id);
      await admin.rpc("sync_group_seats");
      expect(
        (await admin.from("subscriptions").select("status").eq("account_id", m2.id).single()).data!
          .status,
      ).toBe("cancelled");
    } finally {
      await admin.from("plans").update({ seats: 10 }).eq("id", groupPlan);
    }
  });
  it("cannot be written by users", async () => {
    expect(
      (await owner.client.from("group_seats").insert({ owner_id: owner.id, invite_code: "GRP-X" }))
        .error,
    ).not.toBeNull();
    expect(
      (await owner.client.rpc("create_group_seat", { p_owner: owner.id })).error,
    ).not.toBeNull();
    expect((await anon().from("group_seats").select("id")).data ?? []).toHaveLength(0);
  });
});
