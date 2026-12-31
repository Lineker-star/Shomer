import { createHash, randomBytes } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createUser } from "./helpers";

afterAll(cleanup);

describe("scheduled-job tickets", () => {
  it("a ticket works once, an unknown or old one never", async () => {
    const make = async (created = new Date()) => {
      const token = randomBytes(32).toString("hex");
      const token_hash = createHash("sha256").update(token).digest("hex");
      const r = await admin
        .from("cron_tickets")
        .insert({ token_hash, created_at: created.toISOString() });
      expect(r.error).toBeNull();
      return token;
    };
    const use = async (t: string) => (await admin.rpc("use_cron_ticket", { p_token: t })).data;
    const good = await make();
    expect(await use(good)).toBe(true);
    expect(await use(good)).toBe(false);
    expect(await use(randomBytes(32).toString("hex"))).toBe(false);
    expect(await use(await make(new Date(Date.now() - 6 * 60_000)))).toBe(false);
  });

  it("is closed to guests and members", async () => {
    const u = await createUser();
    for (const c of [anon(), u.client]) {
      expect((await c.from("cron_tickets").select("*")).error).not.toBeNull();
      expect((await c.rpc("use_cron_ticket", { p_token: "x" })).error).not.toBeNull();
      expect((await c.rpc("call_app_maintenance" as never)).error).not.toBeNull();
    }
  });
});
