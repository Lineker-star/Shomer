import { getTranslations, setRequestLocale } from "next-intl/server";
import { first } from "@/components/admin/ui";
import { StatsChart } from "@/components/StatsChart";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
type Money = { currency: string; amount_minor: number; count: number };
type Report = {
  days: number;
  revenue_by_day: (Money & { day: string })[];
  revenue_by_kind: (Money & { kind: string })[];
  revenue_by_provider: (Money & { provider: string })[];
  refunds: Money[];
  subscribers_by_plan: { plan: string; active: number; cancelling: number }[];
  new_subscriptions: number;
  plays_by_type: { type: string; plays: number }[];
  top_titles: { title: string; plays: number }[];
  titles_by_status: { status: string; n: number }[];
  new_accounts: number;
};
type Engagement = {
  dau: number;
  wau: number;
  mau: number;
  viewers: number;
  plays: number;
  avg_minutes: number;
  cohorts: { week: string; size: number; w1: number; w2: number; w3: number; w4: number }[];
  title_revenue: { title: string; currency: string; amount_minor: number; sales: number }[];
};
const RANGES = [7, 30, 90, 365];

export default async function Reports({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "finance", "analyst"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin.reports" });
  const picked = Number(first(sp.days));
  const days = RANGES.includes(picked) ? picked : 30;
  const [{ data }, { data: eng }] = await Promise.all([
    db.rpc("admin_report", { p_days: days }),
    db.rpc("admin_engagement", { p_days: days }),
  ]);
  const r = data as Report | null;
  const e = eng as Engagement | null;
  const pct = (n: number, of: number) => (of > 0 ? `${Math.round((n / of) * 100)}%` : "—");
  const money = (m: { currency: string; amount_minor: number }) =>
    new Intl.NumberFormat(locale, { style: "currency", currency: m.currency }).format(
      m.amount_minor / (["XAF", "XOF", "JPY", "KRW"].includes(m.currency) ? 1 : 100),
    );

  // Revenue chart: the day totals of the main currency (the one with most revenue).
  const totals = new Map<string, number>();
  for (const x of r?.revenue_by_day ?? [])
    totals.set(x.currency, (totals.get(x.currency) ?? 0) + x.amount_minor);
  const main = [...totals.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const byDay = new Map(
    (r?.revenue_by_day ?? [])
      .filter((x) => x.currency === main)
      .map((x) => [x.day, x.amount_minor]),
  );
  const points = Array.from({ length: Math.min(days, 90) }, (_, i) => {
    const d = new Date(Date.now() - (Math.min(days, 90) - 1 - i) * 86_400_000)
      .toISOString()
      .slice(0, 10);
    return { day: d, value: Math.round((byDay.get(d) ?? 0) / 100) };
  });
  const cell = "px-3 py-2 text-start";

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
        <nav aria-label={t("range")} className="flex flex-wrap gap-2">
          {RANGES.map((n) => (
            <a
              key={n}
              href={`?days=${n}`}
              aria-current={n === days ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium ${n === days ? "border-primary bg-primary text-white" : "border-border bg-surface hover:border-primary"}`}
            >
              {t("lastDays", { n })}
            </a>
          ))}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href={`/api/admin/export?kind=revenue&days=${days}`}
            className="inline-flex min-h-11 items-center rounded-full border border-border bg-surface px-4 text-sm font-medium hover:border-primary"
          >
            {t("exportCsv")}
          </a>
        </nav>
      </div>
      {!r ? (
        <p role="alert" className="rounded-lg border border-border bg-surface p-4">
          {t("error")}
        </p>
      ) : (
        <>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [
                t("revenue"),
                [...totals.entries()]
                  .map(([c, v]) => money({ currency: c, amount_minor: v }))
                  .join(" · ") || "—",
              ],
              [t("refunds"), r.refunds.map(money).join(" · ") || "—"],
              [t("newSubs"), String(r.new_subscriptions)],
              [t("newAccounts"), String(r.new_accounts)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-border bg-surface p-4">
                <dt className="text-sm text-text-2">{k}</dt>
                <dd className="mt-1 text-fluid-lg font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          {e ? (
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                [t("dau"), String(e.dau)],
                [t("wau"), String(e.wau)],
                [t("mau"), String(e.mau)],
                [t("stickiness"), pct(e.dau, e.mau)],
                [t("viewers"), String(e.viewers)],
                [t("playsTotal"), String(e.plays)],
                [t("playsPerViewer"), e.viewers > 0 ? (e.plays / e.viewers).toFixed(1) : "—"],
                [t("avgMinutes"), e.avg_minutes ? `${e.avg_minutes} ${t("min")}` : "—"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-border bg-surface p-4">
                  <dt className="text-sm text-text-2">{k}</dt>
                  <dd className="mt-1 text-fluid-lg font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <section className="rounded-lg border border-border bg-surface p-4">
            <h2 className="mb-2 font-semibold">{t("revenueChart", { currency: main ?? "" })}</h2>
            {main ? (
              <StatsChart
                points={points}
                label={t("revenueChart", { currency: main })}
                valueLabel={(v) => String(v)}
              />
            ) : (
              <p className="text-text-2">{t("noRevenue")}</p>
            )}
          </section>
          <div className="grid gap-4 lg:grid-cols-2">
            <Table
              title={t("byKind")}
              head={[t("kind"), t("amount"), t("payments")]}
              empty={t("noRevenue")}
              rows={r.revenue_by_kind.map((x) => [x.kind, money(x), String(x.count)])}
              cell={cell}
            />
            <Table
              title={t("byProvider")}
              head={[t("provider"), t("amount"), t("payments")]}
              empty={t("noRevenue")}
              rows={r.revenue_by_provider.map((x) => [x.provider, money(x), String(x.count)])}
              cell={cell}
            />
            <Table
              title={t("subscribers")}
              head={[t("plan"), t("active"), t("cancelling")]}
              empty={t("noSubs")}
              rows={r.subscribers_by_plan.map((x) => [
                x.plan,
                String(x.active),
                String(x.cancelling),
              ])}
              cell={cell}
            />
            <Table
              title={t("playsByType")}
              head={[t("type"), t("plays")]}
              empty={t("noPlays")}
              rows={r.plays_by_type.map((x) => [x.type, String(x.plays)])}
              cell={cell}
            />
            <Table
              title={t("topTitles")}
              head={[t("titleCol"), t("plays")]}
              empty={t("noPlays")}
              rows={r.top_titles.map((x) => [x.title, String(x.plays)])}
              cell={cell}
            />
            <Table
              title={t("catalogue")}
              head={[t("status"), t("count")]}
              empty={t("noTitles")}
              rows={r.titles_by_status.map((x) => [x.status, String(x.n)])}
              cell={cell}
            />
          </div>
          {e ? (
            <section className="overflow-x-auto rounded-lg border border-border bg-surface p-4">
              <h2 className="mb-1 font-semibold">{t("retention")}</h2>
              <p className="mb-2 text-sm text-text-2">{t("retentionHelp")}</p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-text-2">
                    {[
                      t("cohort"),
                      t("newUsers"),
                      t("week1"),
                      t("week2"),
                      t("week3"),
                      t("week4"),
                    ].map((h) => (
                      <th key={h} scope="col" className={cell}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {e.cohorts.map((c) => {
                    const age = Math.floor(
                      (Date.now() - new Date(c.week).getTime()) / (7 * 86_400_000),
                    );
                    return (
                      <tr key={c.week} className="border-b border-border last:border-0">
                        <td className={cell}>{c.week.slice(0, 10)}</td>
                        <td className={cell}>{c.size}</td>
                        {[c.w1, c.w2, c.w3, c.w4].map((n, i) => (
                          <td key={i} className={cell}>
                            {age > i && c.size > 0 ? pct(n, c.size) : "—"}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

function Table({
  title,
  head,
  rows,
  empty,
  cell,
}: {
  title: string;
  head: string[];
  rows: string[][];
  empty: string;
  cell: string;
}) {
  return (
    <section className="overflow-x-auto rounded-lg border border-border bg-surface p-4">
      <h2 className="mb-2 font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-text-2">{empty}</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-text-2">
              {head.map((h) => (
                <th key={h} scope="col" className={cell}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.join("|")} className="border-b border-border last:border-0">
                {r.map((c, i) => (
                  <td key={i} className={cell}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
