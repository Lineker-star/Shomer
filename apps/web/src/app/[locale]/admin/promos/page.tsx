import { getTranslations, setRequestLocale } from "next-intl/server";
import { first, Flash, fmtDate, input, Label, td, th } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { createPromoAction, setPromoActiveAction } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PromosAdmin({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "finance"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const [{ data: promos }, { data: plans }] = await Promise.all([
    db
      .from("promo_codes")
      .select(
        "id,code,percent_off,amount_off_minor,currency,max_redemptions,redeemed_count,expires_at,is_active,created_at,plans(name)",
      )
      .order("created_at", { ascending: false })
      .limit(100),
    db.from("plans").select("id,name").order("sort"),
  ]);
  return (
    <div className="grid max-w-4xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("finance.promos")}</h1>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      <form
        action={createPromoAction}
        className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2"
      >
        <h2 className="text-fluid-base font-semibold sm:col-span-2">{t("finance.newPromo")}</h2>
        <input type="hidden" name="locale" value={locale} />
        <div>
          <Label htmlFor="code">{t("finance.promoCode")}</Label>
          <input id="code" name="code" required maxLength={24} className={`${input} uppercase`} />
        </div>
        <div>
          <Label htmlFor="kind">{t("finance.promoKind")}</Label>
          <select id="kind" name="kind" className={input}>
            <option value="percent">{t("finance.promoPercent")}</option>
            <option value="amount">{t("finance.promoAmount")}</option>
          </select>
        </div>
        <div>
          <Label htmlFor="value">{t("finance.promoValue")}</Label>
          <input id="value" name="value" type="number" min={1} required className={input} />
        </div>
        <div>
          <Label htmlFor="currency">{t("finance.promoCurrency")}</Label>
          <input id="currency" name="currency" maxLength={3} className={`${input} uppercase`} />
        </div>
        <div>
          <Label htmlFor="planId">{t("finance.plan")}</Label>
          <select id="planId" name="planId" className={input}>
            <option value="">{t("finance.allPlans")}</option>
            {(plans ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="max">{t("finance.promoMax")}</Label>
          <input id="max" name="max" type="number" min={1} className={input} />
        </div>
        <div>
          <Label htmlFor="expires">{t("finance.expires")}</Label>
          <input id="expires" name="expiresAt" type="date" className={input} />
        </div>
        <p className="text-sm text-text-2 sm:col-span-2">{t("finance.promoNote")}</p>
        <div className="sm:col-span-2">
          <SubmitButton>{t("finance.promoCreate")}</SubmitButton>
        </div>
      </form>
      {!promos || promos.length === 0 ? (
        <p className="text-text-2">{t("common.none")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[40rem] text-start">
            <caption className="sr-only">{t("finance.promos")}</caption>
            <thead className="bg-surface-2">
              <tr>
                <th scope="col" className={th}>
                  {t("finance.promoCode")}
                </th>
                <th scope="col" className={th}>
                  {t("finance.promoValue")}
                </th>
                <th scope="col" className={th}>
                  {t("finance.plan")}
                </th>
                <th scope="col" className={th}>
                  {t("finance.promoUsed")}
                </th>
                <th scope="col" className={th}>
                  {t("finance.expires")}
                </th>
                <th scope="col" className={th}>
                  <span className="sr-only">{t("common.actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {promos.map((p) => (
                <tr key={p.id}>
                  <td className={td}>
                    <span dir="ltr" className="font-mono">
                      {p.code}
                    </span>
                  </td>
                  <td className={td}>
                    {p.percent_off !== null
                      ? `${p.percent_off}%`
                      : `${p.amount_off_minor} ${p.currency}`}
                  </td>
                  <td className={td}>{p.plans?.name ?? t("finance.allPlans")}</td>
                  <td className={td}>
                    {p.redeemed_count}
                    {p.max_redemptions ? ` / ${p.max_redemptions}` : ""}
                  </td>
                  <td className={td}>{p.expires_at ? fmtDate(locale, p.expires_at) : "—"}</td>
                  <td className={td}>
                    <form action={setPromoActiveAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="active" value={p.is_active ? "0" : "1"} />
                      <SubmitButton variant="secondary">
                        {p.is_active ? t("finance.promoDisable") : t("finance.promoEnable")}
                      </SubmitButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
