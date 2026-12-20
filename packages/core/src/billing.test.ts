import { describe, expect, it } from "vitest";
import {
  canTransition,
  checkoutIdempotencyKey,
  chooseCurrency,
  pickPrice,
  reminderDue,
  subscriptionPhase,
} from "./billing";

const d = (s: string) => new Date(s);

describe("transaction states", () => {
  it("allows the real lifecycle and nothing else", () => {
    expect(canTransition("pending", "succeeded")).toBe(true);
    expect(canTransition("expired", "succeeded")).toBe(true); // late mobile-money confirmation
    expect(canTransition("succeeded", "refunded")).toBe(true);
    expect(canTransition("failed", "succeeded")).toBe(false);
    expect(canTransition("refunded", "succeeded")).toBe(false);
    expect(canTransition("succeeded", "pending")).toBe(false);
  });
});

describe("subscriptionPhase", () => {
  const end = d("2026-12-20T00:00:00Z");
  it("is active until the period ends, then grace, then expired", () => {
    const sub = { currentPeriodEnd: end, cancelAtPeriodEnd: false };
    expect(subscriptionPhase(sub, d("2026-12-19T23:59:59Z"))).toBe("active");
    expect(subscriptionPhase(sub, d("2026-12-22T00:00:00Z"))).toBe("grace");
    expect(subscriptionPhase(sub, d("2026-12-23T00:00:00Z"))).toBe("expired");
  });
  it("has no grace when the user cancelled", () => {
    expect(
      subscriptionPhase(
        { currentPeriodEnd: end, cancelAtPeriodEnd: true },
        d("2026-12-20T01:00:00Z"),
      ),
    ).toBe("expired");
  });
});

describe("reminders", () => {
  const end = d("2026-12-20T12:00:00Z");
  it("fires at 3 days and 1 day, not before or after", () => {
    expect(reminderDue(end, d("2026-12-10T12:00:00Z"))).toBeNull();
    expect(reminderDue(end, d("2026-12-17T13:00:00Z"))).toBe("3d");
    expect(reminderDue(end, d("2026-12-19T13:00:00Z"))).toBe("1d");
    expect(reminderDue(end, d("2026-12-20T13:00:00Z"))).toBeNull();
  });
});

describe("prices and currency", () => {
  const prices = [
    { currency: "XAF", country: null, interval: "month" as const, amountMinor: 2000 },
    { currency: "XAF", country: "CM", interval: "month" as const, amountMinor: 1500 },
    { currency: "EUR", country: null, interval: "month" as const, amountMinor: 399 },
  ];
  it("prefers a country price, falls back to the general price", () => {
    expect(pickPrice(prices, "XAF", "month", "CM")?.amountMinor).toBe(1500);
    expect(pickPrice(prices, "XAF", "month", "GA")?.amountMinor).toBe(2000);
    expect(pickPrice(prices, "EUR", "year")).toBeNull();
  });
  it("chooses requested, then country, then first available", () => {
    expect(chooseCurrency(["XAF", "EUR"], "eur", "CM")).toBe("EUR");
    expect(chooseCurrency(["XAF", "EUR"], null, "CM")).toBe("XAF");
    expect(chooseCurrency(["EUR", "USD"], "XAF", "CM")).toBe("EUR");
    expect(chooseCurrency([], "XAF")).toBeNull();
  });
  it("makes one idempotency key per attempt per hour", () => {
    const a = checkoutIdempotencyKey({
      accountId: "u",
      kind: "subscription",
      target: "p",
      now: d("2026-12-20T10:05:00Z"),
    });
    const b = checkoutIdempotencyKey({
      accountId: "u",
      kind: "subscription",
      target: "p",
      now: d("2026-12-20T10:55:00Z"),
    });
    const c = checkoutIdempotencyKey({
      accountId: "u",
      kind: "subscription",
      target: "p",
      now: d("2026-12-20T11:05:00Z"),
    });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});
