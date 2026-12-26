import { describe, expect, it } from "vitest";
import { admin, anon } from "./helpers";

describe("shared rate limiter", () => {
  it("counts hits in one window, then refuses, with a retry delay", async () => {
    const key = `test:${crypto.randomUUID()}`;
    const hit = async () => {
      const { data, error } = await admin.rpc("rate_limit_hit", {
        p_key: key,
        p_limit: 2,
        p_window_ms: 60_000,
      });
      expect(error).toBeNull();
      return (data as { ok: boolean; retry_after_s: number }[])[0]!;
    };
    expect((await hit()).ok).toBe(true);
    expect((await hit()).ok).toBe(true);
    const third = await hit();
    expect(third.ok).toBe(false);
    expect(third.retry_after_s).toBeGreaterThan(0);
    await admin.from("rate_limits").delete().eq("key", key);
  });

  it("clients cannot call it or read the table", async () => {
    const { error } = await anon().rpc("rate_limit_hit", {
      p_key: "x",
      p_limit: 1,
      p_window_ms: 1000,
    });
    expect(error).not.toBeNull();
    const read = await anon().from("rate_limits").select("*");
    expect(read.data ?? []).toEqual([]);
  });
});
