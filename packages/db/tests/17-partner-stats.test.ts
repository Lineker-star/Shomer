import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, createUser, type TestUser } from "./helpers";

let owner: TestUser;
let stranger: TestUser;
let partnerId = "";

beforeAll(async () => {
  [owner, stranger] = [await createUser(["partner"]), await createUser(["partner"])];
  partnerId = (
    await admin
      .from("partners")
      .insert({ account_id: owner.id, name: "Stats test" })
      .select("id")
      .single()
  ).data!.id;
});
afterAll(async () => {
  await admin.from("partners").delete().eq("id", partnerId);
  await cleanup();
});

describe("partner statistics functions", () => {
  it("the owner gets one row per day, clamped to 365 days", async () => {
    const r = await owner.client.rpc("partner_stats_daily", { p_partner: partnerId, p_days: 7 });
    expect(r.error).toBeNull();
    expect(r.data).toHaveLength(7);
    const big = await owner.client.rpc("partner_stats_daily", {
      p_partner: partnerId,
      p_days: 9999,
    });
    expect(big.data).toHaveLength(365);
  });
  it("another partner is refused for both functions", async () => {
    expect(
      (await stranger.client.rpc("partner_stats_daily", { p_partner: partnerId, p_days: 7 })).error,
    ).not.toBeNull();
    expect(
      (await stranger.client.rpc("partner_stats_titles", { p_partner: partnerId, p_days: 7 }))
        .error,
    ).not.toBeNull();
  });
  it("lists only the partner's own titles", async () => {
    const r = await owner.client.rpc("partner_stats_titles", { p_partner: partnerId, p_days: 30 });
    expect(r.error).toBeNull();
    expect(r.data).toEqual([]);
  });
});

describe("admin_daily and staff uploads", () => {
  it("is staff-only and returns one row per day", async () => {
    expect((await stranger.client.rpc("admin_daily", { p_days: 5 })).error).not.toBeNull();
    const staff = await createUser(["analyst"]);
    const r = await staff.client.rpc("admin_daily", { p_days: 5 });
    expect(r.error).toBeNull();
    expect(r.data).toHaveLength(5);
  });
  it("the staff-masters bucket is private", async () => {
    const { data } = await admin.storage.getBucket("staff-masters");
    expect(data?.public).toBe(false);
  });
  it("the video provider list allows staff uploads and nothing arbitrary", async () => {
    const t = await admin.from("titles").select("id").limit(1).single();
    const bad = await admin
      .from("video_assets")
      .insert({ title_id: t.data!.id, provider: "evil", kind: "main" });
    expect(bad.error).not.toBeNull();
  });
});
