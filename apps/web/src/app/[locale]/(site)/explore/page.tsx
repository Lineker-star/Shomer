import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CatalogCard } from "@/components/CatalogCard";
import { ButtonLink } from "@/components/ButtonLink";
import { isTypeFilter, TYPE_FILTERS, TYPE_FILTER_KEYS } from "@/lib/browse";
import {
  AGE_ORDER,
  exploreTitles,
  getExploreFacets,
  listGenres,
  type AgeRating,
  type SortKey,
} from "@/lib/catalog";
import { DURATION_FILTERS, type DurationFilter } from "@shomer/core";
import { pageMetadata } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const SORTS: SortKey[] = ["newest", "az", "featured"];

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Explore" });
  // Filtered views are not separate canonical pages.
  return pageMetadata({ locale, path: "/explore", title: t("title"), description: t("subtitle") });
}

const selectClass = "min-h-11 w-full rounded-md border border-border bg-bg px-3 text-sm text-text";

export default async function ExplorePage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Explore" });

  const typeParam = first(sp.type);
  const type = isTypeFilter(typeParam) ? typeParam : undefined;
  const region =
    first(sp.region) === "africa" || first(sp.region) === "world"
      ? (first(sp.region) as "africa" | "world")
      : undefined;
  const genre = first(sp.genre)?.match(/^[a-z0-9-]{1,40}$/) ? first(sp.genre) : undefined;
  const age = AGE_ORDER.includes(first(sp.age) as AgeRating)
    ? (first(sp.age) as AgeRating)
    : undefined;
  const access =
    first(sp.access) === "free" || first(sp.access) === "paid"
      ? (first(sp.access) as "free" | "paid")
      : undefined;
  const sort = SORTS.includes(first(sp.sort) as SortKey) ? (first(sp.sort) as SortKey) : "newest";
  const code = (k: string) => {
    const v = first(sp[k]);
    return v && /^[A-Za-z]{2,3}(-[A-Za-z]{2,4})?$/.test(v) ? v : undefined;
  };
  const language = code("language");
  const subtitles = code("subtitles");
  const country = code("country")?.toUpperCase();
  const theme = first(sp.theme)?.match(/^[a-z0-9-]{1,40}$/) ? first(sp.theme) : undefined;
  const yearParam = Number(first(sp.year));
  const year =
    Number.isInteger(yearParam) && yearParam >= 1900 && yearParam <= 2100 ? yearParam : undefined;
  const duration = DURATION_FILTERS.includes(first(sp.duration) as DurationFilter)
    ? (first(sp.duration) as DurationFilter)
    : undefined;
  const downloadable = first(sp.downloadable) === "1";
  const offset = Math.max(Number.parseInt(first(sp.offset) ?? "0", 10) || 0, 0);

  const [result, genres, facets] = await Promise.all([
    exploreTitles(locale, {
      types: type ? [...TYPE_FILTERS[type]] : undefined,
      region,
      genre,
      maxAge: age,
      access,
      language,
      subtitles,
      country,
      theme,
      year,
      duration,
      downloadable,
      sort,
      offset,
      limit: 24,
    }),
    listGenres(locale),
    getExploreFacets(locale),
  ]);
  const languages = new Intl.DisplayNames([locale], { type: "language" });
  const regions = new Intl.DisplayNames([locale], { type: "region" });
  const byLabel = (a: { label: string }, b: { label: string }) =>
    a.label.localeCompare(b.label, locale);
  const named = (codes: string[], names: Intl.DisplayNames) =>
    codes.map((v) => ({ value: v, label: names.of(v) ?? v })).sort(byLabel);
  // Only choices that lead somewhere are offered; a value from a shared link stays visible even when it no longer matches.
  const more: {
    name: string;
    label: string;
    value: string | undefined;
    options: { value: string; label: string }[];
  }[] = [
    {
      name: "language",
      label: t("language"),
      value: language,
      options: named(facets.languages, languages),
    },
    {
      name: "subtitles",
      label: t("subtitles"),
      value: subtitles,
      options: named(facets.subtitles, languages),
    },
    {
      name: "theme",
      label: t("theme"),
      value: theme,
      options: facets.themes.map((x) => ({ value: x.slug, label: x.name })),
    },
    {
      name: "country",
      label: t("country"),
      value: country,
      options: named(facets.countries, regions),
    },
    {
      name: "year",
      label: t("year"),
      value: year ? String(year) : undefined,
      options: facets.years.map((y) => ({ value: String(y), label: String(y) })),
    },
    {
      name: "duration",
      label: t("duration"),
      value: duration,
      options: [
        { value: "short", label: t("durationShort") },
        { value: "medium", label: t("durationMedium") },
        { value: "long", label: t("durationLong") },
      ],
    },
  ];

  const typeLabel: Record<(typeof TYPE_FILTER_KEYS)[number], string> = {
    films: t("typeFilms"),
    series: t("typeSeries"),
    kids: t("typeKids"),
    music: t("typeMusic"),
    documentaries: t("typeDocumentaries"),
    teaching: t("typeTeaching"),
  };

  const params2 = new URLSearchParams();
  if (type) params2.set("type", type);
  if (region) params2.set("region", region);
  if (genre) params2.set("genre", genre);
  if (age) params2.set("age", age);
  if (access) params2.set("access", access);
  for (const f of more) if (f.value) params2.set(f.name, f.value);
  if (downloadable) params2.set("downloadable", "1");
  const moreActive = more.filter((f) => f.value).length + (downloadable ? 1 : 0);
  if (sort !== "newest") params2.set("sort", sort);
  const hasFilters = params2.size > 0;

  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
        <p className="text-text-2">{t("subtitle")}</p>
      </header>

      <form
        method="get"
        role="search"
        aria-label={t("title")}
        className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <div>
          <label htmlFor="f-type" className="mb-1 block text-sm text-text-2">
            {t("type")}
          </label>
          <select id="f-type" name="type" defaultValue={type ?? ""} className={selectClass}>
            <option value="">{t("typeAll")}</option>
            {TYPE_FILTER_KEYS.map((k) => (
              <option key={k} value={k}>
                {typeLabel[k]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-region" className="mb-1 block text-sm text-text-2">
            {t("region")}
          </label>
          <select id="f-region" name="region" defaultValue={region ?? ""} className={selectClass}>
            <option value="">{t("regionAll")}</option>
            <option value="africa">{t("regionAfrica")}</option>
            <option value="world">{t("regionWorld")}</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-genre" className="mb-1 block text-sm text-text-2">
            {t("genre")}
          </label>
          <select id="f-genre" name="genre" defaultValue={genre ?? ""} className={selectClass}>
            <option value="">{t("genreAll")}</option>
            {genres.map((g) => (
              <option key={g.slug} value={g.slug}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-age" className="mb-1 block text-sm text-text-2">
            {t("age")}
          </label>
          <select id="f-age" name="age" defaultValue={age ?? ""} className={selectClass}>
            <option value="">{t("ageAll")}</option>
            {AGE_ORDER.map((a) => (
              <option key={a} value={a}>
                {t("ageUpTo", { rating: a === "all" ? "0+" : `${a}+` })}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-access" className="mb-1 block text-sm text-text-2">
            {t("access")}
          </label>
          <select id="f-access" name="access" defaultValue={access ?? ""} className={selectClass}>
            <option value="">{t("accessAll")}</option>
            <option value="free">{t("accessFree")}</option>
            <option value="paid">{t("accessPaid")}</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-sort" className="mb-1 block text-sm text-text-2">
            {t("sort")}
          </label>
          <select id="f-sort" name="sort" defaultValue={sort} className={selectClass}>
            <option value="newest">{t("sortNewest")}</option>
            <option value="az">{t("sortAz")}</option>
            <option value="featured">{t("sortFeatured")}</option>
          </select>
        </div>
        <details open={moreActive > 0} className="col-span-2 lg:col-span-3">
          <summary className="fold inline-flex min-h-11 cursor-pointer items-center text-sm font-medium">
            {t("moreFilters")}
            {moreActive > 0 ? ` (${moreActive})` : ""}
          </summary>
          <div className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-3">
            {more.map((f) => (
              <div key={f.name}>
                <label htmlFor={`f-${f.name}`} className="mb-1 block text-sm text-text-2">
                  {f.label}
                </label>
                <select
                  id={`f-${f.name}`}
                  name={f.name}
                  defaultValue={f.value ?? ""}
                  className={selectClass}
                >
                  <option value="">{t("any")}</option>
                  {f.value && !f.options.some((o) => o.value === f.value) ? (
                    <option value={f.value}>{f.value}</option>
                  ) : null}
                  {f.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            <label className="col-span-2 flex min-h-11 items-center gap-2 text-sm lg:col-span-3">
              <input
                type="checkbox"
                name="downloadable"
                value="1"
                defaultChecked={downloadable}
                className="size-5"
              />
              {t("downloadable")}
            </label>
          </div>
        </details>
        <div className="col-span-2 flex flex-wrap items-center gap-3 lg:col-span-3">
          <button
            type="submit"
            className="min-h-11 rounded-md btn-vivid px-5 text-sm font-semibold "
          >
            {t("apply")}
          </button>
          {hasFilters ? (
            <ButtonLink href="/explore" variant="secondary">
              {t("clearFilters")}
            </ButtonLink>
          ) : null}
        </div>
      </form>

      {!result.ok ? (
        <div role="alert" className="rounded-lg border border-danger bg-surface p-6">
          <p>
            {result.reason === "unconfigured"
              ? t("emptyFiltered")
              : (await getTranslations({ locale, namespace: "Common" }))("errorBody")}
          </p>
        </div>
      ) : result.data.items.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface p-6">
          <p>{t("emptyFiltered")}</p>
        </div>
      ) : (
        <>
          <p role="status" className="text-sm text-text-2">
            {t("results", { count: result.data.total })}
          </p>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {result.data.items.map((c) => (
              <li key={c.slug}>
                <CatalogCard card={c} locale={locale} />
              </li>
            ))}
          </ul>
          {result.data.nextOffset !== null ? (
            <div>
              <ButtonLink
                variant="secondary"
                href={`/explore?${new URLSearchParams([...params2, ["offset", String(result.data.nextOffset)]]).toString()}`}
              >
                {t("loadMore")}
              </ButtonLink>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
