import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anon, cleanup, createUser, type TestUser } from "./helpers";

let analyst: TestUser;
let support: TestUser;
let viewer: TestUser;

beforeAll(async () => {
  [analyst, support, viewer] = [
    await createUser(["analyst"]),
    await createUser(["support_agent"]),
    await createUser([]),
  ];
});
afterAll(cleanup);

describe("admin report functions", () => {
  it("analysts get the report and the engagement figures", async () => {
    const r = await analyst.client.rpc("admin_report", { p_days: 30 });
    expect(r.error).toBeNull();
    expect(r.data).toHaveProperty("revenue_by_day");
    const e = await analyst.client.rpc("admin_engagement", { p_days: 30 });
    expect(e.error).toBeNull();
    expect((e.data as { cohorts: unknown[] }).cohorts).toHaveLength(8);
    expect(e.data).toHaveProperty("mau");
  });
  it("other staff, viewers and anonymous callers are refused", async () => {
    for (const c of [support.client, viewer.client, anon()]) {
      expect((await c.rpc("admin_report", { p_days: 30 })).error).not.toBeNull();
      expect((await c.rpc("admin_engagement", { p_days: 30 })).error).not.toBeNull();
    }
  });
  it("the period is clamped to a year", async () => {
    const r = await analyst.client.rpc("admin_report", { p_days: 99999 });
    expect((r.data as { days: number }).days).toBe(365);
  });
});
