import { afterAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createUser } from "./helpers";

afterAll(cleanup);

describe("security structure", () => {
  it("every public table has RLS, no sensitive table has USING (true), anon cannot write", async () => {
    const { data, error } = await admin.rpc("security_audit");
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("security_audit is not callable by clients", async () => {
    const a = await anon().rpc("security_audit");
    expect(a.error).not.toBeNull();
    const u = await createUser();
    const r = await u.client.rpc("security_audit");
    expect(r.error).not.toBeNull();
  });

  it("encryption_keys, parental_controls and payment tables are unreadable by clients", async () => {
    const u = await createUser();
    for (const table of ["encryption_keys", "parental_controls"]) {
      const r = await u.client.from(table).select("*");
      expect(r.error, table).not.toBeNull(); // no privileges at all
      const a = await anon().from(table).select("*");
      expect(a.error, table).not.toBeNull();
    }
    for (const table of [
      "payment_webhook_events",
      "vouchers",
      "voucher_batches",
      "rights_records",
      "video_jobs",
    ]) {
      const r = await u.client.from(table).select("*");
      expect(r.data ?? [], table).toEqual([]);
    }
  });
});
