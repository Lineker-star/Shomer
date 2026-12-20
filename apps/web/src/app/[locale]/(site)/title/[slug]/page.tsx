import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge, Button, EpisodeList } from "@shomer/ui";
import { getLocaleMeta } from "@shomer/i18n";
import { ButtonLink } from "@/components/ButtonLink";
import { CatalogRail } from "@/components/CatalogRail";
import { ShareButton } from "@/components/ShareButton";
import { Link } from "@/i18n/navigation";
import { getRelated, getTitleDetail, type TitleDetail } from "@/lib/catalog";
import { pageMetadata, siteUrl } from "@/lib/seo";

type Props = { params: Promise<{ locale: string; slug: string }> };

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!SLUG.test(slug)) return {};
  const res = await getTitleDetail(locale, slug);
  if (!res.ok || !res.data) return { title: "Shomer", robots: { index: false } };
  const d = res.data;
  return pageMetadata({
    locale,
    path: `/title/${slug}`,
    title: d.title,
    description: d.synopsis ?? d.tagline ?? undefined,
    // Demo titles must never be indexed.
    noindex: d.isDemo,
    type:
      d.type === "series" || d.type === "kids_series"
        ? "video.tv_show"
        : d.type === "music_video"
          ? "music.song"
          : "video.movie",
  });
}

function jsonLd(d: TitleDetail, locale: string) {
  const isSeries = d.type === "series" || d.type === "kids_series";
  return {
    "@context": "https://schema.org",
    "@type": isSeries ? "TVSeries" : d.type === "music_video" ? "MusicVideoObject" : "Movie",
    name: d.title,
    description: d.synopsis ?? d.tagline ?? undefined,
    datePublished: d.year ? String(d.year) : undefined,
    inLanguage: d.originalLocale,
    url: `${siteUrl()}/${locale}/title/${d.slug}`,
    isFamilyFriendly: d.isKids || undefined,
  };
}

function DetailList({ label, values }: { label: string; values: string[] }) {
  if (values.length === 0) return null;
  return (
    <div>
      <dt className="text-sm text-text-2">{label}</dt>
      <dd className="mt-0.5">{values.join(", ")}</dd>
    </div>
  );
}

export default async function TitlePage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!SLUG.test(slug)) notFound();
  const res = await getTitleDetail(locale, slug);
  if (!res.ok) {
    const c = await getTranslations({ locale, namespace: "Common" });
    return (
      <div role="alert" className="rounded-lg border border-danger bg-surface p-6">
        <h1 className="font-semibold">{c("errorTitle")}</h1>
        <p className="mt-1 text-text-2">{c("errorBody")}</p>
      </div>
    );
  }
  if (!res.data) notFound();
  const d = res.data;
  const t = await getTranslations({ locale, namespace: "Title" });
  const tt = await getTranslations({ locale });
  const related = await getRelated(locale, d);
  const langName = (code: string) =>
    new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code;

  const access = {
    free: t("accessFree"),
    plan: t("accessPlan"),
    rental: t("accessRental"),
    purchase: t("accessPurchase"),
  }[d.requirement];
  const isSeries = d.type === "series" || d.type === "kids_series";
  const minutes = d.durationS ? Math.round(d.durationS / 60) : null;
  const dir = getLocaleMeta(locale).dir;

  return (
    <article className="grid gap-8" dir={dir}>
      <script
        type="application/ld+json"
        // Escape "<" so title text can never close the script element.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd(d, locale)).replace(/</g, "\\u003c"),
        }}
      />
      <Link href="/explore" className="text-sm text-primary underline underline-offset-4">
        {t("back")}
      </Link>

      <header className="grid gap-4 md:grid-cols-[minmax(0,16rem)_1fr]">
        <div
          aria-hidden
          className="grid aspect-[2/3] w-full max-w-64 place-items-center rounded-lg border border-border bg-linear-to-br from-surface-2 to-bg text-fluid-hero font-semibold text-accent"
        >
          {[...d.title][0]}
        </div>
        <div className="grid content-start gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{tt(`Types.${d.type}`)}</Badge>
            {d.isKids ? <Badge tone="kids">{tt("Badges.kids")}</Badge> : null}
            {d.isFree ? <Badge tone="success">{tt("Badges.free")}</Badge> : null}
            {d.isDemo ? <Badge>{t("demo")}</Badge> : null}
          </div>
          <h1 className="text-fluid-xl font-semibold">{d.title}</h1>
          {d.tagline ? <p className="text-fluid-base text-accent">{d.tagline}</p> : null}
          <p className="text-sm text-text-2">
            {[
              d.year,
              minutes ? t("duration", { minutes }) : null,
              d.ageRating === "all" ? t("ageAll") : t("age", { rating: d.ageRating }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="text-sm">{access}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled reason={t("playDisabled")}>
              {tt("Common.play")}
            </Button>
            <Button variant="secondary" disabled reason={t("listDisabled")}>
              {tt("Common.addToList")}
            </Button>
            <ShareButton label={t("share")} copiedLabel={t("linkCopied")} title={d.title} />
          </div>
          {d.synopsis ? <p className="max-w-prose text-text-2">{d.synopsis}</p> : null}
        </div>
      </header>

      <section aria-labelledby="facts">
        <h2 id="facts" className="sr-only">
          {t("credits")}
        </h2>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <DetailList label={t("genres")} values={d.genres} />
          <DetailList label={t("themes")} values={d.themes} />
          <DetailList label={t("countries")} values={d.countries} />
          <DetailList
            label={t("audio")}
            values={d.audio.map((a) =>
              a.original
                ? t("originalAudio", { language: langName(a.locale) })
                : langName(a.locale),
            )}
          />
          <DetailList label={t("advisories")} values={d.advisories} />
          <DetailList label={t("bibleRefs")} values={d.bibleRefs} />
          {d.credits.length > 0 ? (
            <div className="sm:col-span-2 lg:col-span-3">
              <dt className="text-sm text-text-2">{t("credits")}</dt>
              <dd className="mt-0.5">
                <ul className="flex flex-wrap gap-x-4 gap-y-1">
                  {d.credits.map((c, i) => (
                    <li key={i}>
                      {c.artistSlug ? (
                        <Link
                          href={`/artist/${c.artistSlug}`}
                          className="text-primary underline underline-offset-4"
                        >
                          {c.name}
                        </Link>
                      ) : (
                        c.name
                      )}{" "}
                      <span className="text-text-2">
                        ({c.role}
                        {c.character ? `: ${c.character}` : ""})
                      </span>
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          ) : null}
        </dl>
      </section>

      {isSeries ? (
        <section aria-labelledby="eps" className="grid gap-3">
          <h2 id="eps" className="text-fluid-lg font-semibold">
            {t("episodes")}
          </h2>
          {d.episodes.length === 0 ? (
            <p className="text-text-2">{t("noEpisodes")}</p>
          ) : (
            [...new Set(d.episodes.map((e) => e.season))].map((season) => (
              <div key={season} className="grid gap-2">
                <h3 className="font-medium">{t("season", { number: season })}</h3>
                <EpisodeList
                  label={t("season", { number: season })}
                  episodes={d.episodes
                    .filter((e) => e.season === season)
                    .map((e) => ({
                      id: e.id,
                      number: e.number,
                      title: e.title,
                      durationLabel: e.durationS
                        ? t("duration", { minutes: Math.round(e.durationS / 60) })
                        : "",
                    }))}
                />
              </div>
            ))
          )}
        </section>
      ) : null}

      <CatalogRail title={t("related")} cards={related} locale={locale} />
      <div>
        <ButtonLink href="/explore" variant="secondary">
          {tt("Home.ctaBrowse")}
        </ButtonLink>
      </div>
    </article>
  );
}
