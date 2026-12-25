import { getTranslations, setRequestLocale } from "next-intl/server";
import { first } from "@/components/admin/ui";
import { StatsChart } from "@/components/StatsChart";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
type Traffic = {
  page_views: number;
  clicks: number;
  visitors: number;
  guest_visitors: number;
  signed_in_visitors: number;
  total_users: number;
  new_users: number;
  streams: number;
  streamers: number;
  downloads: number;
  comments: number;
  ratings: number;
  daily: { day: string; views: number; clicks: number; visitors: number; streams: number }[];
  top_pages: { path: string; views: number }[];
  top_clicked: { slug: string; clicks: number }[];
};
const RANGES = [7, 30, 90, 365];

export default async function TrafficPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "content_admin", "analyst", "finance"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin.traffic" });
  const picked = Number(first(sp.days));
  const days = RANGES.includes(picked) ? picked : 30;
  const { data } = await db.rpc("admin_traffic", { p_days: days });
  const r = data as Traffic | null;
  const n = new Intl.NumberFormat(locale);
  const cell = "px-3 py-2 text-start";
  const cards: [string, number][] = r
    ? [
        [t("visitors"), r.visitors],
        [t("guests"), r.guest_visitors],
        [t("signedIn"), r.signed_in_visitors],
        [t("totalUsers"), r.total_users],
        [t("newUsers"), r.new_users],
        [t("pageViews"), r.page_views],
        [t("clicks"), r.clicks],
        [t("streams"), r.streams],
        [t("streamers"), r.streamers],
        [t("downloads"), r.downloads],
        [t("comments"), r.comments],
        [t("ratings"), r.ratings],
      ]
    : [];
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
        <nav aria-label={t("range")} className="flex flex-wrap gap-2">
          {RANGES.map((d) => (
            <a
              key={d}
              href={`?days=${d}`}
              aria-current={d === days ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium ${d === days ? "border-primary bg-primary text-white" : "border-border bg-surface hover:border-primary"}`}
            >
              {t("lastDays", { n: d })}
            </a>
          ))}
        </nav>
      </div>
      <p className="text-sm text-text-2">{t("note")}</p>
      {!r ? (
        <p role="alert" className="rounded-lg border border-border bg-surface p-4">
          {t("error")}
        </p>
      ) : (
        <>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map(([k, v]) => (
              <div key={k} className="rounded-lg border border-border bg-surface p-4">
                <dt className="text-sm text-text-2">{k}</dt>
                <dd className="mt-1 text-fluid-lg font-semibold">{n.format(v)}</dd>
              </div>
            ))}
          </dl>
          <StatsChart
            label={t("chartViews")}
            valueLabel={(v) => t("viewsValue", { n: v })}
            points={r.daily.slice(-90).map((x) => ({ day: x.day, value: x.views }))}
          />
          <StatsChart
            label={t("chartStreams")}
            valueLabel={(v) => t("streamsValue", { n: v })}
            points={r.daily.slice(-90).map((x) => ({ day: x.day, value: x.streams }))}
          />
          <div className="grid gap-6 lg:grid-cols-2">
            <section aria-labelledby="tp" className="grid gap-2">
              <h2 id="tp" className="text-fluid-lg font-semibold">
                {t("topPages")}
              </h2>
              {r.top_pages.length === 0 ? (
                <p className="text-text-2">{t("empty")}</p>
              ) : (
                <table className="w-full rounded-lg border border-border">
                  <caption className="sr-only">{t("topPages")}</caption>
                  <thead className="bg-surface-2">
                    <tr>
                      <th scope="col" className={cell}>
                        {t("page")}
                      </th>
                      <th scope="col" className={cell}>
                        {t("pageViews")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {r.top_pages.map((p) => (
                      <tr key={p.path}>
                        <td className={`${cell} break-all`}>{p.path}</td>
                        <td className={cell}>{n.format(p.views)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <section aria-labelledby="tc" className="grid gap-2">
              <h2 id="tc" className="text-fluid-lg font-semibold">
                {t("topClicked")}
              </h2>
              {r.top_clicked.length === 0 ? (
                <p className="text-text-2">{t("empty")}</p>
              ) : (
                <table className="w-full rounded-lg border border-border">
                  <caption className="sr-only">{t("topClicked")}</caption>
                  <thead className="bg-surface-2">
                    <tr>
                      <th scope="col" className={cell}>
                        {t("title2")}
                      </th>
                      <th scope="col" className={cell}>
                        {t("clicks")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {r.top_clicked.map((p) => (
                      <tr key={p.slug}>
                        <td className={`${cell} break-all`}>{p.slug}</td>
                        <td className={cell}>{n.format(p.clicks)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
