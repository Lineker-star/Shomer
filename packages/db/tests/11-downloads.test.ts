import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, createTitle, createUser, type TestUser } from "./helpers";

let a: TestUser;
let b: TestUser;
let titleId = "";
let deviceA = "";
let licenceId = "";

beforeAll(async () => {
  a = await createUser();
  b = await createUser();
  titleId = await createTitle();
  const d = await admin
    .from("devices")
    .insert({ account_id: a.id, platform: "android", name: "t" })
    .select("id")
    .single();
  deviceA = d.data!.id;
  const l = await admin
    .from("download_licences")
    .insert({
      account_id: a.id,
      device_id: deviceA,
      title_id: titleId,
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    })
    .select("id")
    .single();
  if (l.error) throw new Error(l.error.message);
  licenceId = l.data.id;
});
afterAll(async () => {
  await cleanup();
});

describe("download_licences", () => {
  it("lets owners read only their own licences", async () => {
    const mine = await a.client.from("download_licences").select("id");
    expect(mine.data?.map((r) => r.id)).toEqual([licenceId]);
    const theirs = await b.client.from("download_licences").select("id");
    expect(theirs.data ?? []).toHaveLength(0);
  });
  it("denies clients any write (limits are enforced by the server)", async () => {
    const ins = await a.client.from("download_licences").insert({
      account_id: a.id,
      device_id: deviceA,
      title_id: titleId,
      expires_at: new Date(Date.now() + 1e9).toISOString(),
    });
    expect(ins.error).not.toBeNull();
    await a.client
      .from("download_licences")
      .update({ expires_at: new Date(Date.now() + 1e10).toISOString() })
      .eq("id", licenceId);
    await a.client.from("download_licences").delete().eq("id", licenceId);
    const still = await admin
      .from("download_licences")
      .select("expires_at")
      .eq("id", licenceId)
      .single();
    expect(new Date(still.data!.expires_at).getTime()).toBeLessThan(Date.now() + 2 * 86_400_000);
  });
  it("allows only one active licence per device and item", async () => {
    const dup = await admin.from("download_licences").insert({
      account_id: a.id,
      device_id: deviceA,
      title_id: titleId,
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    });
    expect(dup.error).not.toBeNull();
    await admin.from("download_licences").update({ status: "revoked" }).eq("id", licenceId);
    const again = await admin.from("download_licences").insert({
      account_id: a.id,
      device_id: deviceA,
      title_id: titleId,
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    });
    expect(again.error).toBeNull();
  });
  it("is hidden from anonymous clients", async () => {
    const { anon } = await import("./helpers");
    const r = await anon().from("download_licences").select("id");
    expect(r.data ?? []).toHaveLength(0);
  });
});
