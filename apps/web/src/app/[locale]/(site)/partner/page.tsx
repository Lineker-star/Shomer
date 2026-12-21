import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { StatsChart } from "@/components/StatsChart";
import { Link } from "@/i18n/navigation";
import { requirePartner } from "@/lib/partner";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
const RANGES = [7, 30, 90] as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Partner" });
  return pageMetadata({ locale, path: "/partner", title: t("title"), noindex: true });
}

export default async function PartnerHome({ params, searchParams }: Props) {
  const { locale } = await params;
  const sp = await searchParams;
  const rawDays = Number(Array.isArray(sp.days) ? sp.days[0] : sp.days);
  const days = (RANGES as readonly number[]).includes(rawDays) ? rawDays : 30;
  setRequestLocale(locale);
  const { db, partner } = await requirePartner(locale);
  const t = await getTranslations({ locale, namespace: "Partner" });
  const [{ data: subs, error: subsErr }, { data: stats }] = await Promise.all([
    db
      .from("partner_submissions")
      .select("id,title,status,updated_at")
      .eq("partner_id", partner.id)
      .order("updated_at", { ascending: false }),
    db.rpc("partner_stats_titles", { p_partner: partner.id, p_days: days }),
  ]);
  const { data: daily } = await db.rpc("partner_stats_daily", {
    p_partner: partner.id,
    p_days: days,
  });
  const views = (stats ?? []).reduce((n, s) => n + Number(s.views), 0);
  const hours = Math.round((stats ?? []).reduce((n, s) => n + Number(s.watch_seconds), 0) / 3600);
  const viewers = (stats ?? []).reduce((n, s) => n + Number(s.viewers), 0);
  return (
    <div className="grid max-w-3xl gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-fluid-xl font-semibold">{t("heading", { name: partner.name })}</h1>
        <Link
          href="/partner/new"
          className="inline-flex min-h-11 items-center rounded-md btn-vivid px-4 "
        >
          {t("newSubmission")}
        </Link>
      </div>
      <section
        aria-labelledby="p-stats"
        className="grid gap-4 rounded-lg border border-border bg-surface p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="p-stats" className="text-fluid-base font-semibold">
            {t("stats")}
          </h2>
          <nav aria-label={t("range")} className="flex gap-2 text-sm">
            {RANGES.map((r) => (
              <a
                key={r}
                href={`/${locale}/partner?days=${r}`}
                aria-current={r === days ? "page" : undefined}
                className="rounded-md border border-border px-3 py-1.5 aria-[current=page]:border-transparent aria-[current=page]:bg-primary aria-[current=page]:text-white"
              >
                {t("lastDays", { n: r })}
              </a>
            ))}
          </nav>
        </div>
        {(stats ?? []).length === 0 ? (
          <p className="text-text-2">{t("statsEmpty")}</p>
        ) : (
          <>
            <dl className="grid gap-3 sm:grid-cols-3">
              {[
                [t("kpiViews"), views],
                [t("kpiHours"), hours],
                [t("kpiViewers"), viewers],
              ].map(([k, v]) => (
                <div key={String(k)} className="rounded-lg bg-surface-2 p-3">
                  <dt className="text-sm text-text-2">{k}</dt>
                  <dd className="text-fluid-lg font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <StatsChart
              label={t("chartLabel", { n: days })}
              points={(daily ?? []).map((d) => ({ day: d.day, value: Number(d.views) }))}
              valueLabel={(v) => t("statsViews", { views: v })}
            />
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="text-text-2">
                    <th className="px-2 py-1 text-start">{t("colTitle")}</th>
                    <th className="px-2 py-1 text-end">{t("kpiViews")}</th>
                    <th className="px-2 py-1 text-end">{t("kpiHours")}</th>
                    <th className="px-2 py-1 text-end">{t("kpiViewers")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(stats ?? []).map((s) => (
                    <tr key={s.title_id} className="border-t border-border">
                      <td className="px-2 py-1">
                        {s.title}
                        <span className="ms-2 text-xs text-text-2">{s.status}</span>
                      </td>
                      <td className="px-2 py-1 text-end">{Number(s.views)}</td>
                      <td className="px-2 py-1 text-end">
                        {(Number(s.watch_seconds) / 3600).toFixed(1)}
                      </td>
                      <td className="px-2 py-1 text-end">{Number(s.viewers)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-text-2">{t("statsPrivacy")}</p>
            <div>
              <a
                className="font-medium text-primary underline"
                href={`/api/partner/stats?days=${days}`}
              >
                {t("exportCsv")}
              </a>
            </div>
          </>
        )}
      </section>
      <section aria-labelledby="p-subs">
        <h2 id="p-subs" className="mb-2 text-fluid-base font-semibold">
          {t("submissions")}
        </h2>
        {subsErr ? (
          <p role="alert" className="rounded-lg border border-border bg-surface p-6 border-danger">
            {t("loadError")}
          </p>
        ) : (subs ?? []).length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-6 text-text-2">{t("empty")}</p>
        ) : (
          <ul className="grid gap-2">
            {(subs ?? []).map((s) => (
              <li key={s.id}>
                <Link
                  href={`/partner/${s.id}`}
                  className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3 hover:bg-surface-2"
                >
                  <span>{s.title}</span>
                  <span className="text-sm text-text-2">{t(`status.${s.status}`)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
