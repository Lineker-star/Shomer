import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ButtonLink } from "@/components/ButtonLink";
import { Player, type PlayerLabels } from "@/components/Player";
import { getTitleDetail } from "@/lib/catalog";
import { requireProfile } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

type Props = {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const UUID = /^[0-9a-f-]{36}$/i;

export default async function WatchPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!SLUG.test(slug)) notFound();
  // Signed in with a chosen profile; the server re-checks access when the session starts.
  const { session, profile } = await requireProfile(locale);
  const sp = await searchParams;
  const e = Array.isArray(sp.e) ? sp.e[0] : sp.e;
  const episodeId = e && UUID.test(e) ? e : null;
  const wantAudio = (Array.isArray(sp.audio) ? sp.audio[0] : sp.audio) === "1";

  const res = await getTitleDetail(locale, slug);
  if (!res.ok || !res.data) notFound();
  const d = res.data;
  const t = await getTranslations({ locale, namespace: "Player" });

  const ordered = [...d.episodes].sort((a, b) => a.season - b.season || a.number - b.number);
  const idx = episodeId ? ordered.findIndex((x) => x.id === episodeId) : -1;
  const current = idx >= 0 ? ordered[idx] : null;
  const next = idx >= 0 ? ordered[idx + 1] : undefined;
  const isSeries = d.type === "series" || d.type === "kids_series";
  if (isSeries && !current) notFound();

  const labels: PlayerLabels = {
    region: t("region"),
    loading: t("loading"),
    play: t("play"),
    pause: t("pause"),
    back10: t("back10"),
    forward10: t("forward10"),
    mute: t("mute"),
    unmute: t("unmute"),
    volume: t("volume"),
    seek: t("seek"),
    fullscreen: t("fullscreen"),
    pip: t("pip"),
    speed: t("speed"),
    quality: t("quality"),
    auto: t("auto"),
    captions: t("captions"),
    captionsOff: t("captionsOff"),
    captionStyle: t.raw("captionStyle") as PlayerLabels["captionStyle"],
    audioTrack: t("audioTrack"),
    help: t("help"),
    helpTitle: t("helpTitle"),
    helpClose: t("helpClose"),
    shortcuts: t("shortcuts"),
    skipIntro: t("skipIntro"),
    nextEpisode: t("nextEpisode"),
    nextIn: t.raw("nextIn") as string,
    cancel: t("cancel"),
    testMode: t("testMode"),
    cast: t("cast"),
    casting: t("casting"),
    castFailed: t("castFailed"),
    drmTest: t("drmTest"),
    retry: t("retry"),
    errorTitle: t("errorTitle"),
    dataUse: t.raw("dataUse") as string,
    dataSaver: t("dataSaver"),
    errors: Object.fromEntries(
      Object.keys(t.raw("errors") as Record<string, string>).map((k) => [k, t(`errors.${k}`)]),
    ),
  };
  const heading = current ? `${d.title} — ${current.title}` : d.title;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-fluid-xl font-semibold">{t("watchTitle", { title: heading })}</h1>
        <div className="flex flex-wrap gap-2">
          {d.type === "music_video" ? (
            <ButtonLink href={`/watch/${slug}${wantAudio ? "" : "?audio=1"}`} variant="secondary">
              {t(wantAudio ? "showVideo" : "audioOnly")}
            </ButtonLink>
          ) : null}
          <ButtonLink href={`/title/${slug}`} variant="secondary">
            {t("backToTitle")}
          </ButtonLink>
        </div>
      </div>
      <Player
        slug={slug}
        episodeId={current?.id ?? null}
        title={heading}
        labels={labels}
        locale={locale}
        subtitleLocale={profile.subtitleLocale}
        dataSaver={profile.dataSaver}
        watermarkId={session.userId.slice(0, 8)}
        allowSpeed={d.type !== "music_video"}
        audioOnly={wantAudio && d.type === "music_video"}
        nextHref={next ? `/${locale}/watch/${slug}?e=${next.id}` : null}
        autoplayNext={profile.autoplay && !(profile.isKids && next === undefined)}
      />
    </div>
  );
}
