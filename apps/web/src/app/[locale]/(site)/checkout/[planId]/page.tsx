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
import { requireSession } from "@/lib/session";
import { publicClient } from "@/lib/supabase";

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
        .select("id,name,plan_prices(currency,country,interval,amount_minor)")
        .eq("id", planId)
        .eq("is_active", true)
        .maybeSingle()
    : { data: null };
  if (!plan) notFound();

  const country = (await headers()).get("cf-ipcountry");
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
  const amount = formatMoney(price.amountMinor, currency, locale);

  return (
    <div className="mx-auto grid w-full max-w-lg gap-5">
      <TestModeBanner locale={locale} />
      <h1 className="text-fluid-xl font-semibold">{t("checkout.title")}</h1>
      <p>{t("checkout.summary", { plan: plan.name })}</p>
      <p className="text-fluid-lg font-semibold">
        {t("checkout.total")}: {amount}
      </p>
      {err ? (
        <Notice tone="error">
          {t.has(`errors.${err}`) ? t(`errors.${err}`) : t("errors.generic")}
        </Notice>
      ) : null}
      <form
        action={checkoutAction}
        className="grid gap-4 rounded-lg border border-border bg-surface p-5"
      >
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="kind" value="subscription" />
        <input type="hidden" name="planId" value={plan.id} />
        <input type="hidden" name="currency" value={currency} />
        <input type="hidden" name="interval" value={interval} />
        <input
          type="hidden"
          name="back"
          value={`/checkout/${plan.id}?currency=${currency}&interval=${interval}`}
        />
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
