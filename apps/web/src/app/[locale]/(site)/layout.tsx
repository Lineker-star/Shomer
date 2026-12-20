import { setRequestLocale } from "next-intl/server";
import { getTranslations } from "next-intl/server";
import { getActiveProfile } from "@/lib/session";
import { MusicProvider } from "@/components/music/MusicPlayer";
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
  const tm = await getTranslations({ locale, namespace: "Music" });
  const kids = (await getActiveProfile())?.isKids ?? false;
  const labels = {
    region: tm("region"),
    play: tm("play"),
    pause: tm("pause"),
    next: tm("next"),
    prev: tm("prev"),
    shuffle: tm("shuffle"),
    repeat: { off: tm("repeatOff"), all: tm("repeatAll"), one: tm("repeatOne") },
    queue: tm("queue"),
    closeQueue: tm("closeQueue"),
    clear: tm("clear"),
    remove: tm("remove"),
    empty: tm("empty"),
    loading: tm("loading"),
    error: tm("error"),
    nowPlaying: tm("nowPlaying"),
  };
  return (
    <MusicProvider labels={labels}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-bg"
      >
        {t("skipToContent")}
      </a>
      <SiteHeader locale={locale} />
      <main
        id="main"
        data-kids={kids || undefined}
        className={`mx-auto w-full max-w-7xl px-4 py-8 ${kids ? "text-fluid-base" : ""}`}
      >
        {children}
      </main>
      {kids ? null : <SiteFooter locale={locale} />}
      <PwaClient />
    </MusicProvider>
  );
}
