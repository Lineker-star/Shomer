import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createUser, type TestUser } from "./helpers";

let owner: TestUser;
let stranger: TestUser;
let agent: TestUser;
let ticketId = "";

beforeAll(async () => {
  [owner, stranger, agent] = [
    await createUser(),
    await createUser(),
    await createUser(["support_agent"]),
  ];
  ticketId = (
    await owner.client
      .from("support_tickets")
      .insert({ account_id: owner.id, subject: "Help", body: "I cannot play a video." })
      .select("id")
      .single()
  ).data!.id;
});
afterAll(async () => {
  await admin.from("support_tickets").delete().eq("id", ticketId);
  await cleanup();
});

describe("support replies", () => {
  it("owner can reply as a customer, never as staff", async () => {
    const ok = await owner.client
      .from("support_replies")
      .insert({ ticket_id: ticketId, author_id: owner.id, body: "More details" });
    expect(ok.error).toBeNull();
    const forged = await owner.client
      .from("support_replies")
      .insert({ ticket_id: ticketId, author_id: owner.id, is_staff: true, body: "I am staff" });
    expect(forged.error).not.toBeNull();
  });
  it("a stranger cannot read or write on someone else's ticket", async () => {
    expect((await stranger.client.from("support_replies").select("id")).data).toHaveLength(0);
    const w = await stranger.client
      .from("support_replies")
      .insert({ ticket_id: ticketId, author_id: stranger.id, body: "hi" });
    expect(w.error).not.toBeNull();
  });
  it("support agents read and reply as staff", async () => {
    expect(
      ((await agent.client.from("support_replies").select("id")).data ?? []).length,
    ).toBeGreaterThan(0);
    const r = await agent.client
      .from("support_replies")
      .insert({ ticket_id: ticketId, author_id: agent.id, is_staff: true, body: "On it" });
    expect(r.error).toBeNull();
    expect(
      (await owner.client.from("support_replies").select("id").eq("ticket_id", ticketId)).data,
    ).toHaveLength(2);
  });
  it("anonymous users see nothing", async () => {
    expect((await anon().from("support_replies").select("id")).data ?? []).toHaveLength(0);
  });
});

describe("search misses", () => {
  it("are unreadable for viewers and anonymous, writable only server-side", async () => {
    await admin.from("search_misses").insert({ query: "zzz-test", locale: "en" });
    expect((await owner.client.from("search_misses").select("id")).data).toHaveLength(0);
    expect((await anon().from("search_misses").select("id")).data ?? []).toHaveLength(0);
    expect(
      (await owner.client.from("search_misses").insert({ query: "x", locale: "en" })).error,
    ).not.toBeNull();
    await admin.from("search_misses").delete().eq("query", "zzz-test");
  });
});

describe("admin_overview and popular_titles", () => {
  it("overview needs a staff role", async () => {
    expect((await owner.client.rpc("admin_overview")).error).not.toBeNull();
    expect((await anon().rpc("admin_overview")).error).not.toBeNull();
    const r = await agent.client.rpc("admin_overview");
    expect(r.error).toBeNull();
    expect(r.data).toHaveProperty("accounts");
  });
  it("popular titles never list a title with fewer than 3 distinct viewers", async () => {
    const r = await anon().rpc("popular_titles", { p_days: 7, p_min_viewers: 1 });
    expect(r.error).toBeNull();
    for (const row of r.data ?? []) expect(Number(row.viewers)).toBeGreaterThanOrEqual(3);
  });
});

describe("screen time", () => {
  it("only accepts a sensible daily limit and the seconds function is server-only", async () => {
    const p = await owner.client
      .from("viewer_profiles")
      .select("id")
      .eq("account_id", owner.id)
      .limit(1)
      .maybeSingle();
    if (p.data) {
      expect(
        (
          await owner.client
            .from("viewer_profiles")
            .update({ daily_limit_min: 5 })
            .eq("id", p.data.id)
        ).error,
      ).not.toBeNull();
      expect(
        (
          await owner.client
            .from("viewer_profiles")
            .update({ daily_limit_min: 60 })
            .eq("id", p.data.id)
        ).error,
      ).toBeNull();
    }
    expect(
      (await owner.client.rpc("profile_screen_seconds", { p_profile: p.data?.id ?? ticketId }))
        .error,
    ).not.toBeNull();
    expect((await admin.rpc("profile_screen_seconds", { p_profile: ticketId })).data).toBe(0);
  });
});
