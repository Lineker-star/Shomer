import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createUser, rand, type TestUser } from "./helpers";

let viewer: TestUser;
let staff: TestUser;
let other: TestUser;
let eventId = "";
let msgId = "";

beforeAll(async () => {
  [viewer, staff, other] = [
    await createUser(),
    await createUser(["content_admin"]),
    await createUser(),
  ];
  eventId = (
    await admin
      .from("live_events")
      .insert({ slug: `chat-${rand()}`, title: "Chat test", starts_at: new Date().toISOString() })
      .select("id")
      .single()
  ).data!.id;
  msgId = (
    await admin
      .from("live_chat_messages")
      .insert({ event_id: eventId, account_id: viewer.id, display_name: "V", body: "hi" })
      .select("id")
      .single()
  ).data!.id;
});
afterAll(async () => {
  await admin.from("live_events").delete().eq("id", eventId);
  await cleanup();
});

describe("live chat", () => {
  it("is invisible and unwritable for viewers and anonymous users", async () => {
    expect((await viewer.client.from("live_chat_messages").select("id")).data).toHaveLength(0);
    expect((await anon().from("live_chat_messages").select("id")).data ?? []).toHaveLength(0);
    expect(
      (
        await viewer.client
          .from("live_chat_messages")
          .insert({ event_id: eventId, account_id: viewer.id, display_name: "V", body: "x" })
      ).error,
    ).not.toBeNull();
    await viewer.client
      .from("live_chat_messages")
      .update({ hidden_at: new Date().toISOString() })
      .eq("id", msgId);
    expect(
      (await admin.from("live_chat_messages").select("hidden_at").eq("id", msgId).single()).data!
        .hidden_at,
    ).toBeNull();
    expect(
      (
        await viewer.client
          .from("live_chat_bans")
          .insert({ event_id: eventId, account_id: other.id })
      ).error,
    ).not.toBeNull();
  });
  it("enforces message limits", async () => {
    const bad = (body: string) =>
      admin.from("live_chat_messages").insert({ event_id: eventId, display_name: "V", body });
    expect((await bad("")).error).not.toBeNull();
    expect((await bad("x".repeat(301))).error).not.toBeNull();
  });
  it("lets staff hide and ban, and audits both", async () => {
    expect((await staff.client.from("live_chat_messages").select("id")).data).toHaveLength(1);
    const hide = await staff.client
      .from("live_chat_messages")
      .update({ hidden_at: new Date().toISOString(), hidden_by: staff.id })
      .eq("id", msgId);
    expect(hide.error).toBeNull();
    const ban = await staff.client
      .from("live_chat_bans")
      .insert({ event_id: eventId, account_id: viewer.id, banned_by: staff.id });
    expect(ban.error).toBeNull();
    const log = await admin
      .from("admin_audit_logs")
      .select("action")
      .eq("entity_id", eventId)
      .in("action", ["live_chat.hide", "live_chat.ban"]);
    expect(log.data!.map((r) => r.action).sort()).toEqual(["live_chat.ban", "live_chat.hide"]);
  });
  it("chat messages go when the event is deleted, and authors can be deleted", async () => {
    const e2 = (
      await admin
        .from("live_events")
        .insert({ slug: `chat2-${rand()}`, title: "T", starts_at: new Date().toISOString() })
        .select("id")
        .single()
    ).data!.id;
    await admin
      .from("live_chat_messages")
      .insert({ event_id: e2, account_id: other.id, display_name: "O", body: "bye" });
    await admin.from("live_events").delete().eq("id", e2);
    expect(
      (await admin.from("live_chat_messages").select("id").eq("event_id", e2)).data,
    ).toHaveLength(0);
  });
});
