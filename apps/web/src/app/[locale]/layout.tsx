import type { Metadata } from "next";
import {
  Inter,
  Noto_Sans_Arabic,
  Noto_Sans_Devanagari,
  Noto_Sans_SC,
  Noto_Sans_TC,
} from "next/font/google";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getLocaleMeta, isLocale, LOCALE_CODES } from "@shomer/i18n";
import "./globals.css";

// One font per script family, applied only for the matching locale (SPEC 7.3).
// CJK/Devanagari are not preloaded and are split by unicode-range, so other locales never download them.
const inter = Inter({ subsets: ["latin", "latin-ext", "cyrillic"], display: "swap" });
const notoArabic = Noto_Sans_Arabic({ subsets: ["arabic"], display: "swap", preload: false });
const notoSC = Noto_Sans_SC({ subsets: ["latin"], display: "swap", preload: false });
const notoTC = Noto_Sans_TC({ subsets: ["latin"], display: "swap", preload: false });
const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  display: "swap",
  preload: false,
});
const fonts = {
  latin: inter,
  arabic: notoArabic,
  sc: notoSC,
  tc: notoTC,
  devanagari: notoDevanagari,
} as const;

type Props = { children: React.ReactNode; params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return LOCALE_CODES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "Meta" });
  return {
    title: t("title"),
    description: t("description"),
    alternates: {
      languages: Object.fromEntries(LOCALE_CODES.map((l) => [l, `/${l}`])),
    },
  };
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const meta = getLocaleMeta(locale);
  const fontClass = fonts[meta.font].className;

  return (
    <html lang={locale} dir={meta.dir}>
      <body className={fontClass}>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
