import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LOCALE_CODES } from "@shomer/i18n";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return LOCALE_CODES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Offline" });
  return pageMetadata({ locale, path: "/offline", title: t("title"), noindex: true });
}

/** Precached by the service worker; shown when a navigation fails while offline. */
export default async function OfflinePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Offline" });
  return (
    <div className="mx-auto grid max-w-prose gap-3 text-center">
      <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
      <p className="text-text-2">{t("body")}</p>
      <div>
        <a
          href={`/${locale}`}
          className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 text-sm font-semibold text-bg"
        >
          {t("retry")}
        </a>
      </div>
    </div>
  );
}
