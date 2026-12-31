import type { Metadata } from "next";
import { headers } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { chooseCurrency, formatMoney, pickPrice, type Interval } from "@shomer/core";
import { ButtonLink } from "@/components/ButtonLink";
import { TestModeBanner } from "@/components/TestModeBanner";
import { Link } from "@/i18n/navigation";
import { first } from "@/lib/auth-errors";
import { pageMetadata } from "@/lib/seo";
import { visitorCountry } from "@/lib/country";
import { getSession } from "@/lib/session";
import { publicClient } from "@/lib/supabase";
import { userClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Billing" });
  return pageMetadata({ locale, path: "/pricing", title: t("pricing.title") });
}

export default async function PricingPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Billing" });
  const db = publicClient();
  const { data: plans } = db
    ? await db
        .from("plans")
        .select(
          "id,code,name,seats,max_profiles,max_streams,max_quality,max_downloads,includes_kids,sort,plan_prices(currency,country,interval,amount_minor,is_placeholder)",
        )
        .eq("is_active", true)
        .order("sort")
    : { data: null };

  const country = visitorCountry(await headers());
  const currencies = [
    ...new Set((plans ?? []).flatMap((p) => p.plan_prices.map((x) => x.currency))),
  ];
  const currency = chooseCurrency(currencies, first(sp.currency), country);
  const interval: Interval = first(sp.interval) === "year" ? "year" : "month";

  const session = await getSession();
  let currentPlanId: string | null = null;
  if (session) {
    const u = await userClient();
    const { data } = await u!
      .from("subscriptions")
      .select("plan_id")
      .in("status", ["active", "grace"])
      .limit(1)
      .maybeSingle();
    currentPlanId = data?.plan_id ?? null;
  }
  const anyPlaceholder = (plans ?? []).some((p) => p.plan_prices.some((x) => x.is_placeholder));
  const q = (extra: Record<string, string>) =>
    `/pricing?${new URLSearchParams({ ...(currency ? { currency } : {}), interval, ...extra })}`;

  return (
    <div className="grid gap-6">
      <TestModeBanner locale={locale} />
      <header className="grid gap-2">
        <h1 className="text-fluid-xl font-semibold">{t("pricing.title")}</h1>
        <p className="max-w-prose text-text-2">{t("pricing.intro")}</p>
        {anyPlaceholder ? (
          <p className="text-sm text-text-2">{t("pricing.placeholderNote")}</p>
        ) : null}
      </header>

      {!plans || plans.length === 0 || !currency ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">
          {t("pricing.empty")}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <nav aria-label={t("pricing.currency")} className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-text-2">{t("pricing.currency")}:</span>
              {currencies.map((c) => (
                <Link
                  key={c}
                  href={q({ currency: c })}
                  aria-current={c === currency ? "true" : undefined}
                  className={`inline-flex min-h-11 items-center rounded-md border px-3 text-sm ${c === currency ? "border-primary bg-surface-2 font-semibold" : "border-border"}`}
                >
                  {c}
                </Link>
              ))}
            </nav>
            <nav aria-label={t("pricing.interval")} className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-text-2">{t("pricing.interval")}:</span>
              {(["month", "year"] as const).map((i) => (
                <Link
                  key={i}
                  href={q({ interval: i })}
                  aria-current={i === interval ? "true" : undefined}
                  className={`inline-flex min-h-11 items-center rounded-md border px-3 text-sm ${i === interval ? "border-primary bg-surface-2 font-semibold" : "border-border"}`}
                >
                  {t(`pricing.${i}`)}
                </Link>
              ))}
            </nav>
          </div>

          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {plans.map((p) => {
              const price = pickPrice(
                p.plan_prices.map((x) => ({
                  currency: x.currency,
                  country: x.country,
                  interval: x.interval as Interval,
                  amountMinor: x.amount_minor,
                })),
                currency,
                interval,
                country,
              );
              const free = price?.amountMinor === 0;
              return (
                <li
                  key={p.id}
                  className="card-lift grid content-start gap-3 rounded-2xl border border-border bg-surface p-5 shadow-sm"
                >
                  <h2 className="text-fluid-lg font-semibold">{p.name}</h2>
                  <p className="text-fluid-xl font-semibold">
                    {free || !price
                      ? t("pricing.free")
                      : formatMoney(price.amountMinor, currency, locale)}
                    {!free && price ? (
                      <span className="ms-1 text-sm font-normal text-text-2">
                        {t(interval === "year" ? "pricing.perYear" : "pricing.perMonth")}
                      </span>
                    ) : null}
                  </p>
                  <ul className="grid gap-1 text-sm text-text-2">
                    <li>{t("pricing.profiles", { count: p.max_profiles })}</li>
                    {p.seats > 0 ? <li>{t("pricing.seats", { count: p.seats })}</li> : null}
                    <li>{t("pricing.streams", { count: p.max_streams })}</li>
                    <li>{t("pricing.quality", { quality: p.max_quality })}</li>
                    <li>
                      {p.max_downloads > 0
                        ? t("pricing.downloads", { count: p.max_downloads })
                        : t("pricing.noDownloads")}
                    </li>
                    {p.includes_kids ? <li>{t("pricing.kids")}</li> : null}
                  </ul>
                  {free ? (
                    <p className="text-sm text-text-2">{t("pricing.freeNote")}</p>
                  ) : !price ? null : currentPlanId === p.id ? (
                    <p className="font-semibold">{t("pricing.current")}</p>
                  ) : session ? (
                    <div className="flex flex-wrap gap-2">
                      <ButtonLink
                        href={`/checkout/${p.id}?currency=${currency}&interval=${interval}`}
                      >
                        {t("pricing.choose", { plan: p.name })}
                      </ButtonLink>
                      {p.seats === 0 ? (
                        <ButtonLink
                          variant="secondary"
                          href={`/checkout/${p.id}?currency=${currency}&interval=${interval}&gift=1`}
                        >
                          {t("pricing.gift")}
                        </ButtonLink>
                      ) : null}
                    </div>
                  ) : (
                    <ButtonLink
                      href={`/sign-in?next=${encodeURIComponent(`/${locale}/checkout/${p.id}?currency=${currency}&interval=${interval}`)}`}
                    >
                      {t("pricing.signIn")}
                    </ButtonLink>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-text-2">
            {t("pricing.voucherHint")}{" "}
            <Link href="/account/billing" className="text-primary underline underline-offset-4">
              {t("pricing.billingLink")}
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
