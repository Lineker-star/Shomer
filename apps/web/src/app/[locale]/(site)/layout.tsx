import { setRequestLocale } from "next-intl/server";
import { getTranslations } from "next-intl/server";
import { PwaClient } from "@/components/PwaClient";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default async function SiteLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Site" });
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-bg"
      >
        {t("skipToContent")}
      </a>
      <SiteHeader locale={locale} />
      <main id="main" className="mx-auto w-full max-w-7xl px-4 py-8">
        {children}
      </main>
      <SiteFooter locale={locale} />
      <PwaClient />
    </>
  );
}
