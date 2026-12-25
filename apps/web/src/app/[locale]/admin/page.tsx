import { getTranslations, setRequestLocale } from "next-intl/server";
import { StatsChart } from "@/components/StatsChart";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/ctx";
import { adminClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

export default async function Dashboard({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db, has } = await requireAdmin(locale);
  const t = await getTranslations({ locale, namespace: "Admin.dashboard" });
  const { data: daily } = await db.rpc("admin_daily", { p_days: 30 });
  const canTraffic = has("super_admin", "content_admin", "analyst", "finance");
  const traffic = canTraffic
    ? ((await db.rpc("admin_traffic", { p_days: 7 })).data as {
        visitors: number;
        guest_visitors: number;
        page_views: number;
        clicks: number;
        streams: number;
        downloads: number;
      } | null)
    : null;
  const quick = [
    has("super_admin", "content_admin") ? ["/admin/upload", t("qUpload")] : null,
    has("super_admin", "content_admin") ? ["/admin/titles/new", t("qNewTitle")] : null,
    has("super_admin", "content_admin") ? ["/admin/titles/import", t("qImport")] : null,
    has("super_admin", "support_agent") ? ["/admin/support", t("qSupport")] : null,
    has("super_admin", "finance") ? ["/admin/promos", t("qPromos")] : null,
    has("super_admin", "finance") ? ["/admin/vouchers", t("qVouchers")] : null,
    has("super_admin", "content_admin", "analyst", "finance")
      ? ["/admin/traffic", t("qTraffic")]
      : null,
  ].filter((x): x is string[] => x !== null);
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const head = { count: "exact", head: true } as const;
  const in30 = new Date(Date.now() + 30 * 86_400_000).toISOString();
  const [published, drafts, inReview, kids, rights, expiring] = await Promise.all([
    count(db.from("titles").select("id", head).eq("status", "published").is("deleted_at", null)),
    count(db.from("titles").select("id", head).eq("status", "draft").is("deleted_at", null)),
    count(db.from("titles").select("id", head).eq("status", "in_review").is("deleted_at", null)),
    count(
      db
        .from("titles")
        .select("id", head)
        .eq("kids_review_status", "pending")
        .is("deleted_at", null),
    ),
    count(db.from("rights_records").select("id", head).eq("status", "pending")),
    count(
      db
        .from("rights_records")
        .select("id", head)
        .eq("status", "approved")
        .not("ends_at", "is", null)
        .lt("ends_at", in30)
        .gt("ends_at", new Date().toISOString()),
    ),
  ]);
  // Video conversion queue (service role: the role check above already passed). Real uploads only; test clips are never queued.
  const svc = adminClient();
  const queue = { queued: 0, processing: 0, failed: 0, oldestQueuedMin: 0 };
  if (svc && has("super_admin", "content_admin")) {
    const jobs = await svc
      .from("video_assets")
      .select("status,updated_at")
      .eq("provider", "r2hls")
      .in("status", ["queued", "processing", "failed"]);
    for (const a of jobs.data ?? []) {
      if (a.status === "queued") {
        queue.queued++;
        queue.oldestQueuedMin = Math.max(
          queue.oldestQueuedMin,
          Math.floor((Date.now() - new Date(a.updated_at).getTime()) / 60000),
        );
      } else if (a.status === "processing") queue.processing++;
      else queue.failed++;
    }
  }
  const showQueue = has("super_admin", "content_admin");
  const { data: ov } = await db.rpc("admin_overview");
  const o = (ov ?? null) as {
    accounts: number;
    subscribers: number;
    sessions_30d: number;
    watch_seconds_30d: number;
    by_type: Record<string, number>;
    top_titles: { title: string; seconds: number; views: number }[];
  } | null;
  const { data: misses } = await db
    .from("search_misses")
    .select("query")
    .order("created_at", { ascending: false })
    .limit(500);
  const missCount = new Map<string, number>();
  for (const m of misses ?? []) missCount.set(m.query, (missCount.get(m.query) ?? 0) + 1);
  const topMisses = [...missCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const hours = (sec: number) => Math.round(sec / 3600);
  const stats = [
    ...(traffic
      ? ([
          [t("visitors7"), traffic.visitors],
          [t("guests7"), traffic.guest_visitors],
          [t("views7"), traffic.page_views],
          [t("clicks7"), traffic.clicks],
          [t("streams7"), traffic.streams],
          [t("downloads7"), traffic.downloads],
        ] as const)
      : []),
    [t("published"), published],
    [t("drafts"), drafts],
    [t("inReview"), inReview],
    [t("pendingKids"), kids],
    [t("pendingRights"), rights],
    [t("expiringRights"), expiring],
    ...(o
      ? ([
          [t("accounts"), o.accounts],
          [t("subscribers"), o.subscribers],
          [t("sessions30"), o.sessions_30d],
          [t("hours30"), hours(o.watch_seconds_30d)],
        ] as const)
      : []),
  ] as const;
  return (
    <div className="grid gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
      <form method="get" action={`/${locale}/admin/search`} role="search" className="flex gap-2">
        <label htmlFor="adm-q" className="sr-only">
          {t("searchLabel")}
        </label>
        <input
          id="adm-q"
          name="q"
          minLength={2}
          maxLength={60}
          placeholder={t("searchLabel")}
          className="min-h-11 min-w-0 flex-1 rounded-md border border-border bg-bg px-3 text-sm text-text"
        />
        <button type="submit" className="btn-vivid min-h-11 rounded-md px-5 text-sm font-semibold">
          {t("searchGo")}
        </button>
      </form>
      {quick.length > 0 ? (
        <nav aria-label={t("quick")} className="flex flex-wrap gap-2">
          {quick.map(([href, label]) => (
            <Link
              key={href}
              href={href!.replace("/admin", "/admin")}
              className="inline-flex min-h-11 items-center rounded-full border border-border bg-surface px-4 text-sm font-medium hover:border-primary"
            >
              {label}
            </Link>
          ))}
        </nav>
      ) : null}
      {showQueue ? (
        <section
          aria-labelledby="video-queue"
          className="grid gap-2 rounded-lg border border-border bg-surface p-4"
        >
          <h2 id="video-queue" className="font-semibold">
            {t("videoQueue")}
          </h2>
          <p className="text-sm text-text-2">
            {t("queueCounts", {
              queued: queue.queued,
              processing: queue.processing,
              failed: queue.failed,
            })}
          </p>
          {queue.oldestQueuedMin >= 10 ? (
            <p role="alert" className="text-sm text-danger">
              {t("converterOffline", { minutes: queue.oldestQueuedMin })}
            </p>
          ) : null}
          {queue.failed > 0 ? <p className="text-sm text-danger">{t("queueFailed")}</p> : null}
        </section>
      ) : null}
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map(([label, n]) => (
          <div key={label} className="rounded-lg border border-border bg-surface p-4">
            <dt className="text-sm text-text-2">{label}</dt>
            <dd className="mt-1 text-fluid-lg font-semibold">{n}</dd>
          </div>
        ))}
      </dl>
      {o ? (
        <section aria-labelledby="top" className="grid gap-2">
          <h2 id="top" className="text-fluid-base font-semibold">
            {t("topTitles")}
          </h2>
          {o.top_titles.length === 0 ? (
            <p className="text-sm text-text-2">{t("noViewing")}</p>
          ) : (
            <ol className="grid gap-1 rounded-lg border border-border bg-surface p-4 text-sm">
              {o.top_titles.map((x) => (
                <li key={x.title} className="flex justify-between gap-3">
                  <span>{x.title}</span>
                  <span className="text-text-2">
                    {t("views", { n: x.views })} · {t("hoursShort", { n: hours(x.seconds) })}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      ) : null}
      {daily && daily.length > 0 ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <section
            aria-labelledby="c-plays"
            className="rounded-lg border border-border bg-surface p-4"
          >
            <h2 id="c-plays" className="mb-2 text-fluid-base font-semibold">
              {t("chartPlays")}
            </h2>
            <StatsChart
              label={t("chartPlays")}
              points={daily.map((d) => ({ day: d.day, value: Number(d.plays) }))}
              valueLabel={(v) => String(v)}
            />
          </section>
          <section
            aria-labelledby="c-signups"
            className="rounded-lg border border-border bg-surface p-4"
          >
            <h2 id="c-signups" className="mb-2 text-fluid-base font-semibold">
              {t("chartSignups")}
            </h2>
            <StatsChart
              label={t("chartSignups")}
              points={daily.map((d) => ({ day: d.day, value: Number(d.signups) }))}
              valueLabel={(v) => String(v)}
            />
          </section>
        </div>
      ) : null}
      <section aria-labelledby="miss" className="grid gap-2">
        <h2 id="miss" className="text-fluid-base font-semibold">
          {t("noResultSearches")}
        </h2>
        {topMisses.length === 0 ? (
          <p className="text-sm text-text-2">{t("noMisses")}</p>
        ) : (
          <ul className="grid gap-1 rounded-lg border border-border bg-surface p-4 text-sm">
            {topMisses.map(([q, n]) => (
              <li key={q} className="flex justify-between gap-3">
                <span>{q}</span>
                <span className="text-text-2">× {n}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
