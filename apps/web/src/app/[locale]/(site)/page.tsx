import { androidLinks } from "@/lib/app-links";
import type { Metadata } from "next";
import { Fragment, type ReactNode } from "react";
import type { HomeRailKey } from "@shomer/core";
import { headers } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Billboard } from "@/components/Billboard";
import { ContinueRail } from "@/components/ContinueRail";
import { CatalogRail } from "@/components/CatalogRail";
import { GetTheApp } from "@/components/GetTheApp";
import { InstallSection } from "@/components/InstallSection";
import { Link } from "@/i18n/navigation";
import {
  allowedForProfile,
  type CardModel,
  getBecauseYouWatched,
  getContinueWatching,
  getDislikedSlugs,
  getHomePlan,
  getHomeRails,
  getNewEpisodesFromFollowed,
  getPopularInCountry,
  getPopularThisWeek,
  listCollections,
} from "@/lib/catalog";
import { visitorCountry } from "@/lib/country";
import { getActiveProfile } from "@/lib/session";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata({ locale, path: "", title: t("title"), description: t("description") });
}

export default async function HomePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale });
  const country = visitorCountry(await headers());
  const [rails, plan, collections, profile] = await Promise.all([
    getHomeRails(locale),
    getHomePlan(locale, country),
    listCollections(locale),
    getActiveProfile(),
  ]);
  const continueItems = profile ? await getContinueWatching(locale, profile) : [];
  const [because0, disliked] = await Promise.all([
    profile ? getBecauseYouWatched(locale, profile) : Promise.resolve(null),
    profile ? getDislikedSlugs(profile.id) : Promise.resolve(new Set<string>()),
  ]);
  const keep = (cards: CardModel[]) => cards.filter((c) => !disliked.has(c.slug));
  const because = because0 ? { ...because0, cards: keep(because0.cards) } : null;
  const [popular0, freshEpisodes0, local0] = await Promise.all([
    getPopularThisWeek(locale),
    profile && !profile.isKids ? getNewEpisodesFromFollowed(locale, profile) : Promise.resolve([]),
    getPopularInCountry(locale, country),
  ]);
  const local = keep(local0);
  const countryName = country
    ? new Intl.DisplayNames([locale], { type: "region" }).of(country)
    : undefined;

  const popular = keep(popular0);
  const freshEpisodes = keep(freshEpisodes0);

  const heroCards = rails.ok
    ? [...plan.hero, ...rails.data.featured, ...rails.data.films, ...rails.data.newest]
        .filter(
          (c, i, all) =>
            c.imageSrc && c.type !== "music_video" && all.findIndex((x) => x.slug === c.slug) === i,
        )
        .slice(0, 3)
    : [];
  const https = (v: string | undefined) => (v && /^https:\/\//.test(v) ? v : null);
  const { play, apk } = androidLinks();
  const androidUrl = play ?? apk;
  const iosUrl = https(process.env.NEXT_PUBLIC_APP_STORE_URL);
  const benefits = [1, 2, 3, 4, 5] as const;
  const faqs = [1, 2, 3, 4] as const;

  const billboard =
    profile && rails.ok
      ? [
          ...plan.hero,
          ...rails.data.featured,
          ...rails.data.films,
          ...rails.data.series,
          ...rails.data.newest,
        ]
          .filter((c) => allowedForProfile(c, profile) && (c.backdropSrc || c.imageSrc))
          .at(0)
      : undefined;

  const rail = (key: string, cards: CardModel[], seeAllHref?: string) => (
    <CatalogRail title={t(`Rails.${key}`)} cards={cards} locale={locale} seeAllHref={seeAllHref} />
  );
  // Every built-in row by name; the editors choose which ones show and in what order (Admin > Editorial > Home page).
  const rows: Partial<Record<HomeRailKey, ReactNode>> = rails.ok
    ? {
        continue: <ContinueRail items={continueItems} locale={locale} />,
        because: because ? (
          <CatalogRail
            title={t("Social.becauseYouWatched", { title: because.title })}
            cards={because.cards}
            locale={locale}
          />
        ) : null,
        new_episodes: (
          <CatalogRail title={t("Social.newEpisodes")} cards={freshEpisodes} locale={locale} />
        ),
        local:
          local.length >= 3 && countryName ? (
            <CatalogRail
              title={t("Wall.popularIn", { country: countryName })}
              cards={local.slice(0, 12)}
              locale={locale}
            />
          ) : null,
        top10: (
          <CatalogRail
            title={t("Rails.top10")}
            cards={popular.slice(0, 10)}
            locale={locale}
            ranked
          />
        ),
        featured: rail("featured", rails.data.featured),
        films: rail("films", rails.data.films, "/explore?type=films"),
        series: rail("series", rails.data.series, "/explore?type=series"),
        kids: rail("kids", rails.data.kids, "/explore?type=kids"),
        music: rail("music", rails.data.music, "/explore?type=music"),
        africa: rail("africa", rails.data.africa, "/explore?region=africa"),
        world: rail("world", rails.data.world, "/explore?region=world"),
        newest: rail("newest", rails.data.newest),
      }
    : {};

  return (
    <div className="grid gap-8 md:gap-12">
      {billboard ? <Billboard card={billboard} locale={locale} /> : null}
      {billboard ? null : (
        <section className="bg-vivid relative isolate overflow-hidden rounded-3xl p-5 shadow-lg sm:p-12">
          <span
            aria-hidden
            className="sparkle"
            style={{ insetBlockStart: "12%", insetInlineStart: "46%" }}
          />
          <span
            aria-hidden
            className="sparkle"
            style={{ insetBlockStart: "70%", insetInlineStart: "38%", animationDelay: "1.2s" }}
          />
          <span
            aria-hidden
            className="sparkle"
            style={{ insetBlockStart: "25%", insetInlineStart: "92%", animationDelay: "2.1s" }}
          />
          <div
            aria-hidden
            className="absolute -z-10 size-96 rounded-full bg-white/10 blur-2xl"
            style={{ insetBlockStart: "-6rem", insetInlineEnd: "-4rem" }}
          />
          <div className="grid items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
            <div className="animate-fade-up grid gap-5 text-start">
              <p className="text-fluid-base font-semibold tracking-wide text-white/90">
                {t("Brand.tagline")}
              </p>
              <h1 className="max-w-3xl text-fluid-hero font-extrabold leading-[1.05]">
                {t("Home.heroTitle")}
              </h1>
              <p className="max-w-prose text-fluid-base text-white/90">{t("Home.heroBody")}</p>
              <div className="grid gap-3 sm:flex sm:flex-wrap">
                <Link
                  href="/explore"
                  className="inline-flex min-h-12 items-center justify-center rounded-full bg-white px-7 font-semibold text-violet-800 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg"
                >
                  {t("Home.ctaBrowse")}
                </Link>
                <Link
                  href="/explore?type=kids"
                  className="inline-flex min-h-12 items-center justify-center rounded-full border-2 border-white/80 px-7 font-semibold text-white transition hover:bg-white/15"
                >
                  {t("Home.ctaKids")}
                </Link>
              </div>
              <div className="hide-in-app grid gap-2">
                <p className="font-semibold text-white">{t("Download.getTitle")}</p>
                <GetTheApp tone="hero" androidUrl={androidUrl} iosUrl={iosUrl} />
              </div>
            </div>
            {heroCards.length > 0 ? (
              <ul aria-hidden className="hidden items-center justify-center gap-4 lg:flex">
                {heroCards.map((c, i) => (
                  <li
                    key={c.slug}
                    className="animate-float w-36 shrink-0 overflow-hidden rounded-xl border-2 border-white/60 shadow-lg xl:w-44"
                    style={{
                      ["--r" as string]: `${(i - 1) * 4}deg`,
                      animationDelay: `${i * 0.8}s`,
                      marginBlockStart: i === 1 ? "-2rem" : "2rem",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={c.imageSrc ?? ""}
                      alt=""
                      className="aspect-[2/3] w-full object-cover"
                    />
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </section>
      )}

      {!rails.ok ? (
        <section
          role={rails.reason === "error" ? "alert" : undefined}
          className="rounded-lg border border-border bg-surface p-6"
        >
          <p className="text-text">
            {rails.reason === "unconfigured" ? t("Home.catalogEmpty") : t("Home.catalogError")}
          </p>
        </section>
      ) : rails.data.newest.length === 0 ? (
        <section className="rounded-lg border border-border bg-surface p-6">
          <p className="text-text">{t("Home.catalogEmpty")}</p>
        </section>
      ) : (
        <div className="grid gap-6 md:gap-10">
          {plan.order.map((item) =>
            item.kind === "rail" ? (
              <Fragment key={item.key}>{rows[item.key]}</Fragment>
            ) : (
              <CatalogRail
                key={`c-${item.slug}`}
                title={plan.collections.get(item.slug)?.name ?? item.slug}
                cards={keep(plan.collections.get(item.slug)?.cards ?? [])}
                locale={locale}
                seeAllHref={`/collection/${item.slug}`}
              />
            ),
          )}
        </div>
      )}

      {collections.length > 0 ? (
        <section aria-labelledby="collections" className="grid gap-3">
          <h2 id="collections" className="text-fluid-lg font-semibold">
            {t("Home.collections")}
          </h2>
          <ul className="flex flex-wrap gap-3">
            {collections.map((c) => (
              <li key={c.slug}>
                <Link
                  href={`/collection/${c.slug}`}
                  className="inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-4 text-sm hover:border-primary"
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="benefits" className="hide-in-app grid gap-4">
        <h2 id="benefits" className="text-fluid-lg font-semibold">
          {t("Home.benefitsTitle")}
        </h2>
        <ul
          tabIndex={0}
          aria-label={t("Home.benefitsTitle")}
          className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3 sm:gap-4"
        >
          {benefits.map((n) => (
            <li
              key={n}
              className="w-[78%] shrink-0 snap-start rounded-lg border border-border bg-surface p-4 sm:w-auto"
            >
              <h3 className="font-semibold">{t(`Home.benefit${n}Title`)}</h3>
              <p className="mt-1 text-sm text-text-2">{t(`Home.benefit${n}Body`)}</p>
            </li>
          ))}
        </ul>
      </section>

      <div className="hide-in-app">
        <InstallSection />
      </div>

      <section aria-labelledby="faq" className="hide-in-app grid gap-3">
        <h2 id="faq" className="text-fluid-lg font-semibold">
          {t("Home.faqTitle")}
        </h2>
        <div className="grid gap-2">
          {faqs.map((n) => (
            <details key={n} className="rounded-lg border border-border bg-surface p-4">
              <summary className="fold flex min-h-11 cursor-pointer items-center font-medium">
                {t(`Home.faq${n}Q`)}
              </summary>
              <p className="mt-2 text-text-2">{t(`Home.faq${n}A`)}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
