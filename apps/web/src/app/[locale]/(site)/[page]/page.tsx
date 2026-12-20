import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LEGAL_SLUGS, isLegalSlug } from "@/lib/browse";
import { pageMetadata } from "@/lib/seo";
import { LOCALE_CODES } from "@shomer/i18n";

type Props = { params: Promise<{ locale: string; page: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return LOCALE_CODES.flatMap((locale) => LEGAL_SLUGS.map((page) => ({ locale, page })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, page } = await params;
  if (!isLegalSlug(page)) return {};
  const t = await getTranslations({ locale, namespace: "Legal" });
  return pageMetadata({
    locale,
    path: `/${page}`,
    title: t(`${page}.title`),
    description: t(`${page}.body`),
  });
}

export default async function LegalPage({ params }: Props) {
  const { locale, page } = await params;
  if (!isLegalSlug(page)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Legal" });
  return (
    <article className="mx-auto grid max-w-prose gap-4">
      <h1 className="text-fluid-xl font-semibold">{t(`${page}.title`)}</h1>
      <p role="note" className="rounded-md border border-warning bg-surface p-3 text-sm">
        {t("draftNotice")}
      </p>
      <p className="text-text-2">{t(`${page}.body`)}</p>
    </article>
  );
}
