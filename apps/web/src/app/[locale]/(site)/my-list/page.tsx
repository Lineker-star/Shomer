import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CatalogCard } from "@/components/CatalogCard";
import { CatalogRail } from "@/components/CatalogRail";
import { allowedForProfile, getLikedTitles, getMyList } from "@/lib/catalog";
import { pageMetadata } from "@/lib/seo";
import { requireProfile } from "@/lib/session";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "MyList" });
  return pageMetadata({ locale, path: "/my-list", title: t("title"), noindex: true });
}

export default async function MyListPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { profile } = await requireProfile(locale);
  const t = await getTranslations({ locale, namespace: "MyList" });
  const cards = (await getMyList(locale, profile.id)).filter((c) => allowedForProfile(c, profile));
  const liked = (await getLikedTitles(locale, profile.id)).filter((c) =>
    allowedForProfile(c, profile),
  );
  return (
    <div className="grid gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
      {cards.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">{t("empty")}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {cards.map((c) => (
            <li key={c.slug}>
              <CatalogCard card={c} locale={locale} />
            </li>
          ))}
        </ul>
      )}
      <CatalogRail title={t("liked")} cards={liked} locale={locale} />
    </div>
  );
}
