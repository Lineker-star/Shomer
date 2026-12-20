import { getTranslations, setRequestLocale } from "next-intl/server";
import { first, Flash, fmtDate, input, Label, td, th } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function VouchersAdmin({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "finance"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const [{ data: batches }, { data: plans }, { data: vouchers }] = await Promise.all([
    db
      .from("voucher_batches")
      .select("id,name,distributor,duration_days,expires_at,created_at,plans(name)")
      .order("created_at", { ascending: false })
      .limit(50),
    db.from("plans").select("id,name,code").order("sort"),
    db.from("vouchers").select("batch_id,redeemed_at").limit(5000),
  ]);
  const stats = new Map<string, { total: number; redeemed: number }>();
  for (const v of vouchers ?? []) {
    const s = stats.get(v.batch_id) ?? { total: 0, redeemed: 0 };
    s.total += 1;
    if (v.redeemed_at) s.redeemed += 1;
    stats.set(v.batch_id, s);
  }
  return (
    <div className="grid max-w-4xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("finance.vouchers")}</h1>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      <form
        method="post"
        action="/api/admin/vouchers"
        className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2"
      >
        <h2 className="text-fluid-base font-semibold sm:col-span-2">{t("finance.newBatch")}</h2>
        <input type="hidden" name="locale" value={locale} />
        <div>
          <Label htmlFor="name">{t("finance.batchName")}</Label>
          <input id="name" name="name" required className={input} />
        </div>
        <div>
          <Label htmlFor="distributor">{t("finance.distributor")}</Label>
          <input id="distributor" name="distributor" className={input} />
        </div>
        <div>
          <Label htmlFor="plan">{t("finance.plan")}</Label>
          <select id="plan" name="planId" className={input}>
            {(plans ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="days">{t("finance.days")}</Label>
          <input
            id="days"
            name="days"
            type="number"
            min={1}
            max={3650}
            defaultValue={30}
            required
            className={input}
          />
        </div>
        <div>
          <Label htmlFor="count">{t("finance.count")}</Label>
          <input
            id="count"
            name="count"
            type="number"
            min={1}
            max={1000}
            defaultValue={10}
            required
            className={input}
          />
        </div>
        <div>
          <Label htmlFor="expires">{t("finance.expires")}</Label>
          <input id="expires" name="expiresAt" type="date" className={input} />
        </div>
        <div>
          <Label htmlFor="format">{t("finance.format")}</Label>
          <select id="format" name="format" className={input}>
            <option value="csv">{t("finance.formatCsv")}</option>
            <option value="print">{t("finance.formatPrint")}</option>
          </select>
        </div>
        <p className="text-sm text-text-2 sm:col-span-2">{t("finance.codesNote")}</p>
        <div className="sm:col-span-2">
          <SubmitButton>{t("finance.generate")}</SubmitButton>
        </div>
      </form>
      {!batches || batches.length === 0 ? (
        <p className="text-text-2">{t("common.none")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[40rem]">
            <caption className="sr-only">{t("finance.vouchers")}</caption>
            <thead className="bg-surface-2">
              <tr>
                <th scope="col" className={th}>
                  {t("common.name")}
                </th>
                <th scope="col" className={th}>
                  {t("finance.plan")}
                </th>
                <th scope="col" className={th}>
                  {t("finance.days")}
                </th>
                <th scope="col" className={th}>
                  {t("finance.redeemed")} / {t("finance.total")}
                </th>
                <th scope="col" className={th}>
                  {t("finance.expires")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {batches.map((b) => (
                <tr key={b.id}>
                  <td className={td}>
                    {b.name}
                    {b.distributor ? ` (${b.distributor})` : ""}
                  </td>
                  <td className={td}>{b.plans?.name}</td>
                  <td className={td}>{b.duration_days}</td>
                  <td className={td}>
                    {stats.get(b.id)?.redeemed ?? 0} / {stats.get(b.id)?.total ?? 0}
                  </td>
                  <td className={td}>{b.expires_at ? fmtDate(locale, b.expires_at) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
