import type { Metadata, Viewport } from "next";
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
import { siteUrl } from "@/lib/seo";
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

export const viewport: Viewport = {
  themeColor: "#0d0d12",
  colorScheme: "light dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/** Runs before first paint so the chosen theme never flashes. Light is the default. */
const THEME_SCRIPT = `try{var t=localStorage.getItem("shomer-theme");if(t==="light")document.documentElement.dataset.theme="light"}catch(e){}`;

type Props = { children: React.ReactNode; params: Promise<{ locale: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALE_CODES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "Meta" });
  return {
    title: { default: t("title"), template: "%s · Shomerr" },
    description: t("description"),
    metadataBase: new URL(siteUrl()),
    manifest: `/${locale}/manifest.webmanifest`,
    applicationName: "Shomerr",
    icons: {
      icon: [
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: "/icons/apple-touch-icon.png",
    },
    appleWebApp: { capable: true, title: "Shomerr", statusBarStyle: "black-translucent" },
  };
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const meta = getLocaleMeta(locale);
  const fontClass = fonts[meta.font].className;

  return (
    <html lang={locale} dir={meta.dir} data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className={fontClass}>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
