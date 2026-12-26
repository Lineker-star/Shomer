import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createUser, type TestUser } from "./helpers";

let a: TestUser;
let b: TestUser;
let profileA: string;
let profileB: string;

beforeAll(async () => {
  [a, b] = [await createUser(), await createUser()];
  const pa = await a.client
    .from("viewer_profiles")
    .insert({ account_id: a.id, name: "Ama" })
    .select("id")
    .single();
  const pb = await b.client
    .from("viewer_profiles")
    .insert({ account_id: b.id, name: "Bidi" })
    .select("id")
    .single();
  expect(pa.error).toBeNull();
  profileA = pa.data!.id;
  profileB = pb.data!.id;
});
afterAll(cleanup);

describe("community wall", () => {
  it("members post and everyone reads names + text but never account ids", async () => {
    const ins = await a.client
      .from("community_posts")
      .insert({
        profile_id: profileA,
        account_id: a.id,
        kind: "testimony",
        body: "God is faithful.",
      })
      .select("id")
      .single();
    expect(ins.error).toBeNull();
    const feed = await anon().rpc("community_feed", { p_limit: 20 });
    expect(feed.error).toBeNull();
    const row = (feed.data ?? []).find((r) => r.id === ins.data!.id);
    expect(row?.name).toBe("Ama");
    expect(row?.body).toBe("God is faithful.");
    expect(JSON.stringify(row)).not.toContain(a.id);
    // The table itself is not readable by guests.
    expect((await anon().from("community_posts").select("id")).data ?? []).toEqual([]);
  });

  it("cannot post as someone else's profile or account", async () => {
    const r = await b.client
      .from("community_posts")
      .insert({ profile_id: profileA, account_id: b.id, kind: "prayer", body: "x" });
    expect(r.error).not.toBeNull();
    const r2 = await b.client
      .from("community_posts")
      .insert({ profile_id: profileB, account_id: a.id, kind: "prayer", body: "x" });
    expect(r2.error).not.toBeNull();
  });

  it("only the owner (or staff) deletes; likes are per profile", async () => {
    const ins = await a.client
      .from("community_posts")
      .insert({ profile_id: profileA, account_id: a.id, kind: "prayer", body: "Pray for rain." })
      .select("id")
      .single();
    const id = ins.data!.id;
    await b.client.from("community_posts").delete().eq("id", id);
    expect((await admin.from("community_posts").select("id").eq("id", id)).data).toHaveLength(1);
    expect(
      (await b.client.from("post_likes").insert({ post_id: id, profile_id: profileB })).error,
    ).toBeNull();
    expect(
      (await b.client.from("post_likes").insert({ post_id: id, profile_id: profileA })).error,
    ).not.toBeNull();
    const feed = await b.client.rpc("community_feed", { p_profile: profileB, p_limit: 20 });
    expect((feed.data ?? []).find((r) => r.id === id)).toMatchObject({
      likes: 1,
      liked: true,
      mine: false,
    });
    await a.client.from("community_posts").delete().eq("id", id);
    expect((await admin.from("community_posts").select("id").eq("id", id)).data).toHaveLength(0);
  });

  it("rejects bad kinds and over-long text", async () => {
    const bad = await a.client
      .from("community_posts")
      .insert({ profile_id: profileA, account_id: a.id, kind: "spam", body: "x" });
    expect(bad.error).not.toBeNull();
    const long = await a.client
      .from("community_posts")
      .insert({ profile_id: profileA, account_id: a.id, kind: "prayer", body: "x".repeat(601) });
    expect(long.error).not.toBeNull();
  });

  it("popular_in_country needs at least two distinct viewers per title", async () => {
    const slug = `zz-test-${Date.now()}`;
    await admin.from("analytics_events").insert([
      { kind: "click", path: "/x", visitor: "aaaaaaaaaaaaaaaa", title_slug: slug, country: "CM" },
      { kind: "click", path: "/x", visitor: "bbbbbbbbbbbbbbbb", title_slug: slug, country: "CM" },
    ]);
    const r = await anon().rpc("popular_in_country", { p_country: "cm" });
    expect((r.data ?? []).map((x) => x.title_slug)).toContain(slug);
    const none = await anon().rpc("popular_in_country", { p_country: "NG" });
    expect((none.data ?? []).map((x) => x.title_slug)).not.toContain(slug);
    await admin.from("analytics_events").delete().eq("title_slug", slug);
  });
});
