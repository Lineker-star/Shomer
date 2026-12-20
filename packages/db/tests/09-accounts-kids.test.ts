import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, createUser, type TestUser } from "./helpers";

let parent: TestUser;
let other: TestUser;

beforeAll(async () => {
  parent = await createUser();
  other = await createUser();
});
afterAll(cleanup);

describe("kids profiles and account requests", () => {
  it("rejects a kids profile without guardian consent", async () => {
    const { error } = await parent.client
      .from("viewer_profiles")
      .insert({ account_id: parent.id, name: "Kid", is_kids: true, max_age_rating: "7" });
    expect(error?.message).toMatch(/kids_profile_needs_guardian_consent/);
  });

  it("accepts a kids profile with consent, but never a kids profile above 10+", async () => {
    const ok = await parent.client.from("viewer_profiles").insert({
      account_id: parent.id,
      name: "Kid",
      is_kids: true,
      max_age_rating: "7",
      guardian_confirmed_at: new Date().toISOString(),
    });
    expect(ok.error).toBeNull();
    const bad = await parent.client.from("viewer_profiles").insert({
      account_id: parent.id,
      name: "Teen",
      is_kids: true,
      max_age_rating: "16",
      guardian_confirmed_at: new Date().toISOString(),
    });
    expect(bad.error?.message).toMatch(/kids_profile_age_limit/);
  });

  it("limits an account to 5 profiles", async () => {
    const rows = Array.from({ length: 6 }, (_, i) => ({ account_id: other.id, name: `P${i}` }));
    let failed = 0;
    for (const r of rows) {
      const { error } = await other.client.from("viewer_profiles").insert(r);
      if (error) {
        failed++;
        expect(error.message).toMatch(/PROFILE_LIMIT_REACHED/);
      }
    }
    expect(failed).toBe(1);
  });

  it("lets an owner request deletion of their own account only", async () => {
    const mine = await parent.client
      .from("profiles")
      .update({ deletion_requested_at: new Date().toISOString() })
      .eq("id", parent.id)
      .select("id");
    expect(mine.error).toBeNull();
    expect(mine.data).toHaveLength(1);
    const theirs = await parent.client
      .from("profiles")
      .update({ deletion_requested_at: new Date().toISOString() })
      .eq("id", other.id)
      .select("id");
    expect(theirs.data ?? []).toHaveLength(0);
  });

  it("never exposes the parental PIN table to clients", async () => {
    await admin.from("parental_controls").upsert({ account_id: parent.id, pin_hash: "scrypt$x" });
    const { data, error } = await parent.client.from("parental_controls").select("*");
    expect(data ?? []).toHaveLength(0);
    expect(error === null || /permission denied/.test(error.message)).toBe(true);
  });
});
