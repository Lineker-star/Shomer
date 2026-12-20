import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  FlutterwaveProvider,
  MockPaymentProvider,
  NotchPayProvider,
  CinetPayProvider,
  PaystackProvider,
} from "./payment";
import { GenericDrmProvider, MockDrmProvider, createDrmProvider } from "./drm";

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

const input = {
  reference: "ours-1",
  amountMinor: 2000,
  currency: "NGN",
  email: "a@b.c",
  description: "Standard",
  method: "card" as const,
  callbackUrl: "https://x/cb",
};

describe("flutterwave provider", () => {
  const p = new FlutterwaveProvider({
    secretKey: "FLWSECK_TEST-x",
    webhookHash: "hash-0123456789",
  });
  const body = JSON.stringify({
    event: "charge.completed",
    data: {
      id: 77,
      tx_ref: "ours-1",
      flw_ref: "FLW1",
      status: "successful",
      amount: 20,
      currency: "NGN",
    },
  });
  it("checks the verif-hash header and maps the event, amount in minor units", () => {
    const ev = p.verifyWebhook(body, new Headers({ "verif-hash": "hash-0123456789" }));
    expect(ev).toMatchObject({
      eventId: "77:succeeded",
      status: "succeeded",
      reference: "ours-1",
      amountMinor: 2000,
      currency: "NGN",
    });
    expect(() => p.verifyWebhook(body, new Headers({ "verif-hash": "nope" }))).toThrow(
      "BAD_SIGNATURE",
    );
    expect(() => p.verifyWebhook(body, new Headers())).toThrow("BAD_SIGNATURE");
    expect(p.testMode).toBe(true);
  });
  it("creates a hosted checkout with a major-unit amount", async () => {
    let sent: Record<string, unknown> = {};
    const http = (async (_u: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return new Response(
        JSON.stringify({ status: "success", data: { link: "https://pay.test/l" } }),
      );
    }) as unknown as typeof fetch;
    const r = await new FlutterwaveProvider(
      { secretKey: "k", webhookHash: "h" },
      http,
    ).createCheckout(input);
    expect(r).toEqual({ providerReference: "ours-1", redirectUrl: "https://pay.test/l" });
    expect(sent).toMatchObject({ tx_ref: "ours-1", amount: 20, currency: "NGN" });
  });
});

describe("paystack provider", () => {
  const key = "sk_test_0123456789";
  const p = new PaystackProvider({ secretKey: key });
  const sig = (b: string) => createHmac("sha512", key).update(b).digest("hex");
  const body = JSON.stringify({
    event: "charge.success",
    data: { id: 5, reference: "ours-1", status: "success", amount: 2000, currency: "NGN" },
  });
  it("verifies the HMAC-SHA512 signature over the raw body", () => {
    const ev = p.verifyWebhook(body, new Headers({ "x-paystack-signature": sig(body) }));
    expect(ev).toMatchObject({
      eventId: "5:succeeded",
      status: "succeeded",
      reference: "ours-1",
      amountMinor: 2000,
    });
    expect(() => p.verifyWebhook(body, new Headers({ "x-paystack-signature": "00" }))).toThrow(
      "BAD_SIGNATURE",
    );
    expect(() =>
      p.verifyWebhook(body + " ", new Headers({ "x-paystack-signature": sig(body) })),
    ).toThrow("BAD_SIGNATURE");
    expect(p.testMode).toBe(true);
  });
  it("initialises in minor units and reconciles", async () => {
    let sent: Record<string, unknown> = {};
    const http = (async (u: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        sent = JSON.parse(String(init.body));
        return new Response(
          JSON.stringify({
            status: true,
            data: { authorization_url: "https://pay.test/p", reference: "ours-1" },
          }),
        );
      }
      return new Response(JSON.stringify({ data: { status: "abandoned", reference: "ours-1" } }));
    }) as unknown as typeof fetch;
    const prov = new PaystackProvider({ secretKey: key }, http);
    expect(await prov.createCheckout(input)).toEqual({
      providerReference: "ours-1",
      redirectUrl: "https://pay.test/p",
    });
    expect(sent).toMatchObject({ amount: 2000, currency: "NGN", reference: "ours-1" });
    expect((await prov.fetchPayment("ours-1")).status).toBe("cancelled");
  });
});

describe("cinetpay provider", () => {
  const cfg = { apiKey: "ak", siteId: "123", secretKey: "sk" };
  const ref = "0b1c2d3e-1111-4222-8333-444455556666";
  const fields: Record<string, string> = {
    cpm_site_id: "123",
    cpm_trans_id: ref.replace(/-/g, ""),
    cpm_trans_date: "2026-12-20",
    cpm_amount: "1000",
    cpm_currency: "XOF",
    signature: "s",
    payment_method: "OM",
    cel_phone_num: "",
    cpm_phone_prefixe: "225",
    cpm_language: "fr",
    cpm_version: "V2",
    cpm_payment_config: "SINGLE",
    cpm_page_action: "PAYMENT",
    cpm_custom: "",
    cpm_designation: "Shomer",
    cpm_error_message: "SUCCES",
    cpm_result: "00",
    cpm_payid: "P1",
  };
  const token = (f: Record<string, string>) =>
    createHmac("sha256", "sk")
      .update(
        [
          "cpm_site_id",
          "cpm_trans_id",
          "cpm_trans_date",
          "cpm_amount",
          "cpm_currency",
          "signature",
          "payment_method",
          "cel_phone_num",
          "cpm_phone_prefixe",
          "cpm_language",
          "cpm_version",
          "cpm_payment_config",
          "cpm_page_action",
          "cpm_custom",
          "cpm_designation",
          "cpm_error_message",
        ]
          .map((k) => f[k] ?? "")
          .join(""),
      )
      .digest("hex");
  const p = new CinetPayProvider(cfg);
  it("verifies x-token and restores our UUID reference", () => {
    const body = new URLSearchParams(fields).toString();
    const ev = p.verifyWebhook(body, new Headers({ "x-token": token(fields) }));
    expect(ev).toMatchObject({
      status: "succeeded",
      reference: ref,
      amountMinor: 1000,
      currency: "XOF",
    });
    expect(() => p.verifyWebhook(body, new Headers({ "x-token": "00" }))).toThrow("BAD_SIGNATURE");
    const tampered = new URLSearchParams({ ...fields, cpm_amount: "1" }).toString();
    expect(() => p.verifyWebhook(tampered, new Headers({ "x-token": token(fields) }))).toThrow(
      "BAD_SIGNATURE",
    );
    const other = { ...fields, cpm_site_id: "999" };
    expect(() =>
      p.verifyWebhook(
        new URLSearchParams(other).toString(),
        new Headers({ "x-token": token(other) }),
      ),
    ).toThrow("BAD_SIGNATURE");
  });
  it("creates a hosted payment and checks status", async () => {
    let sent: Record<string, unknown> = {};
    const http = (async (u: string, init?: RequestInit) => {
      sent = JSON.parse(String(init?.body));
      if (u.endsWith("/v2/payment"))
        return new Response(
          JSON.stringify({ code: "201", data: { payment_url: "https://pay.test/c" } }),
        );
      return new Response(JSON.stringify({ code: "00", data: { status: "ACCEPTED" } }));
    }) as unknown as typeof fetch;
    const prov = new CinetPayProvider(cfg, http);
    const r = await prov.createCheckout({
      ...input,
      reference: ref,
      currency: "XOF",
      amountMinor: 1000,
      callbackUrl: "https://x.test/en/checkout/pending/abc",
    });
    expect(r.redirectUrl).toBe("https://pay.test/c");
    expect(sent).toMatchObject({
      transaction_id: ref.replace(/-/g, ""),
      amount: 1000,
      site_id: "123",
      notify_url: "https://x.test/api/webhooks/cinetpay",
    });
    expect((await prov.fetchPayment(ref)).status).toBe("succeeded");
  });
});

describe("drm provider", () => {
  const ctx = { sessionId: "s1", assetId: "a1", expiresAt: 2_000_000_000 };
  it("signs a verifiable HS256 token and lists configured systems only", () => {
    const p = new GenericDrmProvider({ secret: "k", widevineUrl: "https://lic.test/wv" });
    const c = p.configFor(ctx);
    expect(c.systems).toEqual({ widevine: { licenseUrl: "https://lic.test/wv" } });
    const [h, b, sig] = c.token.split(".");
    expect(createHmac("sha256", "k").update(`${h}.${b}`).digest("base64url")).toBe(sig);
    expect(JSON.parse(Buffer.from(b!, "base64url").toString())).toEqual({
      sub: "s1",
      aid: "a1",
      exp: 2_000_000_000,
    });
  });
  it("fairplay needs both licence and certificate URLs", () => {
    const p = new GenericDrmProvider({ secret: "k", fairplayUrl: "https://lic.test/fp" });
    expect(p.configFor(ctx).systems).toEqual({});
  });
  it("factory: none in production without config, mock elsewhere, generic when configured", () => {
    expect(createDrmProvider({ appEnv: "production" })).toBeNull();
    expect(createDrmProvider({ appEnv: "development" })?.id).toBe("mock");
    expect(
      createDrmProvider({ appEnv: "production", secret: "k", widevineUrl: "https://x" })?.id,
    ).toBe("generic");
    expect(new MockDrmProvider().configFor().testMode).toBe(true);
  });
});
