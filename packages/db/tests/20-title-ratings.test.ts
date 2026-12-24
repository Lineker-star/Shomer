import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anon, cleanup, createTitle, createUser, type TestUser } from "./helpers";

let a: TestUser;
let b: TestUser;
let titleId: string;
let profileA: string;

beforeAll(async () => {
  a = await createUser();
  b = await createUser();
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

describe("title ratings", () => {
  it("the owner can rate, change and clear a rating", async () => {
    const up = await a.client
      .from("title_ratings")
      .upsert(
        { profile_id: profileA, title_id: titleId, rating: 2 },
        { onConflict: "profile_id,title_id" },
      );
    expect(up.error).toBeNull();
    const again = await a.client
      .from("title_ratings")
      .upsert(
        { profile_id: profileA, title_id: titleId, rating: -1 },
        { onConflict: "profile_id,title_id" },
      );
    expect(again.error).toBeNull();
    const row = await a.client
      .from("title_ratings")
      .select("rating")
      .eq("profile_id", profileA)
      .single();
    expect(row.data?.rating).toBe(-1);
    expect(
      (await a.client.from("title_ratings").delete().eq("profile_id", profileA)).error,
    ).toBeNull();
  });
  it("rejects values outside -1, 1, 2", async () => {
    const r = await a.client
      .from("title_ratings")
      .insert({ profile_id: profileA, title_id: titleId, rating: 5 });
    expect(r.error).not.toBeNull();
  });
  it("another account cannot rate for or read this profile; anonymous can do nothing", async () => {
    const x = await b.client
      .from("title_ratings")
      .insert({ profile_id: profileA, title_id: titleId, rating: 1 });
    expect(x.error).not.toBeNull();
    await a.client
      .from("title_ratings")
      .insert({ profile_id: profileA, title_id: titleId, rating: 1 });
    expect((await b.client.from("title_ratings").select("*")).data).toEqual([]);
    expect((await anon().from("title_ratings").select("*")).error).not.toBeNull();
  });
});
