import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("./supabase-server", () => ({ adminClient: () => null }));

import { rateLimit } from "./ratelimit";

describe("rateLimit", () => {
  it("allows up to the limit then blocks, per key", async () => {
    const key = `k-${Math.random()}`;
    for (let i = 0; i < 3; i++) expect((await rateLimit(key, 3, 60_000)).ok).toBe(true);
    const blocked = await rateLimit(key, 3, 60_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterS).toBeGreaterThan(0);
    expect((await rateLimit(`other-${key}`, 3, 60_000)).ok).toBe(true);
  });
  it("opens a new window after it expires", async () => {
    const key = `w-${Math.random()}`;
    expect((await rateLimit(key, 1, 20)).ok).toBe(true);
    expect((await rateLimit(key, 1, 20)).ok).toBe(false);
    await new Promise((r) => setTimeout(r, 30));
    expect((await rateLimit(key, 1, 20)).ok).toBe(true);
  });
});
