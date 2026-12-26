import { setRequestLocale } from "next-intl/server";
import { getTranslations } from "next-intl/server";
import { getActiveProfile } from "@/lib/session";
import { MusicProvider } from "@/components/music/MusicPlayer";
import { MobileTabs } from "@/components/MobileTabs";
import { OfflineBanner } from "@shomer/ui";
import { NativeBackBar, PullToRefresh } from "@/components/NativeChrome";
import { PwaClient } from "@/components/PwaClient";
import { ScrollReveal } from "@/components/ScrollReveal";
import { Tracker } from "@/components/Tracker";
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
  const tc = await getTranslations({ locale, namespace: "Common" });
  const tn = await getTranslations({ locale, namespace: "Nav" });
  const tsr = await getTranslations({ locale, namespace: "Search" });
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
      <div className="pointer-events-none fixed inset-x-3 top-[calc(0.5rem+env(safe-area-inset-top))] z-50 [&>*]:pointer-events-auto">
        <OfflineBanner title={tc("offline")} hint={tc("offlineHint")} />
      </div>
      <Tracker />
      <ScrollReveal />
      {kids ? null : <NativeBackBar />}
      <main
        id="main"
        data-kids={kids || undefined}
        className={`mx-auto w-full max-w-7xl px-4 py-6 md:py-8 ${kids ? "text-fluid-base" : "pb-24 lg:pb-8"}`}
      >
        {children}
      </main>
      {kids ? null : <SiteFooter locale={locale} />}
      {kids ? null : (
        <MobileTabs
          label={t("mobileNav")}
          tabs={[
            { href: "/", label: tn("home"), icon: "home" },
            { href: "/explore", label: tn("explore"), icon: "explore" },
            { href: "/community", label: tn("community"), icon: "community" },
            { href: "/my-list", label: tn("myList"), icon: "list" },
            { href: "/account", label: tn("myShomer"), icon: "me" },
          ]}
        />
      )}
      {kids ? null : <PullToRefresh label={t("refreshing")} />}
      <PwaClient />
    </MusicProvider>
  );
}
