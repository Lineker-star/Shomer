import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { liveEnabled, listLiveEvents, type LiveCard } from "@/lib/live";
import { pageMetadata } from "@/lib/seo";
import { getActiveProfile } from "@/lib/session";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Live" });
  return pageMetadata({ locale, path: "/live", title: t("title") });
}

export default async function LivePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await liveEnabled())) notFound();
  const t = await getTranslations({ locale, namespace: "Live" });
  const fmt = await getFormatter({ locale });
  const kids = (await getActiveProfile())?.isKids ?? false;
  const events = await listLiveEvents();
  const group = (s: LiveCard["status"]) =>
    events.filter((e) => e.status === s).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const sections: [string, LiveCard[]][] = [
    ["liveNow", group("live")],
    ["upcoming", group("scheduled")],
    ["past", group("ended").reverse()],
  ];
  return (
    <div className="grid max-w-3xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
      {kids ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">
          {t("kidsNone")}
        </p>
      ) : null}
      {!kids && events.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">{t("empty")}</p>
      ) : null}
      {kids
        ? null
        : sections.map(([key, list]) =>
            list.length === 0 ? null : (
              <section key={key} aria-labelledby={`l-${key}`}>
                <h2 id={`l-${key}`} className="mb-2 text-fluid-base font-semibold">
                  {t(key)}
                </h2>
                <ul className="grid gap-2">
                  {list.map((e) => (
                    <li key={e.id}>
                      <Link
                        href={`/live/${e.slug}`}
                        className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-4 py-3 hover:bg-surface-2"
                      >
                        <span>
                          {e.title}
                          {e.isDemo ? (
                            <span className="ms-2 text-xs text-text-2">{t("demo")}</span>
                          ) : null}
                        </span>
                        <span className="text-sm text-text-2">
                          {fmt.dateTime(new Date(e.startsAt), {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ),
          )}
    </div>
  );
}
