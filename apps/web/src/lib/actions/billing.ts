"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  hashVoucherCode,
  isValidVoucherFormat,
  normalizeVoucherCode,
  type Interval,
} from "@shomer/core";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { getEnv } from "@/env";
import { BillingError, applyProviderEvent, getPaymentProvider, startCheckout } from "../billing";
import { clientIp, rateLimit } from "../ratelimit";
import { getSession } from "../session";
import { adminClient, userClient } from "../supabase-server";
import { verifyTurnstile } from "../turnstile";
import { MockPaymentProvider } from "@shomer/providers";

const loc = (fd: FormData) => {
  const l = String(fd.get("locale") ?? "");
  return isLocale(l) ? l : DEFAULT_LOCALE;
};
const go = (locale: string, path: string, q: Record<string, string>): never =>
  redirect(`/${locale}${path}?${new URLSearchParams(q)}`);

const checkoutSchema = z.object({
  kind: z.enum(["subscription", "rental", "purchase"]),
  planId: z.uuid().optional(),
  titleId: z.uuid().optional(),
  interval: z.enum(["month", "year"]).default("month"),
  currency: z.string().regex(/^[A-Z]{3}$/),
  method: z.enum(["mtn_momo", "orange_money", "card"]),
  promo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,24}$/)
    .optional(),
  gift: z.boolean().default(false),
  message: z.string().trim().max(200).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^\+?\d{8,15}$/)
    .optional(),
});

/** Creates the checkout on the server (price from the database, never from the form) and goes to the waiting screen. */
export async function checkoutAction(fd: FormData) {
  const locale = loc(fd);
  const session = await getSession();
  if (!session) redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/pricing`)}`);
  const back = String(fd.get("back") ?? "/pricing");
  const backPath = back.startsWith("/") && !back.startsWith("//") ? back : "/pricing";
  const parsed = checkoutSchema.safeParse({
    kind: fd.get("kind"),
    planId: fd.get("planId") || undefined,
    titleId: fd.get("titleId") || undefined,
    interval: fd.get("interval") || undefined,
    currency: String(fd.get("currency") ?? "").toUpperCase(),
    method: fd.get("method"),
    phone: String(fd.get("phone") ?? "").replace(/[\s-]/g, "") || undefined,
    promo: String(fd.get("promo") ?? "").trim() || undefined,
    gift: fd.get("gift") === "1",
    message: String(fd.get("message") ?? "") || undefined,
  });
  if (!parsed.success) return go(locale, backPath, { err: "invalid" });
  const d = parsed.data;
  if (d.method !== "card" && !d.phone) return go(locale, backPath, { err: "phone" });
  const ip = await clientIp();
  if (
    !(await rateLimit(`co:${session.userId}`, 10, 60_000)).ok ||
    !(await rateLimit(`coip:${ip}`, 30, 60_000)).ok
  ) {
    return go(locale, backPath, { err: "rate" });
  }
  let txId: string;
  let hosted: string | null = null;
  try {
    ({ txId, redirectUrl: hosted } = await startCheckout({
      accountId: session.userId,
      email: session.email,
      kind: d.kind,
      ...(d.planId ? { planId: d.planId } : {}),
      ...(d.titleId ? { titleId: d.titleId } : {}),
      interval: d.interval as Interval,
      currency: d.currency,
      method: d.method,
      ...(d.phone ? { phone: d.phone } : {}),
      ...(d.promo ? { promo: d.promo } : {}),
      ...(d.gift ? { gift: { message: d.message } } : {}),
      callbackUrl: `${getEnv().NEXT_PUBLIC_APP_URL}/${locale}/checkout/${"pending"}`,
    }));
  } catch (e) {
    return go(locale, backPath, { err: e instanceof BillingError ? e.code : "PROVIDER_ERROR" });
  }
  // Access is granted by the verified webhook, never by this redirect. Card payments continue on the provider's hosted page.
  if (hosted) redirect(hosted);
  redirect(`/${locale}/checkout/pending/${txId}`);
}

/** TEST MODE only: plays the provider by sending a correctly SIGNED event through the real webhook path. */
export async function simulatePaymentAction(fd: FormData) {
  const locale = loc(fd);
  const session = await getSession();
  const db = await userClient();
  if (!session || !db) redirect(`/${locale}/sign-in`);
  const id = z.uuid().safeParse(fd.get("txId"));
  const outcome = z.enum(["succeeded", "failed"]).safeParse(fd.get("outcome"));
  if (!id.success || !outcome.success) redirect(`/${locale}/pricing`);
  const provider = getPaymentProvider("mock");
  if (!(provider instanceof MockPaymentProvider) || getEnv().APP_ENV === "production") {
    redirect(`/${locale}/pricing`);
  }
  const { data: tx } = await db
    .from("transactions")
    .select("id,amount_minor,currency,provider")
    .eq("id", id.data)
    .maybeSingle();
  if (!tx || tx.provider !== "mock") redirect(`/${locale}/pricing`);
  const raw = JSON.stringify({
    id: `evt_${crypto.randomUUID()}`,
    status: outcome.data,
    reference: tx.id,
    amountMinor: tx.amount_minor,
    currency: tx.currency,
  });
  const ev = provider.verifyWebhook(
    raw,
    new Headers({ [MockPaymentProvider.HEADER]: provider.sign(raw) }),
  );
  await applyProviderEvent("mock", ev, JSON.parse(raw));
  redirect(`/${locale}/checkout/pending/${tx.id}`);
}

const VOUCHER_ERRORS: Record<string, string> = {
  VOUCHER_INVALID: "voucherInvalid",
  VOUCHER_USED: "voucherUsed",
  VOUCHER_EXPIRED: "voucherExpired",
};

export async function redeemVoucherAction(fd: FormData) {
  const locale = loc(fd);
  const session = await getSession();
  if (!session)
    redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/account/billing`)}`);
  const ip = await clientIp();
  if (
    !(await rateLimit(`vr:${session.userId}`, 5, 10 * 60_000)).ok ||
    !(await rateLimit(`vrip:${ip}`, 20, 10 * 60_000)).ok
  ) {
    return go(locale, "/account/billing", { err: "rate" });
  }
  if (!(await verifyTurnstile(String(fd.get("cf-turnstile-response") ?? "") || null, ip))) {
    return go(locale, "/account/billing", { err: "captcha" });
  }
  const code = normalizeVoucherCode(String(fd.get("code") ?? ""));
  if (!isValidVoucherFormat(code)) return go(locale, "/account/billing", { err: "voucherInvalid" });
  const db = adminClient();
  if (!db) return go(locale, "/account/billing", { err: "generic" });
  const { error } = await db.rpc("redeem_voucher", {
    p_account: session.userId,
    p_code_hash: await hashVoucherCode(code),
  });
  if (error?.message === "VOUCHER_INVALID") {
    // Not a printed voucher: it may be a gift code bought on the website.
    const gift = await db.rpc("redeem_gift", { p_account: session.userId, p_code: code });
    if (!gift.error) return go(locale, "/account/billing", { ok: "gift" });
    return go(locale, "/account/billing", {
      err: gift.error.message === "GIFT_USED" ? "voucherUsed" : "voucherInvalid",
    });
  }
  if (error)
    return go(locale, "/account/billing", { err: VOUCHER_ERRORS[error.message] ?? "generic" });
  return go(locale, "/account/billing", { ok: "voucher" });
}

/** Stops renewal reminders and lets the plan run to the end of the paid period. */
export async function cancelSubscriptionAction(fd: FormData) {
  const locale = loc(fd);
  const session = await getSession();
  const db = adminClient();
  if (!session || !db) redirect(`/${locale}/sign-in`);
  const resume = fd.get("resume") === "1";
  await db
    .from("subscriptions")
    .update({ cancel_at_period_end: !resume })
    .eq("account_id", session.userId)
    .in("status", ["active", "grace"]);
  return go(locale, "/account/billing", { ok: resume ? "resumed" : "cancelled" });
}
