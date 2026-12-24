import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CatalogRail } from "@/components/CatalogRail";
import {
  getHomeRails,
  getNewEpisodesFromFollowed,
  getPopularThisWeek,
  allowedForProfile,
} from "@/lib/catalog";
import { getActiveProfile } from "@/lib/session";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "NewPage" });
  return pageMetadata({ locale, path: "/new", title: t("title"), description: t("body") });
}

export default async function NewAndPopularPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale });
  const profile = await getActiveProfile();
  const [rails, popular, fresh] = await Promise.all([
    getHomeRails(locale),
    getPopularThisWeek(locale),
    profile && !profile.isKids ? getNewEpisodesFromFollowed(locale, profile) : Promise.resolve([]),
  ]);
  const newest = rails.ok ? rails.data.newest.filter((c) => allowedForProfile(c, profile)) : [];
  const empty = popular.length === 0 && newest.length === 0 && fresh.length === 0;
  return (
    <div className="grid gap-8">
      <header className="grid gap-1">
        <h1 className="text-fluid-xl font-semibold">{t("NewPage.title")}</h1>
        <p className="text-text-2">{t("NewPage.body")}</p>
      </header>
      {!rails.ok && rails.reason === "error" ? (
        <p role="alert" className="rounded-lg border border-border bg-surface p-6">
          {t("Home.catalogError")}
        </p>
      ) : empty ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">
          {t("NewPage.empty")}
        </p>
      ) : (
        <>
          <CatalogRail
            title={t("Rails.top10")}
            cards={popular.slice(0, 10)}
            locale={locale}
            ranked
          />
          <CatalogRail title={t("Social.newEpisodes")} cards={fresh} locale={locale} />
          <CatalogRail title={t("NewPage.justAdded")} cards={newest} locale={locale} />
        </>
      )}
    </div>
  );
}
