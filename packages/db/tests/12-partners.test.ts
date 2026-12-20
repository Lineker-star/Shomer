import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createUser, type TestUser } from "./helpers";

let p1: TestUser;
let p2: TestUser;
let outsider: TestUser;
let staff: TestUser;
let partner1 = "";
let partner2 = "";
let sub1 = "";

beforeAll(async () => {
  p1 = await createUser(["partner"]);
  p2 = await createUser(["partner"]);
  outsider = await createUser();
  staff = await createUser(["content_admin"]);
  partner1 = (
    await admin.from("partners").insert({ account_id: p1.id, name: "P1" }).select("id").single()
  ).data!.id;
  partner2 = (
    await admin.from("partners").insert({ account_id: p2.id, name: "P2" }).select("id").single()
  ).data!.id;
});
afterAll(async () => {
  await admin.from("partners").delete().in("id", [partner1, partner2]);
  await cleanup();
});

const draft = (partner_id: string, extra: Record<string, unknown> = {}) => ({
  partner_id,
  title: "My film",
  rights_holder: "Me",
  ...extra,
});

describe("partner portal RLS", () => {
  it("lets a partner create and read only their own submissions", async () => {
    const mine = await p1.client
      .from("partner_submissions")
      .insert(draft(partner1))
      .select("id")
      .single();
    expect(mine.error).toBeNull();
    sub1 = mine.data!.id;
    const theirs = await p1.client.from("partner_submissions").insert(draft(partner2));
    expect(theirs.error).not.toBeNull();
    expect((await p2.client.from("partner_submissions").select("id")).data).toHaveLength(0);
    expect((await outsider.client.from("partner_submissions").select("id")).data).toHaveLength(0);
    expect((await anon().from("partner_submissions").select("id")).data ?? []).toHaveLength(0);
    expect((await p1.client.from("partners").select("id")).data).toHaveLength(1);
  });
  it("blocks non-partners and partners from creating partner rows", async () => {
    expect(
      (await outsider.client.from("partner_submissions").insert(draft(partner1))).error,
    ).not.toBeNull();
    expect(
      (await p1.client.from("partners").insert({ account_id: outsider.id, name: "x" })).error,
    ).not.toBeNull();
  });
  it("keeps review fields and title links for staff; partners cannot self-approve", async () => {
    const note = await p1.client
      .from("partner_submissions")
      .update({ review_note: "approved!" })
      .eq("id", sub1);
    expect(note.error).not.toBeNull();
    // Status approved is outside the partner's allowed transitions (RLS with-check).
    const self = await p1.client
      .from("partner_submissions")
      .update({ status: "approved" })
      .eq("id", sub1);
    expect(self.error).not.toBeNull();
    const submit = await p1.client
      .from("partner_submissions")
      .update({ status: "submitted" })
      .eq("id", sub1);
    expect(submit.error).toBeNull();
    // Once submitted the partner can no longer edit until changes are requested.
    await p1.client.from("partner_submissions").update({ title: "Changed" }).eq("id", sub1);
    expect(
      (await admin.from("partner_submissions").select("title").eq("id", sub1).single()).data!.title,
    ).toBe("My film");
  });
  it("lets staff review and request changes, after which the partner can edit again", async () => {
    const r = await staff.client
      .from("partner_submissions")
      .update({ status: "changes_requested", review_note: "Need the licence letter" })
      .eq("id", sub1);
    expect(r.error).toBeNull();
    const row = await p1.client
      .from("partner_submissions")
      .select("status,review_note")
      .eq("id", sub1)
      .single();
    expect(row.data).toEqual({
      status: "changes_requested",
      review_note: "Need the licence letter",
    });
    expect(
      (await p1.client.from("partner_submissions").update({ title: "Better title" }).eq("id", sub1))
        .error,
    ).toBeNull();
  });
  it("ignores review fields sent on insert by partners", async () => {
    const r = await p1.client
      .from("partner_submissions")
      .insert(draft(partner1, { review_note: "pre-approved" }))
      .select("review_note")
      .single();
    expect(r.data!.review_note).toBeNull();
  });
  it("exposes aggregated stats only for own titles", async () => {
    expect((await p1.client.rpc("partner_stats", { p_partner: partner1 })).error).toBeNull();
    expect((await p1.client.rpc("partner_stats", { p_partner: partner2 })).error).not.toBeNull();
    expect(
      (await outsider.client.rpc("partner_stats", { p_partner: partner1 })).error,
    ).not.toBeNull();
    expect((await anon().rpc("partner_stats", { p_partner: partner1 })).error).not.toBeNull();
    expect((await staff.client.rpc("partner_stats", { p_partner: partner1 })).error).toBeNull();
  });
});
