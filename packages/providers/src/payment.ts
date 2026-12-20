import { createHmac, timingSafeEqual } from "node:crypto";
import { fromMinorUnits, toMinorUnits } from "@shomer/core";

export type PayMethod = "mtn_momo" | "orange_money" | "card";
export type ProviderStatus = "pending" | "succeeded" | "failed" | "cancelled" | "expired";

export interface CheckoutInput {
  /** Our transaction reference (unique per attempt). */
  reference: string;
  amountMinor: number;
  currency: string;
  email: string;
  description: string;
  method: PayMethod;
  phone?: string;
  callbackUrl: string;
}
export interface CheckoutResult {
  providerReference: string;
  /** Where to send the payer, when the provider hosts a page. Mobile-money push flows have none. */
  redirectUrl: string | null;
}
export interface VerifiedEvent {
  /** Provider's unique event id (idempotency of webhook processing). */
  eventId: string;
  status: ProviderStatus;
  /** Our reference. */
  reference: string;
  providerReference: string | null;
  amountMinor: number | null;
  currency: string | null;
}
export interface ProviderPaymentStatus {
  status: ProviderStatus;
  providerReference: string | null;
}

export interface PaymentProvider {
  readonly id: "mock" | "notchpay" | "flutterwave" | "paystack" | "cinetpay";
  readonly testMode: boolean;
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
  /** Throws when the signature is wrong. Never trusts the body before the signature check. */
  verifyWebhook(rawBody: string, headers: Headers): VerifiedEvent;
  fetchPayment(reference: string): Promise<ProviderPaymentStatus>;
}

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Deterministic test provider: nothing is charged. Events are signed with a local secret. */
export class MockPaymentProvider implements PaymentProvider {
  readonly id = "mock" as const;
  readonly testMode = true;
  static readonly HEADER = "x-mock-signature";
  constructor(private readonly secret: string) {}

  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    return { providerReference: `mock_${input.reference}`, redirectUrl: null };
  }
  sign(rawBody: string): string {
    return createHmac("sha256", this.secret).update(rawBody).digest("hex");
  }
  verifyWebhook(rawBody: string, headers: Headers): VerifiedEvent {
    const sig = headers.get(MockPaymentProvider.HEADER) ?? "";
    if (!safeEqual(sig, this.sign(rawBody))) throw new Error("BAD_SIGNATURE");
    const b = JSON.parse(rawBody) as {
      id: string;
      status: ProviderStatus;
      reference: string;
      amountMinor?: number;
      currency?: string;
    };
    return {
      eventId: b.id,
      status: b.status,
      reference: b.reference,
      providerReference: `mock_${b.reference}`,
      amountMinor: b.amountMinor ?? null,
      currency: b.currency ?? null,
    };
  }
  async fetchPayment(): Promise<ProviderPaymentStatus> {
    return { status: "pending", providerReference: null }; // the mock only moves via signed events
  }
}

type Fetch = typeof fetch;

/**
 * NotchPay (MTN MoMo / Orange Money, Cameroon). Written from NotchPay's public documentation and NOT yet
 * exercised against the sandbox (owner must add sandbox keys); the unit tests cover signature checks and mapping.
 */
export class NotchPayProvider implements PaymentProvider {
  readonly id = "notchpay" as const;
  readonly testMode: boolean;
  constructor(
    private readonly cfg: { publicKey: string; webhookHash: string; baseUrl?: string },
    private readonly http: Fetch = fetch,
  ) {
    this.testMode = cfg.publicKey.startsWith("sb.") || cfg.publicKey.includes("test");
  }
  private get base() {
    return this.cfg.baseUrl ?? "https://api.notchpay.co";
  }
  private headers() {
    return {
      Authorization: this.cfg.publicKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    };
  }

  async createCheckout(i: CheckoutInput): Promise<CheckoutResult> {
    const init = await this.http(`${this.base}/payments`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        amount: fromMinorUnits(i.amountMinor, i.currency),
        currency: i.currency,
        email: i.email,
        reference: i.reference,
        description: i.description,
        callback: i.callbackUrl,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const j = (await init.json()) as {
      transaction?: { reference?: string };
      authorization_url?: string;
    };
    if (!init.ok || !j.transaction?.reference) throw new Error("PROVIDER_ERROR");
    const providerReference = j.transaction.reference;
    if (i.method === "card" || !i.phone) {
      return { providerReference, redirectUrl: j.authorization_url ?? null };
    }
    // Direct mobile-money charge: the payer approves the push on their phone.
    const channel = i.method === "mtn_momo" ? "cm.mtn" : "cm.orange";
    const pay = await this.http(`${this.base}/payments/${encodeURIComponent(providerReference)}`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ channel, data: { phone: i.phone } }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!pay.ok) throw new Error("PROVIDER_ERROR");
    return { providerReference, redirectUrl: null };
  }

  private static map(s: string | undefined): ProviderStatus {
    switch (s) {
      case "complete":
        return "succeeded";
      case "failed":
        return "failed";
      case "canceled":
      case "cancelled":
        return "cancelled";
      case "expired":
        return "expired";
      default:
        return "pending";
    }
  }

  verifyWebhook(rawBody: string, headers: Headers): VerifiedEvent {
    const sig = headers.get("x-notch-signature") ?? "";
    const expected = createHmac("sha256", this.cfg.webhookHash).update(rawBody).digest("hex");
    if (!safeEqual(sig, expected)) throw new Error("BAD_SIGNATURE");
    const b = JSON.parse(rawBody) as {
      id?: string;
      type?: string;
      data?: {
        reference?: string;
        merchant_reference?: string;
        status?: string;
        amount?: number;
        currency?: string;
        trxref?: string;
      };
    };
    const d = b.data ?? {};
    const status = NotchPayProvider.map(
      d.status ?? (b.type === "payment.complete" ? "complete" : b.type?.replace("payment.", "")),
    );
    return {
      eventId: b.id ?? `${d.reference}:${status}`,
      status,
      reference: d.merchant_reference ?? d.reference ?? "",
      providerReference: d.reference ?? d.trxref ?? null,
      amountMinor: null, // amounts are verified against our own transaction row, never trusted from the payload
      currency: d.currency ?? null,
    };
  }

  async fetchPayment(reference: string): Promise<ProviderPaymentStatus> {
    const r = await this.http(`${this.base}/payments/${encodeURIComponent(reference)}`, {
      headers: this.headers(),
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) throw new Error("PROVIDER_ERROR");
    const j = (await r.json()) as { transaction?: { status?: string; reference?: string } };
    return {
      status: NotchPayProvider.map(j.transaction?.status),
      providerReference: j.transaction?.reference ?? null,
    };
  }
}

/**
 * Flutterwave Standard (hosted checkout page; card, mobile money, bank in many African countries).
 * Written from Flutterwave's public v3 documentation, NOT yet run against its sandbox. The webhook is authenticated by the
 * "verif-hash" header, which must equal the secret hash configured in the dashboard.
 */
export class FlutterwaveProvider implements PaymentProvider {
  readonly id = "flutterwave" as const;
  readonly testMode: boolean;
  constructor(
    private readonly cfg: { secretKey: string; webhookHash: string; baseUrl?: string },
    private readonly http: Fetch = fetch,
  ) {
    this.testMode = cfg.secretKey.startsWith("FLWSECK_TEST") || cfg.secretKey.includes("TEST");
  }
  private get base() {
    return this.cfg.baseUrl ?? "https://api.flutterwave.com";
  }
  private headers() {
    return { Authorization: `Bearer ${this.cfg.secretKey}`, "Content-Type": "application/json" };
  }
  async createCheckout(i: CheckoutInput): Promise<CheckoutResult> {
    const r = await this.http(`${this.base}/v3/payments`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        tx_ref: i.reference,
        amount: fromMinorUnits(i.amountMinor, i.currency),
        currency: i.currency,
        redirect_url: i.callbackUrl,
        customer: { email: i.email, ...(i.phone ? { phonenumber: i.phone } : {}) },
        customizations: { title: "Shomer", description: i.description },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const j = (await r.json()) as { status?: string; data?: { link?: string } };
    if (!r.ok || j.status !== "success" || !j.data?.link) throw new Error("PROVIDER_ERROR");
    return { providerReference: i.reference, redirectUrl: j.data.link };
  }
  private static map(s: string | undefined): ProviderStatus {
    switch ((s ?? "").toLowerCase()) {
      case "successful":
      case "completed":
        return "succeeded";
      case "failed":
        return "failed";
      case "cancelled":
        return "cancelled";
      default:
        return "pending";
    }
  }
  verifyWebhook(rawBody: string, headers: Headers): VerifiedEvent {
    if (!safeEqual(headers.get("verif-hash") ?? "", this.cfg.webhookHash))
      throw new Error("BAD_SIGNATURE");
    const b = JSON.parse(rawBody) as {
      event?: string;
      data?: {
        id?: number | string;
        tx_ref?: string;
        flw_ref?: string;
        status?: string;
        amount?: number;
        currency?: string;
      };
    };
    const d = b.data ?? {};
    const status = FlutterwaveProvider.map(d.status);
    return {
      eventId: `${d.id ?? d.tx_ref}:${status}`,
      status,
      reference: d.tx_ref ?? "",
      providerReference: d.flw_ref ?? (d.id !== undefined ? String(d.id) : null),
      amountMinor: d.amount !== undefined && d.currency ? toMinorUnits(d.amount, d.currency) : null,
      currency: d.currency ?? null,
    };
  }
  async fetchPayment(reference: string): Promise<ProviderPaymentStatus> {
    const r = await this.http(
      `${this.base}/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`,
      { headers: this.headers(), signal: AbortSignal.timeout(15_000) },
    );
    if (!r.ok) throw new Error("PROVIDER_ERROR");
    const j = (await r.json()) as { data?: { status?: string; flw_ref?: string } };
    return {
      status: FlutterwaveProvider.map(j.data?.status),
      providerReference: j.data?.flw_ref ?? null,
    };
  }
}

/**
 * Paystack (hosted checkout; NGN, GHS, ZAR, KES, USD...). Written from Paystack's public documentation, NOT yet run against
 * its sandbox. Webhooks carry "x-paystack-signature" = HMAC-SHA512 of the raw body with the secret key.
 */
export class PaystackProvider implements PaymentProvider {
  readonly id = "paystack" as const;
  readonly testMode: boolean;
  constructor(
    private readonly cfg: { secretKey: string; baseUrl?: string },
    private readonly http: Fetch = fetch,
  ) {
    this.testMode = cfg.secretKey.startsWith("sk_test");
  }
  private get base() {
    return this.cfg.baseUrl ?? "https://api.paystack.co";
  }
  private headers() {
    return { Authorization: `Bearer ${this.cfg.secretKey}`, "Content-Type": "application/json" };
  }
  async createCheckout(i: CheckoutInput): Promise<CheckoutResult> {
    const r = await this.http(`${this.base}/transaction/initialize`, {
      method: "POST",
      headers: this.headers(),
      // Paystack takes the amount in the currency's subunit, which is our minor unit.
      body: JSON.stringify({
        email: i.email,
        amount: i.amountMinor,
        currency: i.currency,
        reference: i.reference,
        callback_url: i.callbackUrl,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const j = (await r.json()) as {
      status?: boolean;
      data?: { authorization_url?: string; reference?: string };
    };
    if (!r.ok || !j.status || !j.data?.authorization_url) throw new Error("PROVIDER_ERROR");
    return {
      providerReference: j.data.reference ?? i.reference,
      redirectUrl: j.data.authorization_url,
    };
  }
  private static map(s: string | undefined): ProviderStatus {
    switch ((s ?? "").toLowerCase()) {
      case "success":
        return "succeeded";
      case "failed":
        return "failed";
      case "abandoned":
        return "cancelled";
      default:
        return "pending";
    }
  }
  verifyWebhook(rawBody: string, headers: Headers): VerifiedEvent {
    const expected = createHmac("sha512", this.cfg.secretKey).update(rawBody).digest("hex");
    if (!safeEqual(headers.get("x-paystack-signature") ?? "", expected))
      throw new Error("BAD_SIGNATURE");
    const b = JSON.parse(rawBody) as {
      event?: string;
      data?: {
        id?: number;
        reference?: string;
        status?: string;
        amount?: number;
        currency?: string;
      };
    };
    const d = b.data ?? {};
    const status = PaystackProvider.map(
      b.event === "charge.success" ? "success" : b.event === "charge.failed" ? "failed" : d.status,
    );
    return {
      eventId: `${d.id ?? d.reference}:${status}`,
      status,
      reference: d.reference ?? "",
      providerReference: d.reference ?? null,
      amountMinor: typeof d.amount === "number" ? d.amount : null,
      currency: d.currency ?? null,
    };
  }
  async fetchPayment(reference: string): Promise<ProviderPaymentStatus> {
    const r = await this.http(`${this.base}/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: this.headers(),
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) throw new Error("PROVIDER_ERROR");
    const j = (await r.json()) as { data?: { status?: string; reference?: string } };
    return {
      status: PaystackProvider.map(j.data?.status),
      providerReference: j.data?.reference ?? null,
    };
  }
}

/**
 * CinetPay (hosted checkout; XOF, XAF, CDF, GNF; mobile money and cards). Written from CinetPay's public v2 documentation,
 * NOT yet run against its sandbox. Its transaction ids must be alphanumeric, so our UUID reference is sent without hyphens
 * and restored on the way back. The webhook is form-encoded with an "x-token" header: HMAC-SHA256 (secret key) over the
 * concatenated notification fields. The body is never trusted for the outcome: the caller re-checks with fetchPayment.
 */
export class CinetPayProvider implements PaymentProvider {
  readonly id = "cinetpay" as const;
  readonly testMode: boolean;
  constructor(
    private readonly cfg: { apiKey: string; siteId: string; secretKey: string; baseUrl?: string },
    private readonly http: Fetch = fetch,
  ) {
    // CinetPay has no key prefix for sandbox; sandbox accounts are separate sites, so we cannot detect it. Be conservative.
    this.testMode = false;
  }
  private get base() {
    return this.cfg.baseUrl ?? "https://api-checkout.cinetpay.com";
  }
  private static toTx = (ref: string) => ref.replace(/-/g, "");
  private static fromTx = (tx: string) =>
    /^[0-9a-f]{32}$/i.test(tx)
      ? `${tx.slice(0, 8)}-${tx.slice(8, 12)}-${tx.slice(12, 16)}-${tx.slice(16, 20)}-${tx.slice(20)}`
      : tx;
  async createCheckout(i: CheckoutInput): Promise<CheckoutResult> {
    const tx = CinetPayProvider.toTx(i.reference);
    const r = await this.http(`${this.base}/v2/payment`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        apikey: this.cfg.apiKey,
        site_id: this.cfg.siteId,
        transaction_id: tx,
        amount: fromMinorUnits(i.amountMinor, i.currency),
        currency: i.currency,
        description: i.description.slice(0, 120),
        notify_url: `${new URL(i.callbackUrl).origin}/api/webhooks/cinetpay`,
        return_url: i.callbackUrl,
        channels: i.method === "card" ? "CREDIT_CARD" : "MOBILE_MONEY",
        lang: "fr",
        customer_id: tx.slice(0, 12),
        customer_name: "Shomer",
        customer_surname: "Viewer",
        customer_email: i.email,
        ...(i.phone ? { customer_phone_number: i.phone } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const j = (await r.json()) as { code?: string; data?: { payment_url?: string } };
    if (!r.ok || j.code !== "201" || !j.data?.payment_url) throw new Error("PROVIDER_ERROR");
    return { providerReference: tx, redirectUrl: j.data.payment_url };
  }
  private static map(s: string | undefined): ProviderStatus {
    switch ((s ?? "").toUpperCase()) {
      case "ACCEPTED":
      case "00":
        return "succeeded";
      case "REFUSED":
        return "failed";
      case "CANCELED":
      case "CANCELLED":
        return "cancelled";
      default:
        return "pending";
    }
  }
  verifyWebhook(rawBody: string, headers: Headers): VerifiedEvent {
    const p = new URLSearchParams(rawBody);
    const g = (k: string) => p.get(k) ?? "";
    const concat = [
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
      .map(g)
      .join("");
    const expected = createHmac("sha256", this.cfg.secretKey).update(concat).digest("hex");
    if (!safeEqual(headers.get("x-token") ?? "", expected)) throw new Error("BAD_SIGNATURE");
    if (g("cpm_site_id") !== this.cfg.siteId) throw new Error("BAD_SIGNATURE");
    const status = p.has("cpm_result") ? CinetPayProvider.map(g("cpm_result")) : "pending";
    const amount = Number(g("cpm_amount"));
    const currency = g("cpm_currency") || null;
    return {
      eventId: `${g("cpm_trans_id")}:${g("cpm_payid") || status}`,
      status,
      reference: CinetPayProvider.fromTx(g("cpm_trans_id")),
      providerReference: g("cpm_payid") || g("cpm_trans_id") || null,
      amountMinor: Number.isFinite(amount) && currency ? toMinorUnits(amount, currency) : null,
      currency,
    };
  }
  async fetchPayment(reference: string): Promise<ProviderPaymentStatus> {
    const tx = CinetPayProvider.toTx(reference);
    const r = await this.http(`${this.base}/v2/payment/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        apikey: this.cfg.apiKey,
        site_id: this.cfg.siteId,
        transaction_id: tx,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) throw new Error("PROVIDER_ERROR");
    const j = (await r.json()) as { data?: { status?: string; payment_method?: string } };
    return { status: CinetPayProvider.map(j.data?.status), providerReference: tx };
  }
}
