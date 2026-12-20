import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LogoMark, Wordmark } from "./Logo";

export async function SiteHeader({ locale }: { locale: string }) {
  const t = await getTranslations({ locale });
  const links = [
    { href: "/", label: t("Nav.home") },
    { href: "/explore?type=films", label: t("Nav.films") },
    { href: "/explore?type=series", label: t("Nav.series") },
    { href: "/explore?type=kids", label: t("Nav.kids") },
    { href: "/explore?type=music", label: t("Nav.music") },
    { href: "/explore", label: t("Nav.explore") },
  ] as const;
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
        <Link
          href="/"
          className="flex min-h-11 items-center gap-2"
          aria-label={t("Brand.logoLabel")}
        >
          <LogoMark size={32} />
          <Wordmark className="text-sm" />
        </Link>
        <nav aria-label={t("Site.primaryNav")} className="order-3 w-full md:order-none md:w-auto">
          <ul className="flex flex-wrap gap-x-1 gap-y-1">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-text-2 hover:text-text"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <form
          action={`/${locale}/search`}
          role="search"
          className="ms-auto flex min-w-0 flex-1 items-center gap-2 md:max-w-xs"
        >
          <label htmlFor="site-search" className="sr-only">
            {t("Search.label")}
          </label>
          <input
            id="site-search"
            name="q"
            type="search"
            minLength={2}
            maxLength={80}
            placeholder={t("Common.searchPlaceholder")}
            className="min-h-11 min-w-0 flex-1 rounded-md border border-border bg-bg px-3 text-sm text-text placeholder:text-muted"
          />
          <button
            type="submit"
            className="min-h-11 rounded-md border border-border bg-surface-2 px-4 text-sm text-text hover:border-primary"
          >
            {t("Search.submit")}
          </button>
        </form>
      </div>
    </header>
  );
}
