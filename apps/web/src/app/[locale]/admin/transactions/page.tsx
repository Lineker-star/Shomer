import { getTranslations, setRequestLocale } from "next-intl/server";
import { formatMoney } from "@shomer/core";
import { first, Flash, fmtDate, input, td, th } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { refundAction } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function TransactionsAdmin({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "finance"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const tb = await getTranslations({ locale, namespace: "Billing" });
  const { data } = await db
    .from("transactions")
    .select("id,account_id,provider,kind,status,amount_minor,currency,created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <div className="grid gap-4">
      <h1 className="text-fluid-xl font-semibold">{t("finance.transactions")}</h1>
      <p className="text-sm text-text-2">{t("finance.note")}</p>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      {!data || data.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">
          {t("finance.noTx")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[56rem]">
            <caption className="sr-only">{t("finance.transactions")}</caption>
            <thead className="bg-surface-2">
              <tr>
                <th scope="col" className={th}>
                  {tb("billing.date")}
                </th>
                <th scope="col" className={th}>
                  {t("finance.account")}
                </th>
                <th scope="col" className={th}>
                  {t("finance.provider")}
                </th>
                <th scope="col" className={th}>
                  {tb("billing.description")}
                </th>
                <th scope="col" className={th}>
                  {tb("billing.amount")}
                </th>
                <th scope="col" className={th}>
                  {tb("billing.state")}
                </th>
                <th scope="col" className={th}>
                  {t("common.actions")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.map((x) => (
                <tr key={x.id}>
                  <td className={td}>{fmtDate(locale, x.created_at)}</td>
                  <td className={`${td} break-all text-xs`}>{x.account_id?.slice(0, 8) ?? "—"}</td>
                  <td className={td}>{x.provider}</td>
                  <td className={td}>
                    {tb(
                      `billing.kinds.${x.kind as "subscription" | "rental" | "purchase" | "voucher" | "refund"}`,
                    )}
                  </td>
                  <td className={td}>{formatMoney(x.amount_minor, x.currency, locale)}</td>
                  <td className={td}>{tb(`billing.states.${x.status}`)}</td>
                  <td className={td}>
                    {x.status === "succeeded" && x.provider !== "voucher" ? (
                      <form action={refundAction} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={x.id} />
                        <label className="grid text-xs">
                          <span>{t("finance.refundReason")}</span>
                          <input name="reason" required minLength={5} className={input} />
                        </label>
                        <SubmitButton variant="danger">{t("finance.refund")}</SubmitButton>
                      </form>
                    ) : null}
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
