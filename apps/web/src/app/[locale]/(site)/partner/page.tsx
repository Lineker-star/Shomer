import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requirePartner } from "@/lib/partner";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Partner" });
  return pageMetadata({ locale, path: "/partner", title: t("title"), noindex: true });
}

export default async function PartnerHome({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db, partner } = await requirePartner(locale);
  const t = await getTranslations({ locale, namespace: "Partner" });
  const [{ data: subs, error: subsErr }, { data: stats }] = await Promise.all([
    db
      .from("partner_submissions")
      .select("id,title,status,updated_at")
      .eq("partner_id", partner.id)
      .order("updated_at", { ascending: false }),
    db.rpc("partner_stats", { p_partner: partner.id }),
  ]);
  const views = (stats ?? []).reduce((n, s) => n + Number(s.views), 0);
  const hours = Math.round((stats ?? []).reduce((n, s) => n + Number(s.watch_seconds), 0) / 3600);
  return (
    <div className="grid max-w-3xl gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-fluid-xl font-semibold">{t("heading", { name: partner.name })}</h1>
        <Link
          href="/partner/new"
          className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-bg"
        >
          {t("newSubmission")}
        </Link>
      </div>
      <section aria-labelledby="p-stats" className="rounded-lg border border-border bg-surface p-4">
        <h2 id="p-stats" className="text-fluid-base font-semibold">
          {t("stats")}
        </h2>
        {(stats ?? []).length === 0 ? (
          <p className="mt-2 text-text-2">{t("statsEmpty")}</p>
        ) : (
          <>
            <p className="mt-2 text-text-2">{t("statsTotals", { views, hours })}</p>
            <ul className="mt-2 grid gap-1 text-sm">
              {(stats ?? []).map((s) => (
                <li key={s.title_id} className="flex justify-between gap-3">
                  <span>{s.slug}</span>
                  <span className="text-text-2">
                    {t("statsRow", {
                      views: Number(s.views),
                      hours: Math.round(Number(s.watch_seconds) / 3600),
                    })}
                  </span>
                </li>
              ))}
            </ul>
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
