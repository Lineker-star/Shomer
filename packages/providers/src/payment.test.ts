import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { MockPaymentProvider, NotchPayProvider } from "./payment";

const sign = (body: string, key: string) => createHmac("sha256", key).update(body).digest("hex");

describe("mock provider", () => {
  const p = new MockPaymentProvider("mock-secret-0123456789");
  it("accepts only correctly signed events", () => {
    const body = JSON.stringify({ id: "e1", status: "succeeded", reference: "r1" });
    const ev = p.verifyWebhook(body, new Headers({ "x-mock-signature": p.sign(body) }));
    expect(ev).toMatchObject({ eventId: "e1", status: "succeeded", reference: "r1" });
    expect(() => p.verifyWebhook(body, new Headers({ "x-mock-signature": "00" }))).toThrow(
      "BAD_SIGNATURE",
    );
    expect(() =>
      p.verifyWebhook(body + " ", new Headers({ "x-mock-signature": p.sign(body) })),
    ).toThrow();
    expect(p.testMode).toBe(true);
  });
});

describe("notchpay provider", () => {
  const hash = "hash-0123456789";
  it("verifies the signature and maps statuses", () => {
    const p = new NotchPayProvider({ publicKey: "sb.pk", webhookHash: hash });
    const body = JSON.stringify({
      id: "evt1",
      type: "payment.complete",
      data: {
        reference: "trx.1",
        merchant_reference: "ours-1",
        status: "complete",
        currency: "XAF",
      },
    });
    const ev = p.verifyWebhook(body, new Headers({ "x-notch-signature": sign(body, hash) }));
    expect(ev).toMatchObject({
      eventId: "evt1",
      status: "succeeded",
      reference: "ours-1",
      providerReference: "trx.1",
    });
    expect(ev.amountMinor).toBeNull();
    expect(() =>
      p.verifyWebhook(body, new Headers({ "x-notch-signature": sign(body, "other") })),
    ).toThrow("BAD_SIGNATURE");
    expect(p.testMode).toBe(true);
  });
  it("creates a mobile-money charge in two calls with major-unit amounts", async () => {
    const calls: { url: string; body: unknown }[] = [];
    const http = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify({ transaction: { reference: "trx.9" } }), { status: 200 });
    }) as unknown as typeof fetch;
    const p = new NotchPayProvider(
      { publicKey: "pk_live", webhookHash: hash, baseUrl: "https://n.test" },
      http,
    );
    const r = await p.createCheckout({
      reference: "ours-9",
      amountMinor: 2000,
      currency: "XAF",
      email: "a@b.c",
      description: "Standard",
      method: "mtn_momo",
      phone: "+237670000000",
      callbackUrl: "https://x/cb",
    });
    expect(r).toEqual({ providerReference: "trx.9", redirectUrl: null });
    expect(calls[0]!.body).toMatchObject({ amount: 2000, currency: "XAF", reference: "ours-9" });
    expect(calls[1]!.url).toBe("https://n.test/payments/trx.9");
    expect(calls[1]!.body).toEqual({ channel: "cm.mtn", data: { phone: "+237670000000" } });
    expect(p.testMode).toBe(false);
  });
  it("maps provider status on reconciliation", async () => {
    const http = (async () =>
      new Response(
        JSON.stringify({ transaction: { status: "failed", reference: "t" } }),
      )) as unknown as typeof fetch;
    const p = new NotchPayProvider({ publicKey: "pk", webhookHash: hash }, http);
    expect((await p.fetchPayment("t")).status).toBe("failed");
  });
});
