import { describe, expect, it } from "vitest";
import { admin, anon } from "./helpers";

describe("database security audit", () => {
  it("every public table has row-level security and anon cannot write anywhere", async () => {
    const { data, error } = await admin.rpc("security_audit");
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });
  it("the audit function is not callable by anonymous clients", async () => {
    expect((await anon().rpc("security_audit")).error).not.toBeNull();
  });
});
