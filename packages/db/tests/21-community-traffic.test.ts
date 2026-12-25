import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createTitle, createUser, type TestUser } from "./helpers";

let a: TestUser;
let b: TestUser;
let analyst: TestUser;
let titleId: string;
let profileA: string;

beforeAll(async () => {
  [a, b, analyst] = [await createUser(), await createUser(), await createUser(["analyst"])];
  titleId = await createTitle();
  const pa = await a.client
    .from("viewer_profiles")
    .insert({ account_id: a.id, name: "Alice" })
    .select("id")
    .single();
  expect(pa.error).toBeNull();
  profileA = pa.data!.id;
});
afterAll(cleanup);

describe("title comments", () => {
  it("a signed-in owner posts; anyone can read names and text but no account ids", async () => {
    const ins = await a.client
      .from("title_comments")
      .insert({ title_id: titleId, profile_id: profileA, account_id: a.id, body: "Blessed film" })
      .select("id")
      .single();
    expect(ins.error).toBeNull();
    const list = await anon().rpc("title_comments_list", { p_title: titleId, p_limit: 20 });
    expect(list.error).toBeNull();
    expect(list.data?.[0]).toMatchObject({ name: "Alice", body: "Blessed film", likes: 0 });
    expect(Object.keys(list.data![0]!)).not.toContain("account_id");
  });
  it("guests and other accounts cannot post as someone else", async () => {
    const g = await anon()
      .from("title_comments")
      .insert({ title_id: titleId, profile_id: profileA, account_id: a.id, body: "x" });
    expect(g.error).not.toBeNull();
    const o = await b.client
      .from("title_comments")
      .insert({ title_id: titleId, profile_id: profileA, account_id: b.id, body: "x" });
    expect(o.error).not.toBeNull();
  });
  it("rejects empty and over-long comments", async () => {
    const empty = await a.client
      .from("title_comments")
      .insert({ title_id: titleId, profile_id: profileA, account_id: a.id, body: "" });
    expect(empty.error).not.toBeNull();
    const long = await a.client.from("title_comments").insert({
      title_id: titleId,
      profile_id: profileA,
      account_id: a.id,
      body: "x".repeat(1001),
    });
    expect(long.error).not.toBeNull();
  });
});

describe("traffic statistics", () => {
  it("analysts read the figures; ordinary users and guests are refused", async () => {
    const ok = await analyst.client.rpc("admin_traffic", { p_days: 30 });
    expect(ok.error).toBeNull();
    expect(ok.data).toMatchObject({
      page_views: expect.any(Number),
      total_users: expect.any(Number),
    });
    expect((await a.client.rpc("admin_traffic", { p_days: 30 })).error).not.toBeNull();
    expect((await anon().rpc("admin_traffic", { p_days: 30 })).error).not.toBeNull();
  });
  it("analytics rows cannot be written or read by clients", async () => {
    const w = await a.client
      .from("analytics_events")
      .insert({ kind: "page_view", path: "/", visitor: "x" });
    expect(w.error).not.toBeNull();
    expect((await anon().from("analytics_events").select("*")).error).not.toBeNull();
    const svc = await admin
      .from("analytics_events")
      .insert({ kind: "page_view", path: "/en", visitor: "t1" });
    expect(svc.error).toBeNull();
    await admin.from("analytics_events").delete().eq("visitor", "t1");
  });
  it("the sign-up helper is service-role only", async () => {
    expect((await anon().rpc("auth_user_state", { p_email: a.email })).error).not.toBeNull();
    expect((await a.client.rpc("auth_user_state", { p_email: a.email })).error).not.toBeNull();
    const s = await admin.rpc("auth_user_state", { p_email: a.email });
    expect(s.error).toBeNull();
    expect(s.data?.[0]?.id).toBe(a.id);
  });
});
