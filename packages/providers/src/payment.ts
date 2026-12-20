import { createHmac, timingSafeEqual } from "node:crypto";
import { fromMinorUnits } from "@shomer/core";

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
  readonly id: "mock" | "notchpay";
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
