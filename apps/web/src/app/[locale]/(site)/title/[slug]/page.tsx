import { QueueButtons } from "@/components/music/QueueButtons";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { headers } from "next/headers";
import { Badge, Button, EpisodeList } from "@shomer/ui";
import { decideAccess, isCreditRole } from "@shomer/core";
import { getLocaleMeta } from "@shomer/i18n";
import { Comments } from "@/components/Comments";
import { getMyRoles } from "@/lib/admin/ctx";
import { rateTitleAction, toggleListAction } from "@/lib/actions/mylist";
import { addToPlaylistAction, toggleFollowSeriesAction } from "@/lib/actions/social";
import { getActiveProfile, getSession } from "@/lib/session";
import { adminClient, userClient } from "@/lib/supabase-server";
import { ButtonLink } from "@/components/ButtonLink";
import { CatalogRail } from "@/components/CatalogRail";
import { SectionTabs } from "@/components/SectionTabs";
import { ShareButton } from "@/components/ShareButton";
import { TrailerButton } from "@/components/TrailerButton";
import { Link } from "@/i18n/navigation";
import {
  getAlsoWatched,
  getRelated,
  getTitleDetail,
  isFollowingSeries,
  getMyRating,
  isInMyList,
  listPlaylists,
  type TitleDetail,
} from "@/lib/catalog";
import { visitorCountry } from "@/lib/country";
import { pageMetadata, siteUrl } from "@/lib/seo";
import { findTrailer } from "@/lib/trailer";

type Props = {
  params: Promise<{ locale: string; slug: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!SLUG.test(slug)) return {};
  const res = await getTitleDetail(locale, slug);
  if (!res.ok || !res.data) return { title: "Shomerr", robots: { index: false } };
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

export default async function TitlePage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  const sp = (await searchParams) ?? {};
  const commentStatus = Array.isArray(sp.c) ? sp.c[0] : sp.c;
  const dlError = Array.isArray(sp.dl) ? sp.dl[0] : sp.dl;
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

  // The same engine that guards playback also guards the page: kids / age limits of the active profile.
  const [session, profile] = await Promise.all([getSession(), getActiveProfile()]);
  const decision = decideAccess({
    action: "view_metadata",
    now: new Date(),
    country: "ZZ",
    title: {
      status: "published",
      availableFrom: null,
      availableUntil: null,
      ageRating: d.ageRating,
      isKidsSafe: d.isKids,
      kidsReviewApproved: d.kidsApproved,
      requirement: d.requirement,
      planIds: [],
      rights: [],
    },
    viewer: profile
      ? {
          accountActive: !session?.suspended,
          profile: { isKids: profile.isKids, maxAgeRating: profile.maxAgeRating },
          subscription: null,
          hasActiveRental: false,
          hasPurchase: false,
          deviceRegistered: false,
        }
      : null,
    usage: { activeStreams: 0, downloadsOnAccount: 0, downloadsOnDevice: 0 },
    planLimits: { maxStreams: 1, maxDownloads: 0, maxDownloadsPerDevice: 0, maxQuality: "360p" },
  });
  if (!decision.allowed) {
    return (
      <div
        role="alert"
        className="mx-auto grid max-w-prose gap-2 rounded-lg border border-border bg-surface p-6 text-center"
      >
        <h1 className="text-fluid-lg font-semibold">{tt("Kids.blockedTitle")}</h1>
        <p className="text-text-2">{tt("Kids.blockedBody")}</p>
        {profile?.isKids ? <p className="text-sm text-text-2">{tt("Kids.switchHint")}</p> : null}
      </div>
    );
  }
  const inList = profile ? await isInMyList(profile.id, d.slug) : false;
  const myRating = profile ? await getMyRating(profile.id, d.slug) : null;
  const followingSeries =
    profile && !profile.isKids && (d.type === "series" || d.type === "kids_series")
      ? await isFollowingSeries(profile.id, d.slug)
      : false;
  const trailer = await findTrailer({
    slug: d.slug,
    profile,
    suspended: session?.suspended ?? false,
    country: visitorCountry(await headers()),
  });
  const related = await getRelated(locale, d);
  const alsoWatched = await getAlsoWatched(locale, d.slug);
  const playlists =
    profile && !profile.isKids && d.type === "music_video" ? await listPlaylists() : [];
  const tb = await getTranslations({ locale, namespace: "Billing" });
  let owned = false;
  if (session && profile && (d.requirement === "rental" || d.requirement === "purchase")) {
    const u = await userClient();
    const now = new Date().toISOString();
    const [r, p] = await Promise.all([
      u!
        .from("rentals")
        .select("id,titles!inner(slug)")
        .eq("titles.slug", d.slug)
        .gt("expires_at", now)
        .limit(1)
        .maybeSingle(),
      u!
        .from("purchases")
        .select("id,titles!inner(slug)")
        .eq("titles.slug", d.slug)
        .limit(1)
        .maybeSingle(),
    ]);
    owned = Boolean(r.data || p.data);
  }
  const langName = (code: string) =>
    new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code;

  const access = {
    free: t("accessFree"),
    plan: t("accessPlan"),
    rental: t("accessRental"),
    purchase: t("accessPurchase"),
  }[d.requirement];
  const isSeries = d.type === "series" || d.type === "kids_series";
  const firstEpisode = isSeries
    ? [...d.episodes].sort((a, b) => a.season - b.season || a.number - b.number)[0]
    : { id: null };
  // Which files can be saved to the device (originals uploaded without conversion). The server re-checks access on click.
  const savable = new Set<string>();
  {
    const db = adminClient();
    const tid = db
      ? (await db.from("titles").select("id").eq("slug", d.slug).maybeSingle()).data?.id
      : null;
    if (db && tid) {
      const epIds = d.episodes.map((e) => e.id).filter(Boolean) as string[];
      const { data: files } = await db
        .from("video_assets")
        .select("title_id,episode_id")
        .eq("kind", "main")
        .eq("status", "ready")
        .eq("delivery", "direct")
        .or(`title_id.eq.${tid}${epIds.length ? `,episode_id.in.(${epIds.join(",")})` : ""}`);
      for (const f of files ?? []) savable.add(f.episode_id ?? "title");
    }
  }
  const saveHref = (e?: string) =>
    `/api/downloads/web?slug=${d.slug}&l=${locale}${e ? `&e=${e}` : ""}`;
  const minutes = d.durationS ? Math.round(d.durationS / 60) : null;
  const dir = getLocaleMeta(locale).dir;

  const primaryCta = !session ? (
    <ButtonLink href={`/sign-in?next=${encodeURIComponent(`/${locale}/title/${d.slug}`)}`}>
      {t("signInToPlay")}
    </ButtonLink>
  ) : !profile ? (
    <ButtonLink href="/profiles">{t("profileToPlay")}</ButtonLink>
  ) : firstEpisode ? (
    <ButtonLink href={`/watch/${d.slug}${firstEpisode.id ? `?e=${firstEpisode.id}` : ""}`}>
      {t("play")}
    </ButtonLink>
  ) : (
    <Button disabled reason={t("noEpisodes")}>
      {t("play")}
    </Button>
  );

  return (
    <article data-tabscope className="grid gap-8" dir={dir}>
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

      <header className="relative isolate grid gap-6 overflow-hidden rounded-3xl border border-border bg-surface p-5 shadow-md sm:p-8 md:grid-cols-[minmax(0,16rem)_1fr]">
        {d.backdropSrc ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={d.backdropSrc}
              alt=""
              aria-hidden
              className="absolute inset-0 -z-20 size-full scale-105 object-cover opacity-60 blur-[3px]"
            />
            <div
              aria-hidden
              className="absolute inset-0 -z-10 bg-linear-to-t from-bg via-bg/90 to-bg/50 sm:bg-linear-to-r sm:from-bg/95 sm:via-bg/85 sm:to-bg/40"
            />
          </>
        ) : null}
        {d.posterSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={d.posterSrc}
            alt=""
            className="animate-fade-up aspect-[2/3] w-full max-w-64 rounded-2xl object-cover shadow-lg"
          />
        ) : (
          <div
            aria-hidden
            className="grid aspect-[2/3] w-full max-w-64 place-items-center rounded-lg border border-border bg-linear-to-br from-surface-2 to-bg text-fluid-hero font-semibold text-accent"
          >
            {[...d.title][0]}
          </div>
        )}
        <div className="grid content-start gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{tt(`Types.${d.type}`)}</Badge>
            {d.isKids ? <Badge tone="kids">{tt("Badges.kids")}</Badge> : null}
            {d.isFree ? <Badge tone="success">{tt("Badges.free")}</Badge> : null}
            {d.isDemo ? <Badge>{t("demo")}</Badge> : null}
          </div>
          <div className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 grid lg:hidden [&_a]:min-h-12 [&_a]:w-full [&_a]:rounded-full [&_a]:text-base [&_a]:shadow-lg [&_button]:min-h-12 [&_button]:w-full">
            {primaryCta}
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
            <span className="hidden lg:contents">{primaryCta}</span>
            {trailer.ok ? (
              <TrailerButton
                slug={d.slug}
                labels={{
                  watch: t("watchTrailer"),
                  title: t("trailerOf", { title: d.title }),
                  close: tt("Common.close"),
                  loading: tt("Common.loading"),
                  failed: t("trailerFailed"),
                }}
              />
            ) : null}
            {session &&
            profile &&
            !profile.isKids &&
            !owned &&
            (d.requirement === "rental" || d.requirement === "purchase") ? (
              <ButtonLink href={`/checkout/title/${d.slug}`} variant="secondary">
                {d.requirement === "rental" ? tb("title.rent") : tb("title.buy")}
              </ButtonLink>
            ) : null}
            {session && profile ? (
              <form action={toggleListAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="slug" value={d.slug} />
                <input type="hidden" name="intent" value={inList ? "remove" : "add"} />
                <Button type="submit" variant="secondary">
                  {inList ? tt("Common.removeFromList") : tt("Common.addToList")}
                </Button>
              </form>
            ) : (
              <Button variant="secondary" disabled reason={tt("MyList.signInToUse")}>
                {tt("Common.addToList")}
              </Button>
            )}
            {session && profile ? (
              <div role="group" aria-label={tt("Rating.label")} className="flex items-center gap-1">
                {(
                  [
                    [-1, "👎", "dislike"],
                    [1, "👍", "like"],
                    [2, "❤️", "love"],
                  ] as const
                ).map(([value, icon, key]) => (
                  <form key={key} action={rateTitleAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="slug" value={d.slug} />
                    <input type="hidden" name="rating" value={myRating === value ? 0 : value} />
                    <button
                      type="submit"
                      aria-pressed={myRating === value}
                      aria-label={tt(`Rating.${key}`)}
                      title={tt(`Rating.${key}`)}
                      className={`inline-flex size-11 items-center justify-center rounded-full border text-lg ${myRating === value ? "border-primary bg-primary/15" : "border-border bg-surface"}`}
                    >
                      <span aria-hidden className={myRating === value ? "pop" : undefined}>
                        {icon}
                      </span>
                    </button>
                  </form>
                ))}
              </div>
            ) : (
              <p className="flex min-h-11 items-center text-sm text-text-2">
                {tt("Rating.signIn")}
              </p>
            )}
            {session &&
            profile &&
            !profile.isKids &&
            (d.type === "series" || d.type === "kids_series") ? (
              <form action={toggleFollowSeriesAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="slug" value={d.slug} />
                <input
                  type="hidden"
                  name="intent"
                  value={followingSeries ? "unfollow" : "follow"}
                />
                <Button type="submit" variant="secondary">
                  {followingSeries ? tt("Social.unfollowSeries") : tt("Social.followSeries")}
                </Button>
              </form>
            ) : null}
            {session && profile && !profile.isKids && d.type === "music_video" ? (
              <QueueButtons
                single
                tracks={[{ slug: d.slug, title: d.title }]}
                labels={{
                  playAll: tt("Music.playAll"),
                  shuffle: tt("Music.shuffle"),
                  addToQueue: tt("Music.addToQueue"),
                  added: tt("Music.added"),
                }}
              />
            ) : null}
            {playlists.length > 0 ? (
              <form action={addToPlaylistAction} className="flex items-center gap-2">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="slug" value={d.slug} />
                <select
                  name="playlistId"
                  aria-label={tt("Social.choosePlaylist")}
                  className="min-h-11 rounded-md border border-border bg-surface px-2"
                >
                  {playlists.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.name}
                    </option>
                  ))}
                </select>
                <Button type="submit" variant="secondary">
                  {tt("Social.addToPlaylist")}
                </Button>
              </form>
            ) : null}
            {!isSeries && savable.has("title") ? (
              <a
                href={saveHref()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border bg-surface-2 px-5 text-sm font-semibold text-text transition hover:border-primary"
              >
                <span aria-hidden>⬇</span>
                {t("saveFile")}
              </a>
            ) : null}
            {profile?.isKids ? null : (
              <ShareButton label={t("share")} copiedLabel={t("linkCopied")} title={d.title} />
            )}
          </div>
          {d.synopsis ? <p className="max-w-prose text-text-2">{d.synopsis}</p> : null}
        </div>
      </header>

      {dlError ? (
        <p role="alert" className="rounded-lg border border-danger bg-surface p-4 text-sm">
          {t.has(`saveErrors.${dlError}`)
            ? t(`saveErrors.${dlError}` as never)
            : t("saveErrors.generic")}
        </p>
      ) : null}

      <SectionTabs
        label={tt("Tabs.label")}
        tabs={[
          ...(isSeries ? [{ id: "episodes", label: tt("Tabs.episodes") }] : []),
          { id: "details", label: tt("Tabs.details") },
          { id: "discussion", label: tt("Tabs.discussion") },
          { id: "similar", label: tt("Tabs.similar") },
        ]}
      />

      <section data-tabpane="details" aria-labelledby="facts">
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
                        ({isCreditRole(c.role) ? t(`roles.${c.role}`) : c.role}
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
        <section data-tabpane="episodes" aria-labelledby="eps" className="grid gap-3">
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
                      ...(e.synopsis ? { synopsis: e.synopsis } : {}),
                      href: session && profile ? `/${locale}/watch/${d.slug}?e=${e.id}` : undefined,
                      actionLabel: t("play"),
                      ...(savable.has(e.id)
                        ? { downloadHref: saveHref(e.id), downloadLabel: t("saveFile") }
                        : {}),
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

      <div data-tabpane="similar" className="grid gap-8">
        <CatalogRail title={t("related")} cards={related.cards} locale={locale} />
      </div>
      <div data-tabpane="discussion">
        <Comments
          locale={locale}
          slug={d.slug}
          signedIn={Boolean(session)}
          profileId={profile?.id ?? null}
          isKids={profile?.isKids ?? false}
          isStaff={(await getMyRoles()).some((r) => r === "super_admin" || r === "content_admin")}
          status={commentStatus}
        />
      </div>
      <div data-tabpane="similar" className="grid gap-8">
        {alsoWatched.length > 0 ? (
          <CatalogRail title={t("alsoWatched")} cards={alsoWatched} locale={locale} />
        ) : null}
        {related.cards.length > 0 && related.reasons.length > 0 ? (
          <p className="-mt-6 text-sm text-text-2">
            {t("relatedWhy", { reasons: related.reasons.map((r) => t(`reason.${r}`)).join(", ") })}
          </p>
        ) : null}
      </div>
      <div>
        <ButtonLink href="/explore" variant="secondary">
          {tt("Home.ctaBrowse")}
        </ButtonLink>
      </div>
    </article>
  );
}
