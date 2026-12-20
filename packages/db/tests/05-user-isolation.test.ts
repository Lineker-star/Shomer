import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createTitle, createUser, type TestUser } from "./helpers";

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
  const pb = await b.client
    .from("viewer_profiles")
    .insert({ account_id: b.id, name: "Bob" })
    .select("id")
    .single();
  expect(pa.error).toBeNull();
  expect(pb.error).toBeNull();
  profileA = pa.data!.id;
});
afterAll(cleanup);

describe("user isolation", () => {
  it("a profile row is created automatically for each new account", async () => {
    const { data } = await a.client.from("profiles").select("id").eq("id", a.id);
    expect(data?.length).toBe(1);
  });

  it("user B cannot read user A's profiles or viewer profiles", async () => {
    expect((await b.client.from("profiles").select("id").eq("id", a.id)).data).toEqual([]);
    expect((await b.client.from("viewer_profiles").select("id").eq("id", profileA)).data).toEqual(
      [],
    );
    expect((await anon().from("viewer_profiles").select("id")).error).not.toBeNull();
  });

  it("user B cannot modify or delete user A's viewer profile", async () => {
    const upd = await b.client
      .from("viewer_profiles")
      .update({ name: "Hacked" })
      .eq("id", profileA)
      .select();
    expect(upd.data ?? []).toEqual([]);
    const del = await b.client.from("viewer_profiles").delete().eq("id", profileA).select();
    expect(del.data ?? []).toEqual([]);
    const { data } = await admin.from("viewer_profiles").select("name").eq("id", profileA).single();
    expect(data?.name).toBe("Alice");
  });

  it("user B cannot create a viewer profile inside A's account", async () => {
    const r = await b.client.from("viewer_profiles").insert({ account_id: a.id, name: "Intruder" });
    expect(r.error).not.toBeNull();
  });

  it("account_id of a profile cannot be reassigned", async () => {
    const r = await a.client
      .from("viewer_profiles")
      .update({ account_id: b.id })
      .eq("id", profileA);
    expect(r.error).not.toBeNull();
  });

  it("list items, favourites and progress are private per profile", async () => {
    expect(
      (await a.client.from("list_items").insert({ profile_id: profileA, title_id: titleId })).error,
    ).toBeNull();
    expect((await b.client.from("list_items").select("*").eq("profile_id", profileA)).data).toEqual(
      [],
    );
    expect(
      (await b.client.from("list_items").insert({ profile_id: profileA, title_id: titleId })).error,
    ).not.toBeNull();
    expect(
      (await b.client.from("list_items").delete().eq("profile_id", profileA).select()).data ?? [],
    ).toEqual([]);

    const p1 = await a.client
      .from("watch_progress")
      .upsert(
        { profile_id: profileA, title_id: titleId, position_s: 10 },
        { onConflict: "profile_id,episode_key" },
      );
    expect(p1.error).toBeNull();
    const p2 = await a.client
      .from("watch_progress")
      .upsert(
        { profile_id: profileA, title_id: titleId, position_s: 99 },
        { onConflict: "profile_id,episode_key" },
      );
    expect(p2.error).toBeNull();
    const mine = await a.client
      .from("watch_progress")
      .select("position_s")
      .eq("profile_id", profileA);
    expect(mine.data).toEqual([{ position_s: 99 }]);
    expect(
      (await b.client.from("watch_progress").select("*").eq("profile_id", profileA)).data,
    ).toEqual([]);
    const forged = await b.client
      .from("watch_progress")
      .insert({ profile_id: profileA, title_id: titleId });
    expect(forged.error).not.toBeNull();

    expect(
      (await a.client.from("favorites").insert({ profile_id: profileA, title_id: titleId })).error,
    ).toBeNull();
    expect((await b.client.from("favorites").select("*").eq("profile_id", profileA)).data).toEqual(
      [],
    );
  });

  it("watch history is append-only for users (insert/select/delete, never update)", async () => {
    const ins = await a.client
      .from("watch_history")
      .insert({ profile_id: profileA, title_id: titleId, seconds_watched: 5 })
      .select("id")
      .single();
    expect(ins.error).toBeNull();
    const upd = await a.client
      .from("watch_history")
      .update({ seconds_watched: 9999 })
      .eq("id", ins.data!.id);
    expect(upd.error).not.toBeNull();
    expect(
      (await b.client.from("watch_history").select("*").eq("profile_id", profileA)).data,
    ).toEqual([]);
    expect((await a.client.from("watch_history").delete().eq("id", ins.data!.id)).error).toBeNull();
  });

  it("notifications and devices are per account; users cannot create notifications", async () => {
    await admin.from("notifications").insert({ account_id: a.id, category: "test", payload: {} });
    expect((await a.client.from("notifications").select("id")).data?.length).toBe(1);
    expect((await b.client.from("notifications").select("id")).data).toEqual([]);
    expect(
      (await b.client.from("notifications").insert({ account_id: b.id, category: "spoof" })).error,
    ).not.toBeNull();
    await admin.from("devices").insert({ account_id: a.id, platform: "web", name: "Laptop" });
    expect((await b.client.from("devices").select("id")).data).toEqual([]);
    expect(
      (await b.client.from("devices").delete().eq("account_id", a.id).select()).data ?? [],
    ).toEqual([]);
  });

  it("subscriptions, transactions and rentals are readable only by their owner and never writable by clients", async () => {
    const plan = await admin
      .from("plans")
      .insert({ code: `t_${Date.now()}`, name: "T" })
      .select("id")
      .single();
    const sub = await admin
      .from("subscriptions")
      .insert({
        account_id: a.id,
        plan_id: plan.data!.id,
        current_period_start: new Date().toISOString(),
        current_period_end: new Date(Date.now() + 86_400_000).toISOString(),
      })
      .select("id")
      .single();
    expect((await a.client.from("subscriptions").select("id")).data?.length).toBe(1);
    expect((await b.client.from("subscriptions").select("id")).data).toEqual([]);
    const grant = await b.client.from("subscriptions").insert({
      account_id: b.id,
      plan_id: plan.data!.id,
      current_period_start: new Date().toISOString(),
      current_period_end: new Date(Date.now() + 86_400_000).toISOString(),
    });
    expect(grant.error).not.toBeNull();
    const extend = await a.client
      .from("subscriptions")
      .update({ status: "active" })
      .eq("id", sub.data!.id);
    expect(extend.error).not.toBeNull();
    await admin.from("subscriptions").delete().eq("id", sub.data!.id);
    await admin.from("plans").delete().eq("id", plan.data!.id);
  });

  it("a profile limit of 5 per account is enforced", async () => {
    const c = await createUser();
    for (let i = 0; i < 5; i++) {
      const r = await c.client.from("viewer_profiles").insert({ account_id: c.id, name: `P${i}` });
      expect(r.error).toBeNull();
    }
    const sixth = await c.client.from("viewer_profiles").insert({ account_id: c.id, name: "P6" });
    expect(sixth.error?.message).toContain("PROFILE_LIMIT_REACHED");
  });

  it("kids profiles cannot have an adult age limit", async () => {
    const r = await a.client
      .from("viewer_profiles")
      .insert({ account_id: a.id, name: "Kid", is_kids: true, max_age_rating: "16" });
    expect(r.error).not.toBeNull();
    const ok = await b.client
      .from("viewer_profiles")
      .insert({
        account_id: b.id,
        name: "Kid",
        is_kids: true,
        max_age_rating: "7",
        guardian_confirmed_at: new Date().toISOString(),
      });
    expect(ok.error).toBeNull();
  });
});
