import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { chooseCurrency, formatMoney, pickPrice, type Interval } from "@shomer/core";
import { Field, inputClass, Notice, SubmitButton } from "@/components/forms";
import { TestModeBanner } from "@/components/TestModeBanner";
import { checkoutAction } from "@/lib/actions/billing";
import { cardCheckoutAvailable } from "@/lib/billing";
import { first } from "@/lib/auth-errors";
import { pageMetadata } from "@/lib/seo";
import { visitorCountry } from "@/lib/country";
import { requireSession } from "@/lib/session";
import { publicClient } from "@/lib/supabase";
import { adminClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string; planId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Billing" });
  return pageMetadata({ locale, path: "/checkout", title: t("checkout.title"), noindex: true });
}

export default async function CheckoutPage({ params, searchParams }: Props) {
  const cardOk = cardCheckoutAvailable();
  const { locale, planId } = await params;
  setRequestLocale(locale);
  if (!/^[0-9a-f-]{36}$/i.test(planId)) notFound();
  await requireSession(locale, `/${locale}/checkout/${planId}`);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Billing" });
  const db = publicClient();
  const { data: plan } = db
    ? await db
        .from("plans")
        .select("id,name,seats,plan_prices(currency,country,interval,amount_minor)")
        .eq("id", planId)
        .eq("is_active", true)
        .maybeSingle()
    : { data: null };
  if (!plan) notFound();
  const gift = first(sp.gift) === "1";
  if (gift && plan.seats > 0) notFound();

  const country = visitorCountry(await headers());
  const prices = plan.plan_prices.map((x) => ({
    currency: x.currency,
    country: x.country,
    interval: x.interval as Interval,
    amountMinor: x.amount_minor,
  }));
  const currency = chooseCurrency(
    [...new Set(prices.map((p) => p.currency))],
    first(sp.currency),
    country,
  );
  const interval: Interval = first(sp.interval) === "year" ? "year" : "month";
  const price = currency ? pickPrice(prices, currency, interval, country) : null;
  if (!currency || !price || price.amountMinor <= 0) notFound();
  const err = first(sp.err);
  // Promo preview: the database prices it; the real checkout prices it again, so this is only a hint.
  const promoIn = (first(sp.promo) ?? "").trim().toUpperCase();
  let discount = 0;
  let promoErr: string | null = null;
  if (promoIn) {
    const session = await requireSession(locale, `/${locale}/checkout/${planId}`);
    const q = await adminClient()?.rpc("quote_promo", {
      p_code: promoIn,
      p_account: session.userId,
      p_plan: plan.id,
      p_currency: currency,
      p_amount: price.amountMinor,
    });
    if (q?.data?.[0]) discount = Number(q.data[0].discount_minor);
    else
      promoErr = /^PROMO_[A-Z_]+$/.test(q?.error?.message ?? "")
        ? q!.error!.message
        : "PROMO_INVALID";
  }
  const amount = formatMoney(price.amountMinor - discount, currency, locale);
  const keep = `currency=${currency}&interval=${interval}${gift ? "&gift=1" : ""}`;

  return (
    <div className="mx-auto grid w-full max-w-lg gap-5">
      <TestModeBanner locale={locale} />
      <h1 className="text-fluid-xl font-semibold">{t("checkout.title")}</h1>
      <p>
        {gift ? t("gift.summary", { plan: plan.name }) : t("checkout.summary", { plan: plan.name })}
      </p>
      <p className="text-fluid-lg font-semibold">
        {t("checkout.total")}: {amount}
      </p>
      {err ? (
        <Notice tone="error">
          {t.has(`errors.${err}`) ? t(`errors.${err}`) : t("errors.generic")}
        </Notice>
      ) : null}
      <form method="get" className="grid gap-2 rounded-lg border border-border bg-surface p-5">
        <input type="hidden" name="currency" value={currency} />
        <input type="hidden" name="interval" value={interval} />
        {gift ? <input type="hidden" name="gift" value="1" /> : null}
        <Field id="promo" label={t("promo.label")}>
          <input
            id="promo"
            name="promo"
            defaultValue={promoIn}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className={`${inputClass} uppercase`}
          />
        </Field>
        <SubmitButton variant="secondary">{t("promo.apply")}</SubmitButton>
        {promoErr ? (
          <Notice tone="error">
            {t.has(`errors.${promoErr}`) ? t(`errors.${promoErr}`) : t("errors.PROMO_INVALID")}
          </Notice>
        ) : discount > 0 ? (
          <Notice tone="success">
            {t("promo.applied", { amount: formatMoney(discount, currency, locale) })}
          </Notice>
        ) : null}
      </form>
      <form
        action={checkoutAction}
        className="grid gap-4 rounded-lg border border-border bg-surface p-5"
      >
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="kind" value="subscription" />
        <input type="hidden" name="planId" value={plan.id} />
        <input type="hidden" name="currency" value={currency} />
        <input type="hidden" name="interval" value={interval} />
        {gift ? <input type="hidden" name="gift" value="1" /> : null}
        {discount > 0 ? <input type="hidden" name="promo" value={promoIn} /> : null}
        <input type="hidden" name="back" value={`/checkout/${plan.id}?${keep}`} />
        {gift ? (
          <Field id="message" label={t("gift.message")} hint={t("gift.messageHint")}>
            <textarea
              id="message"
              name="message"
              maxLength={200}
              rows={3}
              className={inputClass}
              aria-describedby="message-hint"
            />
          </Field>
        ) : null}
        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium">{t("checkout.method")}</legend>
          {(
            [
              ["mtn_momo", t("checkout.mtn"), false],
              ["orange_money", t("checkout.orange"), false],
              ["card", t("checkout.card"), !cardOk],
            ] as const
          ).map(([value, label, disabled]) => (
            <label key={value} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="method"
                value={value}
                defaultChecked={value === "mtn_momo"}
                disabled={disabled}
                className="size-5"
              />
              <span>
                {label}
                {disabled ? (
                  <span className="ms-2 text-sm text-text-2">{t("checkout.cardUnavailable")}</span>
                ) : null}
              </span>
            </label>
          ))}
        </fieldset>
        <Field id="phone" label={t("checkout.phone")} hint={t("checkout.phoneHint")}>
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            aria-describedby="phone-hint"
            className={inputClass}
          />
        </Field>
        <SubmitButton>{t("checkout.pay", { amount })}</SubmitButton>
        <p className="text-sm text-text-2">{t("checkout.secure")}</p>
      </form>
    </div>
  );
}
