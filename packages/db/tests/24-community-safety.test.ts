import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createUser, type TestUser } from "./helpers";

let users: TestUser[];
let staff: TestUser;
let post: string;

const feedIds = async (u: TestUser) =>
  ((await u.client.rpc("community_feed", { p_limit: 60 })).data ?? []).map(
    (r: { id: string }) => r.id,
  );

beforeAll(async () => {
  users = await Promise.all([1, 2, 3, 4].map(() => createUser()));
  staff = await createUser(["content_admin"]);
  const author = users[0]!;
  const p = await author.client
    .from("viewer_profiles")
    .insert({ account_id: author.id, name: "Author" })
    .select("id")
    .single();
  const r = await author.client
    .from("community_posts")
    .insert({ profile_id: p.data!.id, account_id: author.id, kind: "prayer", body: "Safety test" })
    .select("id")
    .single();
  expect(r.error).toBeNull();
  post = r.data!.id;
});
afterAll(cleanup);

describe("community safety", () => {
  it("guests cannot report; the tables are closed to clients", async () => {
    const r = await anon().rpc("report_content", { p_kind: "post", p_id: post, p_reason: "spam" });
    expect(r.error).not.toBeNull();
    expect((await users[1]!.client.from("content_reports").select("id")).error).not.toBeNull();
    expect((await users[1]!.client.from("account_blocks").select("*")).error).not.toBeNull();
    expect((await users[1]!.client.rpc("moderation_queue")).error).not.toBeNull();
  });

  it("blocking hides the author only for the person who blocked", async () => {
    const [, b, c] = users as [TestUser, TestUser, TestUser, TestUser];
    expect((await b.client.rpc("block_author", { p_kind: "post", p_id: post })).data).toBe("ok");
    expect(await feedIds(b)).not.toContain(post);
    expect(await feedIds(c)).toContain(post);
    expect((await b.client.rpc("my_block_count")).data).toBe(1);
    await b.client.rpc("clear_my_blocks");
    expect(await feedIds(b)).toContain(post);
    expect((await users[0]!.client.rpc("block_author", { p_kind: "post", p_id: post })).data).toBe(
      "self",
    );
  });

  it("one person counts once; three people hide it; staff can restore it for good", async () => {
    const report = (u: TestUser) =>
      u.client.rpc("report_content", { p_kind: "post", p_id: post, p_reason: "abuse" });
    const [, b, c, d] = users as [TestUser, TestUser, TestUser, TestUser];
    for (let i = 0; i < 3; i++) expect((await report(b)).error).toBeNull();
    await report(c);
    expect(await feedIds(d)).toContain(post);
    await report(d);
    expect(await feedIds(d)).not.toContain(post);

    const q = await staff.client.rpc("moderation_queue");
    expect(q.error).toBeNull();
    const row = (q.data ?? []).find((r: { id: string }) => r.id === post);
    expect(row).toMatchObject({ kind: "post", reports: 3, hidden: true });

    const decide = { p_kind: "post", p_id: post, p_decision: "kept" };
    expect((await b.client.rpc("moderate_content", decide)).error).not.toBeNull();
    expect((await staff.client.rpc("moderate_content", decide)).error).toBeNull();
    expect(await feedIds(d)).toContain(post);
    const log = await admin
      .from("admin_audit_logs")
      .select("action")
      .eq("entity_id", post)
      .eq("action", "content.kept");
    expect(log.data).toHaveLength(1);
  });

  it("title comments refuse links even when the website is bypassed", async () => {
    const u = users[1]!;
    const p = await u.client
      .from("viewer_profiles")
      .insert({ account_id: u.id, name: "Bidi" })
      .select("id")
      .single();
    const t = await admin.from("titles").select("id").eq("status", "published").limit(1).single();
    const r = await u.client.from("title_comments").insert({
      title_id: t.data!.id,
      profile_id: p.data!.id,
      account_id: u.id,
      body: "see https://spam.test",
    });
    expect(r.error?.message).toContain("LINKS_NOT_ALLOWED");
  });
});
