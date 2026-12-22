import type { Metadata } from "next";
import { LOCALE_CODES } from "@shomer/i18n";
import { getEnv } from "@/env";

export function siteUrl(): string {
  return getEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
}

/** Per-page metadata with canonical + hreflang alternates for every locale (path has no locale prefix). */
export function pageMetadata(opts: {
  locale: string;
  /** Path without locale, starting with "/" or empty for the home page. */
  path: string;
  title: string;
  description?: string;
  noindex?: boolean;
  type?: "website" | "video.movie" | "video.tv_show" | "music.song";
}): Metadata {
  const { locale, path, title, description, noindex, type = "website" } = opts;
  const languages: Record<string, string> = Object.fromEntries(
    LOCALE_CODES.map((l) => [l, `/${l}${path}`]),
  );
  languages["x-default"] = `/en${path}`;
  return {
    title,
    description,
    alternates: { canonical: `/${locale}${path}`, languages },
    openGraph: { title, description, type, url: `/${locale}${path}`, siteName: "Shomerr", locale },
    twitter: { card: "summary_large_image", title, description },
    robots: noindex ? { index: false, follow: true } : undefined,
  };
}
