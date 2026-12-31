import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { chooseCurrency, formatMoney } from "@shomer/core";
import { Field, inputClass, Notice, SubmitButton } from "@/components/forms";
import { TestModeBanner } from "@/components/TestModeBanner";
import { checkoutAction } from "@/lib/actions/billing";
import { cardCheckoutAvailable } from "@/lib/billing";
import { first } from "@/lib/auth-errors";
import { visitorCountry } from "@/lib/country";
import { pageMetadata } from "@/lib/seo";
import { requireSession } from "@/lib/session";
import { publicClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Billing" });
  return pageMetadata({ locale, path: "/checkout", title: t("checkout.title"), noindex: true });
}

export default async function TitleCheckoutPage({ params, searchParams }: Props) {
  const cardOk = cardCheckoutAvailable();
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) notFound();
  await requireSession(locale, `/${locale}/checkout/title/${slug}`);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Billing" });
  const db = publicClient();
  const { data: title } = db
    ? await db
        .from("titles")
        .select("id,original_title,access_rules(requirement,price_refs)")
        .eq("slug", slug)
        .eq("status", "published")
        .maybeSingle()
    : { data: null };
  const kind = title?.access_rules?.requirement;
  if (!title || (kind !== "rental" && kind !== "purchase")) notFound();
  const refs = (title.access_rules?.price_refs ?? {}) as Record<string, { minor?: number }>;
  const currencies = Object.keys(refs).filter((c) => (refs[c]?.minor ?? 0) > 0);
  const currency = chooseCurrency(currencies, first(sp.currency), visitorCountry(await headers()));
  if (!currency) notFound();
  const amount = formatMoney(refs[currency]!.minor!, currency, locale);
  const err = first(sp.err);
  const name = title.original_title;

  return (
    <div className="mx-auto grid w-full max-w-lg gap-5">
      <TestModeBanner locale={locale} />
      <h1 className="text-fluid-xl font-semibold">{t("checkout.title")}</h1>
      <p>
        {kind === "rental"
          ? t("checkout.forTitleRent", { title: name })
          : t("checkout.forTitleBuy", { title: name })}
      </p>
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
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="titleId" value={title.id} />
        <input type="hidden" name="currency" value={currency} />
        <input type="hidden" name="back" value={`/checkout/title/${slug}?currency=${currency}`} />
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
        {kind === "rental" ? <p className="text-sm text-text-2">{t("title.rentNote")}</p> : null}
        <p className="text-sm text-text-2">{t("checkout.secure")}</p>
      </form>
    </div>
  );
}
