import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { hideFromHistoryAction } from "@/lib/actions/social";
import { pageMetadata } from "@/lib/seo";
import { requireProfile } from "@/lib/session";
import { userClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "History" });
  return pageMetadata({ locale, path: "/history", title: t("title"), noindex: true });
}

export default async function HistoryPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { profile } = await requireProfile(locale);
  const t = await getTranslations({ locale, namespace: "History" });
  const db = await userClient();
  const { data, error } = db
    ? await db
        .from("watch_history")
        .select("id,watched_at,seconds_watched,title_id,titles(slug,original_title)")
        .eq("profile_id", profile.id)
        .order("watched_at", { ascending: false })
        .limit(100)
    : { data: null, error: { message: "unconfigured" } };
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  // One line per title (its latest view), newest first.
  const seen = new Set<string>();
  const rows = (data ?? []).filter((r) => {
    if (!r.titles || seen.has(r.title_id)) return false;
    seen.add(r.title_id);
    return true;
  });
  return (
    <div className="grid max-w-3xl gap-6">
      <div className="grid gap-1">
        <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
        <p className="text-text-2">{t("body")}</p>
      </div>
      {error ? (
        <p role="alert" className="rounded-lg border border-border bg-surface p-6">
          {t("error")}
        </p>
      ) : rows.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">{t("empty")}</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <Link
                  href={`/title/${r.titles!.slug}`}
                  className="line-clamp-1 font-medium text-primary underline-offset-4 hover:underline"
                >
                  {r.titles!.original_title}
                </Link>
                <p className="text-sm text-text-2">
                  {fmt.format(new Date(r.watched_at))} ·{" "}
                  {t("minutes", { n: Math.max(1, Math.round(r.seconds_watched / 60)) })}
                </p>
              </div>
              <form action={hideFromHistoryAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="titleId" value={r.title_id} />
                <button
                  type="submit"
                  className="min-h-11 rounded-md border border-border px-3 text-sm hover:border-primary"
                >
                  {t("hide")}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
