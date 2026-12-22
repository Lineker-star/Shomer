import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {} }) }));
vi.mock("@/env", () => ({ getEnv: () => ({}) }));
vi.mock("../supabase-server", () => ({ adminClient: () => null }));

import { makeToken, maskEmail, tokenValid } from "./email-2fa";

describe("admin email 2FA cookie", () => {
  const user = "11111111-1111-1111-1111-111111111111";
  it("accepts a fresh token for the same user only", () => {
    const { value } = makeToken(user);
    expect(tokenValid(value, user)).toBe(true);
    expect(tokenValid(value, "22222222-2222-2222-2222-222222222222")).toBe(false);
  });
  it("rejects expired, tampered and empty tokens", () => {
    const { value } = makeToken(user, Date.now() - 9 * 3600_000);
    expect(tokenValid(value, user)).toBe(false);
    const fresh = makeToken(user).value;
    expect(tokenValid(fresh.replace(/.$/, fresh.endsWith("0") ? "1" : "0"), user)).toBe(false);
    expect(tokenValid(undefined, user)).toBe(false);
    expect(tokenValid("abc", user)).toBe(false);
  });
  it("masks the address", () => {
    expect(maskEmail("ztftechnologies@gmail.com")).toBe("z***@gmail.com");
  });
});
