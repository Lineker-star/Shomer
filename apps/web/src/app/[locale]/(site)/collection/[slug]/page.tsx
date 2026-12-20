import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CatalogCard } from "@/components/CatalogCard";
import { getCollection } from "@/lib/catalog";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string; slug: string }> };
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!SLUG.test(slug)) return {};
  const res = await getCollection(locale, slug);
  if (!res.ok || !res.data) return { robots: { index: false } };
  return pageMetadata({
    locale,
    path: `/collection/${slug}`,
    title: res.data.name,
    description: res.data.description ?? undefined,
    noindex: res.data.isDemo,
  });
}

export default async function CollectionPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!SLUG.test(slug)) notFound();
  const res = await getCollection(locale, slug);
  const common = await getTranslations({ locale, namespace: "Common" });
  if (!res.ok) {
    return (
      <div role="alert" className="rounded-lg border border-danger bg-surface p-6">
        <h1 className="font-semibold">{common("errorTitle")}</h1>
        <p className="mt-1 text-text-2">{common("errorBody")}</p>
      </div>
    );
  }
  if (!res.data) notFound();
  const c = res.data;
  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="text-fluid-xl font-semibold">{c.name}</h1>
        {c.description && !c.isDemo ? <p className="text-text-2">{c.description}</p> : null}
      </header>
      {c.cards.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface p-6">
          <h2 className="font-semibold">{common("emptyTitle")}</h2>
          <p className="text-text-2">{common("emptyBody")}</p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {c.cards.map((card) => (
            <li key={card.slug}>
              <CatalogCard card={card} locale={locale} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
