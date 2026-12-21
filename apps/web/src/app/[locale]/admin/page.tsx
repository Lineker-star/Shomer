import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";

export default async function Dashboard({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale);
  const t = await getTranslations({ locale, namespace: "Admin.dashboard" });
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
