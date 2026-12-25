import { getTranslations } from "next-intl/server";
import { getLocaleMeta, isLocale, LOCALE_CODES } from "@shomer/i18n";

export function generateStaticParams() {
  return LOCALE_CODES.map((locale) => ({ locale }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) return new Response("Not found", { status: 404 });
  const t = await getTranslations({ locale, namespace: "Nav" });
  const ts = await getTranslations({ locale, namespace: "Search" });
  const meta = getLocaleMeta(locale);
  const manifest = {
    name: "Shomerr",
    short_name: "Shomerr",
    description: (await getTranslations({ locale, namespace: "Meta" }))("description"),
    id: `/${locale}`,
    start_url: `/${locale}?source=pwa`,
    scope: "/",
    lang: locale,
    dir: meta.dir,
    display: "standalone",
    background_color: "#0d0d12",
    theme_color: "#1e3a8a",
    categories: ["entertainment", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: ts("submit"),
        url: `/${locale}/search`,
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: t("myList"),
        url: `/${locale}/my-list`,
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: t("notifications"),
        url: `/${locale}/notifications`,
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: t("kids"),
        url: `/${locale}/explore?type=kids`,
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: t("music"),
        url: `/${locale}/explore?type=music`,
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: {
      "content-type": "application/manifest+json; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
