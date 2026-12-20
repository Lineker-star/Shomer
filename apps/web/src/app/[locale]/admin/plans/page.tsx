import { getTranslations, setRequestLocale } from "next-intl/server";
import { currencyExponent, formatMoney } from "@shomer/core";
import { first, Flash, input, Label } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { savePriceAction } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PlansAdmin({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "finance"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const { data } = await db
    .from("plans")
    .select(
      "id,code,name,is_active,plan_prices(id,currency,country,interval,amount_minor,is_placeholder)",
    )
    .order("sort");
  return (
    <div className="grid max-w-4xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("finance.plans")}</h1>
      <p className="text-sm text-text-2">{t("finance.priceNote")}</p>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      {(data ?? []).map((p) => (
        <section
          key={p.id}
          aria-labelledby={`p-${p.id}`}
          className="grid gap-3 rounded-lg border border-border bg-surface p-4"
        >
          <h2 id={`p-${p.id}`} className="text-fluid-base font-semibold">
            {p.name} <span className="text-sm font-normal text-text-2">({p.code})</span>
          </h2>
          <ul className="grid gap-3">
            {[...p.plan_prices]
              .sort(
                (a, b) =>
                  a.currency.localeCompare(b.currency) || a.interval.localeCompare(b.interval),
              )
              .map((x) => (
                <li key={x.id}>
                  <form action={savePriceAction} className="flex flex-wrap items-end gap-3">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={x.id} />
                    <div className="min-w-32">
                      <p className="text-sm font-medium">
                        {x.currency} · {x.interval}
                        {x.country ? ` · ${x.country}` : ""}
                      </p>
                      <p className="text-sm text-text-2">
                        {formatMoney(x.amount_minor, x.currency, locale)} (
                        {x.is_placeholder ? t("finance.placeholder") : t("finance.confirmed")})
                      </p>
                    </div>
                    <div>
                      <Label htmlFor={`a-${x.id}`}>{t("finance.amountMinor")}</Label>
                      <input
                        id={`a-${x.id}`}
                        name="amountMinor"
                        type="number"
                        min={0}
                        step={1}
                        defaultValue={x.amount_minor}
                        className={input}
                        aria-describedby={`d-${x.id}`}
                      />
                      <span id={`d-${x.id}`} className="sr-only">
                        {currencyExponent(x.currency)}
                      </span>
                    </div>
                    <label className="flex min-h-11 items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="confirmed"
                        defaultChecked={!x.is_placeholder}
                        className="size-5"
                      />
                      {t("finance.confirmed")}
                    </label>
                    <SubmitButton variant="secondary">{t("finance.save")}</SubmitButton>
                  </form>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
