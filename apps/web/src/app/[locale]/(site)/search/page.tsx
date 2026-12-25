import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getActiveProfile } from "@/lib/session";
import { ButtonLink } from "@/components/ButtonLink";
import { CatalogCard } from "@/components/CatalogCard";
import { CatalogRail } from "@/components/CatalogRail";
import { RecentSearches } from "@/components/RecentSearches";
import { Link } from "@/i18n/navigation";
import { getPopularThisWeek, searchTitles } from "@/lib/catalog";
import { logSearchMiss } from "@/lib/search-miss";
import { pageMetadata } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Search" });
  // Search result pages are never indexed.
  return pageMetadata({ locale, path: "/search", title: t("title"), noindex: true });
}

export default async function SearchPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  // Kids profiles never search the catalogue (SPEC 9.7).
  if ((await getActiveProfile())?.isKids) redirect(`/${locale}/explore?type=kids`);
  const sp = await searchParams;
  const raw = Array.isArray(sp.q) ? sp.q[0] : sp.q;
  const q = (raw ?? "").trim().slice(0, 80);
  const t = await getTranslations({ locale, namespace: "Search" });
  const common = await getTranslations({ locale, namespace: "Common" });
  const tn = await getTranslations({ locale, namespace: "Nav" });
  const tr = await getTranslations({ locale, namespace: "Rails" });
  const popular = q.length < 2 ? await getPopularThisWeek(locale) : [];
  const result = q.length >= 2 ? await searchTitles(locale, q) : null;
  // Anonymous log of searches that found nothing (no account, IP or profile is stored).
  if (result?.ok && result.data.length === 0 && q.length >= 3) await logSearchMiss(q, locale);

  return (
    <div className="grid gap-6">
      <h1 className="text-fluid-xl font-semibold">
        {q ? t("resultsFor", { query: q }) : t("title")}
      </h1>
      {/* The header search box only exists on wide screens; phones and tablets search here. */}
      <form
        action={`/${locale}/search`}
        role="search"
        className="sticky top-[calc(0.5rem+env(safe-area-inset-top))] z-30 flex gap-2 xl:hidden"
      >
        <label htmlFor="page-search" className="sr-only">
          {t("label")}
        </label>
        <input
          id="page-search"
          name="q"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          defaultValue={q}
          autoFocus={!q}
          minLength={2}
          maxLength={80}
          placeholder={common("searchPlaceholder")}
          className="min-h-12 min-w-0 flex-1 rounded-full border border-border bg-surface px-5 text-base text-text shadow-md placeholder:text-muted"
        />
        <button
          type="submit"
          className="min-h-12 shrink-0 rounded-full bg-primary px-5 text-sm font-semibold text-bg"
        >
          {t("submit")}
        </button>
      </form>
      <RecentSearches
        remember={result?.ok && result.data.length > 0 ? q : undefined}
        title={t("recent")}
        clearLabel={t("clearRecent")}
        locale={locale}
      />
      {result === null ? (
        <div className="grid gap-6">
          <p className="text-text-2">{t("prompt")}</p>
          <ul className="flex flex-wrap gap-2">
            {(
              [
                ["films", "/explore?type=films"],
                ["series", "/explore?type=series"],
                ["kids", "/explore?type=kids"],
                ["music", "/explore?type=music"],
              ] as const
            ).map(([k, href]) => (
              <li key={k}>
                <Link
                  href={href}
                  className="inline-flex min-h-11 items-center rounded-full border border-border bg-surface px-4 text-sm hover:border-primary"
                >
                  {tn(k)}
                </Link>
              </li>
            ))}
          </ul>
          <CatalogRail title={tr("popular")} cards={popular} locale={locale} />
        </div>
      ) : !result.ok ? (
        <div role="alert" className="rounded-lg border border-danger bg-surface p-6">
          <p>{common("errorBody")}</p>
        </div>
      ) : result.data.length === 0 ? (
        <div className="grid gap-3 rounded-lg border border-border bg-surface p-6">
          <p>{common("noResults", { query: q })}</p>
          <p className="text-text-2">{t("noResultsHelp")}</p>
          <div>
            <ButtonLink href="/explore" variant="secondary">
              {t("browse")}
            </ButtonLink>
          </div>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {result.data.map((c) => (
            <li key={c.slug}>
              <CatalogCard card={c} locale={locale} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
