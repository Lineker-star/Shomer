import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { signOutAction } from "@/lib/actions/auth";
import { liveEnabled } from "@/lib/live";
import { getActiveProfile, getSession } from "@/lib/session";
import { Avatar } from "./Avatar";
import { ThemeToggle } from "./ThemeToggle";
import { LogoMark, Wordmark } from "./Logo";

export async function SiteHeader({ locale }: { locale: string }) {
  const t = await getTranslations({ locale });
  const [session, profile] = await Promise.all([getSession(), getActiveProfile()]);

  if (profile?.isKids) {
    return (
      <header className="border-b border-border bg-kids-bg">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-3">
          <Link
            href="/explore?type=kids"
            className="flex min-h-11 items-center gap-2"
            aria-label={t("Kids.label")}
          >
            <LogoMark size={36} />
            <span className="text-fluid-base font-semibold">{t("Kids.label")}</span>
          </Link>
          <ThemeToggle
            toDark={t("Theme.toDark")}
            toLight={t("Theme.toLight")}
            className="ms-auto"
          />
          <nav aria-label={t("Site.primaryNav")}>
            <ul className="flex flex-wrap items-center gap-2">
              <li>
                <Link
                  href="/explore?type=kids"
                  className="inline-flex min-h-11 items-center rounded-md px-4 text-fluid-base hover:bg-surface-2"
                >
                  {t("Nav.home")}
                </Link>
              </li>
              <li>
                <Link
                  href="/my-list"
                  className="inline-flex min-h-11 items-center rounded-md px-4 text-fluid-base hover:bg-surface-2"
                >
                  {t("Nav.myList")}
                </Link>
              </li>
              <li>
                <Link
                  href="/profiles"
                  className="inline-flex min-h-11 items-center rounded-md border border-border px-4 text-sm hover:border-primary"
                >
                  {t("Kids.exit")}
                </Link>
              </li>
            </ul>
          </nav>
        </div>
      </header>
    );
  }
  const live = await liveEnabled();
  const links = [
    { href: "/", label: t("Nav.home") },
    { href: "/explore?type=films", label: t("Nav.films") },
    { href: "/explore?type=series", label: t("Nav.series") },
    { href: "/explore?type=kids", label: t("Nav.kids") },
    { href: "/explore?type=music", label: t("Nav.music") },
    { href: "/explore", label: t("Nav.explore") },
    ...(live ? [{ href: "/live", label: t("Nav.live") }] : []),
    { href: "/pricing", label: t("Nav.plans") },
  ] as { href: string; label: string }[];
  return (
    <header className="brand-line-bottom sticky top-0 z-40 border-b border-border glass shadow-sm">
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
          className="ms-auto flex min-w-56 flex-1 items-center gap-2 md:max-w-xs"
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
            className="min-h-11 shrink-0 rounded-md border border-border bg-surface-2 px-4 text-sm text-text hover:border-primary"
          >
            {t("Search.submit")}
          </button>
        </form>
        <div className="flex w-full flex-wrap items-center gap-2 md:w-auto">
          <ThemeToggle toDark={t("Theme.toDark")} toLight={t("Theme.toLight")} />
          {session ? (
            <>
              <Link
                href="/my-list"
                className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-text-2 hover:text-text"
              >
                {t("Nav.myList")}
              </Link>
              <Link
                href="/notifications"
                className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-text-2 hover:text-text"
              >
                {t("Nav.notifications")}
              </Link>
              <Link
                href="/profiles"
                className="inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm hover:bg-surface-2"
              >
                {profile ? <Avatar avatar={profile.avatar} name={profile.name} size={28} /> : null}
                <span>{profile?.name ?? t("Profiles.switchProfile")}</span>
              </Link>
              <Link
                href="/account"
                className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-text-2 hover:text-text"
              >
                {t("Nav.myShomer")}
              </Link>
              <form action={signOutAction}>
                <input type="hidden" name="locale" value={locale} />
                <button
                  type="submit"
                  className="min-h-11 rounded-md px-3 text-sm text-text-2 hover:text-text"
                >
                  {t("Auth.signOut")}
                </button>
              </form>
            </>
          ) : (
            <>
              <Link
                href="/sign-in"
                className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-text-2 hover:text-text"
              >
                {t("Site.signIn")}
              </Link>
              <Link
                href="/sign-up"
                className="inline-flex min-h-11 items-center rounded-md btn-vivid px-4 text-sm font-semibold "
              >
                {t("Auth.signUpSubmit")}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
