import { describe, expect, it } from "vitest";
import { buildCsp, securityHeaders } from "./security-headers";

describe("security headers", () => {
  const prod = {
    isDev: false,
    supabaseUrl: "https://abc.supabase.co",
    mediaOrigin: "https://media.example.com/x",
  };
  it("forbids framing, plugins and foreign form targets", () => {
    const csp = buildCsp(prod);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
  });
  it("allows only the configured origins to connect", () => {
    const csp = buildCsp(prod);
    expect(csp).toContain("https://abc.supabase.co");
    expect(csp).toContain("wss://abc.supabase.co");
    expect(csp).toContain("https://media.example.com");
    expect(csp).not.toContain("*");
  });
  it("only allows unsafe-eval in development", () => {
    expect(buildCsp(prod)).not.toContain("unsafe-eval");
    expect(buildCsp({ ...prod, isDev: true })).toContain("unsafe-eval");
  });
  it("sends HSTS only outside development", () => {
    expect(securityHeaders(prod).some((h) => h.key === "Strict-Transport-Security")).toBe(true);
    expect(
      securityHeaders({ ...prod, isDev: true }).some((h) => h.key === "Strict-Transport-Security"),
    ).toBe(false);
  });
});
