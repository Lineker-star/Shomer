import { getTranslations, setRequestLocale } from "next-intl/server";
import { LocalTime } from "@/components/LocalTime";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Kind = "title" | "episode" | "ends" | "campaignStart" | "campaignEnd" | "live";
type Entry = { at: string; kind: Kind; name: string; href: string; problem?: boolean };

/** Everything with a date ahead, in one list: releases, titles leaving, campaigns and live events. */
export default async function ReleaseCalendar({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "content_admin"]);
  const t = await getTranslations({ locale, namespace: "Admin" });
  const now = new Date().toISOString();
  const [titles, episodes, ending, campaigns, live] = await Promise.all([
    db
      .from("titles")
      .select("id,original_title,publish_at,publish_error")
      .eq("status", "scheduled")
      .is("deleted_at", null),
    db
      .from("episodes")
      .select(
        "id,number,publish_at,publish_error,series_seasons!inner(number,series_title_id,titles(original_title))",
      )
      .eq("status", "scheduled"),
    db
      .from("titles")
      .select("id,original_title,available_until")
      .eq("status", "published")
      .is("deleted_at", null)
      .gt("available_until", now)
      .limit(200),
    db
      .from("collections")
      .select("id,slug,starts_at,ends_at,collection_translations(locale,name)")
      .eq("is_published", true)
      .or(`starts_at.gt.${now},ends_at.gt.${now}`),
    db
      .from("live_events")
      .select("id,title,starts_at")
      .eq("status", "scheduled")
      .gt("starts_at", now)
      .limit(200),
  ]);
  const failed = [titles, episodes, ending, campaigns, live].some((r) => r.error);
  const entries: Entry[] = [
    ...(titles.data ?? []).map((x) => ({
      at: x.publish_at!,
      kind: "title" as const,
      name: x.original_title,
      href: `/admin/titles/${x.id}`,
      problem: Boolean(x.publish_error),
    })),
    ...(episodes.data ?? []).map((x) => ({
      at: x.publish_at!,
      kind: "episode" as const,
      name: `${x.series_seasons.titles?.original_title ?? ""} · ${t("titles.season", { number: x.series_seasons.number })} · ${t("titles.episodeNumber")} ${x.number}`,
      href: `/admin/titles/${x.series_seasons.series_title_id}/episodes/${x.id}`,
      problem: Boolean(x.publish_error),
    })),
    ...(ending.data ?? []).map((x) => ({
      at: x.available_until!,
      kind: "ends" as const,
      name: x.original_title,
      href: `/admin/titles/${x.id}`,
    })),
    ...(campaigns.data ?? []).flatMap((c) => {
      const name =
        c.collection_translations.find((x) => x.locale === locale)?.name ??
        c.collection_translations[0]?.name ??
        c.slug;
      const href = `/admin/editorial/${c.id}`;
      return [
        ...(c.starts_at && c.starts_at > now
          ? [{ at: c.starts_at, kind: "campaignStart" as const, name, href }]
          : []),
        ...(c.ends_at && c.ends_at > now
          ? [{ at: c.ends_at, kind: "campaignEnd" as const, name, href }]
          : []),
      ];
    }),
    ...(live.data ?? []).map((x) => ({
      at: x.starts_at,
      kind: "live" as const,
      name: x.title,
      href: "/admin/live",
    })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return (
    <div className="grid max-w-3xl gap-6">
      <div>
        <h1 className="text-fluid-xl font-semibold">{t("calendar.title")}</h1>
        <p className="text-sm text-text-2">{t("calendar.intro")}</p>
      </div>
      {failed ? (
        <p role="alert" className="rounded-md border border-danger bg-surface p-3 text-sm">
          {t("errors.generic")}
        </p>
      ) : null}
      {entries.length === 0 && !failed ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">
          {t("calendar.empty")}
        </p>
      ) : (
        <ol className="divide-y divide-border rounded-lg border border-border bg-surface">
          {entries.map((e) => (
            <li
              key={`${e.kind}-${e.href}-${e.at}`}
              className="grid gap-1 p-4 text-sm sm:grid-cols-[13rem_1fr] sm:gap-4"
            >
              <LocalTime iso={e.at} locale={locale} className="font-medium" />
              <span>
                <span className="text-text-2">{t(`calendar.kinds.${e.kind}`)}: </span>
                <Link href={e.href} className="text-primary underline underline-offset-4">
                  {e.name}
                </Link>
                {e.problem ? (
                  <span className="block text-danger">{t("calendar.problem")}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
