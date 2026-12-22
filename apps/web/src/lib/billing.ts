import "server-only";
import { createHash } from "node:crypto";
import {
  INTERVAL_DAYS,
  PENDING_EXPIRE_AFTER_MIN,
  PENDING_RECONCILE_AFTER_MIN,
  checkoutIdempotencyKey,
  generateVoucherCode,
  pickPrice,
  type Interval,
} from "@shomer/core";
import {
  MockPaymentProvider,
  CinetPayProvider,
  FlutterwaveProvider,
  NotchPayProvider,
  PaystackProvider,
  type PayMethod,
  type PaymentProvider,
  type VerifiedEvent,
} from "@shomer/providers";
import { getEnv } from "@/env";
import { adminClient } from "./supabase-server";

export class BillingError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}

/** Mock secret: derived outside production so development needs no extra variable. Never used in production. */
function mockSecret(): string {
  const env = getEnv();
  return createHash("sha256")
    .update(`shomer-dev-pay:${env.SUPABASE_SERVICE_ROLE_KEY ?? "none"}`)
    .digest("hex");
}

/** The first configured provider wins; `mock` is refused in production by env validation. */
export function getPaymentProvider(id?: string): PaymentProvider {
  const env = getEnv();
  const list = env.PAYMENT_PROVIDERS.split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const want = id ?? list.find((p) => p !== "mock") ?? "mock";
  if (want === "notchpay" && env.NOTCHPAY_PUBLIC_KEY && env.NOTCHPAY_WEBHOOK_HASH) {
    return new NotchPayProvider({
      publicKey: env.NOTCHPAY_PUBLIC_KEY,
      webhookHash: env.NOTCHPAY_WEBHOOK_HASH,
    });
  }
  if (want === "flutterwave" && env.FLUTTERWAVE_SECRET_KEY && env.FLUTTERWAVE_WEBHOOK_HASH) {
    return new FlutterwaveProvider({
      secretKey: env.FLUTTERWAVE_SECRET_KEY,
      webhookHash: env.FLUTTERWAVE_WEBHOOK_HASH,
    });
  }
  if (want === "paystack" && env.PAYSTACK_SECRET_KEY) {
    return new PaystackProvider({ secretKey: env.PAYSTACK_SECRET_KEY });
  }
  if (
    want === "cinetpay" &&
    env.CINETPAY_API_KEY &&
    env.CINETPAY_SITE_ID &&
    env.CINETPAY_SECRET_KEY
  ) {
    return new CinetPayProvider({
      apiKey: env.CINETPAY_API_KEY,
      siteId: env.CINETPAY_SITE_ID,
      secretKey: env.CINETPAY_SECRET_KEY,
    });
  }
  if (want === "mock" && env.APP_ENV !== "production") return new MockPaymentProvider(mockSecret());
  throw new BillingError("PROVIDER_UNAVAILABLE");
}

export function paymentsInTestMode(): boolean {
  try {
    return getPaymentProvider().testMode;
  } catch {
    return false;
  }
}

export interface CheckoutRequest {
  accountId: string;
  email: string;
  kind: "subscription" | "rental" | "purchase";
  planId?: string;
  titleId?: string;
  interval: Interval;
  currency: string;
  country?: string | null;
  method: PayMethod;
  phone?: string;
  callbackUrl: string;
  /** Promo code typed by the buyer; priced by the database, never by the client. */
  promo?: string;
  /** Buy this plan period as a gift: the payer gets a redeemable code instead of access. */
  gift?: { message?: string };
}

/** Creates the transaction on the server with a server-side price; the client never supplies an amount. */
export async function startCheckout(
  req: CheckoutRequest,
): Promise<{ txId: string; redirectUrl: string | null }> {
  const db = adminClient();
  if (!db) throw new BillingError("UNCONFIGURED");
  const env = getEnv();
  const provider = getPaymentProvider();

  let amountMinor: number;
  let description: string;
  const metadata: Record<string, unknown> = { interval: req.interval, method: req.method };
  let target: string;
  let promoTag = "";
  let giftId: string | null = null;

  if (req.kind === "subscription") {
    if (!req.planId) throw new BillingError("INVALID");
    const { data: plan } = await db
      .from("plans")
      .select(
        "id,name,is_active,seats,plan_prices(currency,country,interval,amount_minor,is_placeholder)",
      )
      .eq("id", req.planId)
      .maybeSingle();
    if (!plan?.is_active) throw new BillingError("NOT_FOUND");
    const row = pickPrice(
      plan.plan_prices.map((p) => ({
        currency: p.currency,
        country: p.country,
        interval: p.interval as Interval,
        amountMinor: p.amount_minor,
      })),
      req.currency,
      req.interval,
      req.country,
    );
    if (!row || row.amountMinor <= 0) throw new BillingError("NO_PRICE");
    const placeholder = plan.plan_prices.find(
      (p) => p.currency === req.currency && p.interval === req.interval,
    )?.is_placeholder;
    if (placeholder && env.APP_ENV === "production") throw new BillingError("PRICE_UNCONFIRMED");
    amountMinor = row.amountMinor;
    if (req.gift && plan.seats > 0) throw new BillingError("GIFT_NOT_AVAILABLE");
    if (req.promo?.trim()) {
      const q = await db.rpc("quote_promo", {
        p_code: req.promo,
        p_account: req.accountId,
        p_plan: plan.id,
        p_currency: req.currency,
        p_amount: row.amountMinor,
      });
      if (q.error || !q.data?.[0]) {
        const code = q.error?.message ?? "";
        throw new BillingError(/^PROMO_[A-Z_]+$/.test(code) ? code : "PROMO_INVALID");
      }
      amountMinor = row.amountMinor - Number(q.data[0].discount_minor);
      metadata.promo_id = q.data[0].promo_id;
      metadata.discount_minor = Number(q.data[0].discount_minor);
      promoTag = req.promo.trim().toUpperCase();
    } else {
      amountMinor = row.amountMinor;
    }
    description = plan.name;
    metadata.plan_id = plan.id;
    metadata.days = INTERVAL_DAYS[req.interval];
    target = plan.id;
  } else {
    if (!req.titleId) throw new BillingError("INVALID");
    const { data: rule } = await db
      .from("access_rules")
      .select("requirement,rental_hours,price_refs,titles(original_title,status)")
      .eq("title_id", req.titleId)
      .maybeSingle();
    if (!rule || rule.titles?.status !== "published" || rule.requirement !== req.kind) {
      throw new BillingError("NOT_FOUND");
    }
    const refs = rule.price_refs as Record<string, { minor?: number }> | null;
    const minor = refs?.[req.currency]?.minor;
    if (!minor || minor <= 0) throw new BillingError("NO_PRICE");
    amountMinor = minor;
    description = rule.titles?.original_title ?? "Shomerr";
    metadata.title_id = req.titleId;
    metadata.rental_hours = rule.rental_hours ?? 48;
    target = req.titleId;
  }

  const idem = checkoutIdempotencyKey({
    accountId: req.accountId,
    kind: req.kind,
    target: `${target}:${req.currency}:${req.interval}:${promoTag}:${req.gift ? "gift" : ""}`,
    now: new Date(),
  });
  const existing = await db
    .from("transactions")
    .select("id,status,metadata")
    .eq("idempotency_key", idem)
    .maybeSingle();
  if (existing.data?.status === "pending") {
    const again = (existing.data.metadata as { redirect_url?: string | null } | null)?.redirect_url;
    return { txId: existing.data.id, redirectUrl: again ?? null };
  }

  if (req.gift) {
    const g = await db
      .from("gifts")
      .insert({
        purchaser_id: req.accountId,
        plan_id: String(metadata.plan_id),
        days: Number(metadata.days),
        code: generateVoucherCode(),
        message: req.gift.message?.trim().slice(0, 200) || null,
      })
      .select("id")
      .single();
    if (g.error || !g.data) throw new BillingError("UNCONFIGURED");
    giftId = g.data.id;
    metadata.gift_id = giftId;
  }
  const { data: tx, error } = await db
    .from("transactions")
    .insert({
      account_id: req.accountId,
      provider: provider.id,
      idempotency_key: existing.data ? `${idem}:${Date.now()}` : idem,
      kind: req.kind,
      status: "pending",
      amount_minor: amountMinor,
      currency: req.currency,
      metadata: metadata as never,
    })
    .select("id")
    .single();
  if (error || !tx) {
    if (giftId) await db.from("gifts").delete().eq("id", giftId);
    throw new BillingError("UNCONFIGURED");
  }

  let redirectUrl: string | null = null;
  try {
    const res = await provider.createCheckout({
      reference: tx.id,
      amountMinor,
      currency: req.currency,
      email: req.email,
      description,
      method: req.method,
      ...(req.phone ? { phone: req.phone } : {}),
      // The provider sends the payer back to this transaction's status page.
      callbackUrl: req.callbackUrl.replace(/\/pending$/, `/pending/${tx.id}`),
    });
    redirectUrl =
      res.redirectUrl && res.redirectUrl.startsWith("https://") ? res.redirectUrl : null;
    await db
      .from("transactions")
      .update({
        provider_reference: res.providerReference,
        metadata: { ...metadata, redirect_url: res.redirectUrl } as never,
      })
      .eq("id", tx.id);
  } catch {
    await db.rpc("close_transaction", { p_tx: tx.id, p_status: "failed" });
    throw new BillingError("PROVIDER_ERROR");
  }
  return { txId: tx.id, redirectUrl };
}

export type EventOutcome = "fulfilled" | "closed" | "duplicate" | "ignored" | "unknown_reference";

/**
 * Applies a VERIFIED provider event. Idempotent twice over: the event id is unique per provider, and the
 * database function only fulfils a transaction that is still pending. Access is granted here and nowhere else.
 */
export async function applyProviderEvent(
  provider: string,
  ev: VerifiedEvent,
  raw: unknown,
): Promise<EventOutcome> {
  const db = adminClient();
  if (!db) throw new BillingError("UNCONFIGURED");
  const ins = await db
    .from("payment_webhook_events")
    .insert({ provider, event_id: ev.eventId, payload: raw as never })
    .select("id")
    .single();
  if (ins.error) {
    if (ins.error.code === "23505") return "duplicate";
    throw new BillingError("UNCONFIGURED");
  }
  const eventRowId = ins.data.id;
  const done = async (outcome: EventOutcome, error?: string) => {
    await db
      .from("payment_webhook_events")
      .update({ processed_at: new Date().toISOString(), ...(error ? { error } : {}) })
      .eq("id", eventRowId);
    return outcome;
  };

  const isUuid = /^[0-9a-f-]{36}$/i.test(ev.reference);
  const { data: tx } = await (
    isUuid
      ? db
          .from("transactions")
          .select("id,status,amount_minor,currency,provider")
          .eq("id", ev.reference)
      : db
          .from("transactions")
          .select("id,status,amount_minor,currency,provider")
          .eq("provider_reference", ev.providerReference ?? "-")
  )
    .eq("provider", provider)
    .maybeSingle();
  if (!tx) return done("unknown_reference", "UNKNOWN_REFERENCE");

  if (ev.status === "succeeded") {
    // If the provider states an amount it must match what we asked for.
    if (ev.amountMinor !== null && ev.amountMinor !== tx.amount_minor)
      return done("ignored", "AMOUNT_MISMATCH");
    if (ev.currency !== null && ev.currency.toUpperCase() !== tx.currency)
      return done("ignored", "CURRENCY_MISMATCH");
    const { data } = await db.rpc("fulfil_transaction", {
      p_tx: tx.id,
      p_provider_ref: ev.providerReference ?? undefined,
    });
    return done(data ? "fulfilled" : "duplicate");
  }
  if (ev.status === "failed" || ev.status === "cancelled" || ev.status === "expired") {
    await db.rpc("close_transaction", { p_tx: tx.id, p_status: ev.status });
    return done("closed");
  }
  return done("ignored");
}

/** Verifies the signature with the named provider, then applies the event. Throws BAD_SIGNATURE on forgery. */
export async function handleWebhook(
  providerId: string,
  rawBody: string,
  headers: Headers,
): Promise<EventOutcome> {
  const provider = getPaymentProvider(providerId);
  const ev = provider.verifyWebhook(rawBody, headers); // throws on a bad signature
  return applyProviderEvent(provider.id, ev, JSON.parse(rawBody));
}

/** Cron: ask the provider about stale pending payments; expire what is still pending after an hour. */
export async function reconcilePending(): Promise<{
  checked: number;
  fulfilled: number;
  expired: number;
}> {
  const db = adminClient();
  if (!db) throw new BillingError("UNCONFIGURED");
  const cutoff = new Date(Date.now() - PENDING_RECONCILE_AFTER_MIN * 60_000).toISOString();
  const { data } = await db
    .from("transactions")
    .select("id,provider,provider_reference,created_at,amount_minor,currency")
    .eq("status", "pending")
    .lt("created_at", cutoff)
    .neq("provider", "voucher")
    .limit(100);
  let fulfilled = 0;
  let expired = 0;
  for (const tx of data ?? []) {
    try {
      const p = getPaymentProvider(tx.provider);
      const st = tx.provider_reference
        ? await p.fetchPayment(tx.provider_reference)
        : { status: "pending" as const };
      if (st.status === "succeeded") {
        const { data: ok } = await db.rpc("fulfil_transaction", { p_tx: tx.id });
        if (ok) fulfilled += 1;
      } else if (st.status === "failed" || st.status === "cancelled" || st.status === "expired") {
        await db.rpc("close_transaction", { p_tx: tx.id, p_status: st.status });
      } else if (
        Date.now() - new Date(tx.created_at).getTime() >
        PENDING_EXPIRE_AFTER_MIN * 60_000
      ) {
        await db.rpc("close_transaction", { p_tx: tx.id, p_status: "expired" });
        expired += 1;
      }
    } catch {
      // Provider unreachable: try again on the next run.
    }
  }
  return { checked: data?.length ?? 0, fulfilled, expired };
}

/** Card checkout needs a provider with a hosted card page (Flutterwave/Paystack/CinetPay); NotchPay and the mock only do mobile money here. */
export function cardCheckoutAvailable(): boolean {
  try {
    const id = getPaymentProvider().id;
    return id === "flutterwave" || id === "paystack" || id === "cinetpay";
  } catch {
    return false;
  }
}
