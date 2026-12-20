import { describe, expect, it } from "vitest";
import { EnvError, parseEnv } from "./env";

describe("parseEnv", () => {
  it("accepts an empty development environment with defaults", () => {
    const env = parseEnv({});
    expect(env.APP_ENV).toBe("development");
    expect(env.VIDEO_PROVIDER).toBe("mock");
    expect(env.PAYMENT_PROVIDERS).toBe("mock");
  });

  it("treats empty strings from .env.example as unset", () => {
    expect(() => parseEnv({ NEXT_PUBLIC_SUPABASE_URL: "", VIDEO_PROVIDER: "" })).not.toThrow();
  });

  it("requires r2 settings only when VIDEO_PROVIDER=r2hls", () => {
    expect(() => parseEnv({ VIDEO_PROVIDER: "r2hls" })).toThrow(/R2_ACCOUNT_ID/);
  });

  it("forbids mock payments and mock video in production and lists names only", () => {
    const secret = "super-secret-value-123";
    try {
      parseEnv({
        APP_ENV: "production",
        PAYMENT_PROVIDERS: "mock",
        SUPABASE_SERVICE_ROLE_KEY: secret,
      });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(EnvError);
      const message = (e as Error).message;
      expect(message).toMatch(/PAYMENT_PROVIDERS must not include mock/);
      expect(message).toMatch(/NEXT_PUBLIC_SUPABASE_URL/);
      expect(message).not.toContain(secret);
    }
  });

  it("requires NotchPay keys when notchpay is enabled", () => {
    expect(() => parseEnv({ PAYMENT_PROVIDERS: "mock,notchpay" })).toThrow(/NOTCHPAY_PRIVATE_KEY/);
  });

  it("rejects unknown payment providers and bad locale", () => {
    expect(() => parseEnv({ PAYMENT_PROVIDERS: "bitcoin" })).toThrow(/unknown provider/);
    expect(() => parseEnv({ NEXT_PUBLIC_DEFAULT_LOCALE: "xx" })).toThrow(EnvError);
  });
});
