import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { signOutAction } from "@/lib/actions/auth";
import { liveEnabled } from "@/lib/live";
import { getActiveProfile, getSession } from "@/lib/session";
import { userClient } from "@/lib/supabase-server";
import { Avatar } from "./Avatar";
import { ThemeToggle } from "./ThemeToggle";
import { LogoMark, Wordmark } from "./Logo";

export async function SiteHeader({ locale }: { locale: string }) {
  const t = await getTranslations({ locale });
  const [session, profile] = await Promise.all([getSession(), getActiveProfile()]);
  let unread = 0;
  if (session && !profile?.isKids) {
    const db = await userClient();
    const { count } = (await db
      ?.from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null)) ?? { count: 0 };
    unread = count ?? 0;
  }

  if (profile?.isKids) {
    return (
      <header className="border-b border-border bg-kids-bg">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-3">
          <Link
            href="/explore?type=kids"
            className="flex min-h-11 min-w-11 items-center gap-2"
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
                  className="hidden lg:inline-flex min-h-11 items-center rounded-md px-4 text-fluid-base hover:bg-surface-2"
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
    { href: "/new", label: t("Nav.newPopular") },
    { href: "/community", label: t("Nav.community") },
    { href: "/explore", label: t("Nav.explore") },
    ...(live ? [{ href: "/live", label: t("Nav.live") }] : []),
    { href: "/pricing", label: t("Nav.plans") },
  ] as { href: string; label: string }[];
  return (
    <header className="site-header brand-line-bottom sticky top-0 z-40 border-b border-border glass shadow-sm">
      <div className="mx-auto flex max-w-7xl items-center gap-x-2 px-4 py-2 sm:gap-x-4 lg:flex-wrap lg:gap-x-6 2xl:max-w-[96rem] 2xl:flex-nowrap 2xl:py-3">
        <Link
          href="/"
          className="flex min-h-11 min-w-11 items-center gap-2"
          aria-label={t("Brand.logoLabel")}
        >
          <LogoMark size={32} />
          <Wordmark className="hidden text-sm min-[440px]:inline" />
        </Link>
        {/* Laptops: the links get a row of their own, so long labels fit in every language. One row again from 2xl. */}
        <nav
          aria-label={t("Site.primaryNav")}
          className="order-last hidden basis-full lg:block 2xl:order-none 2xl:basis-auto"
        >
          <ul className="-mx-2 flex flex-wrap gap-x-1 whitespace-nowrap 2xl:mx-0 2xl:flex-nowrap 2xl:gap-x-0">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="inline-flex min-h-11 items-center rounded-md px-2 text-sm text-text-2 hover:text-text"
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
          className="ms-auto hidden min-w-0 flex-1 items-center gap-2 lg:flex lg:max-w-md 2xl:hidden min-[112.5rem]:flex"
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
        <div className="ms-auto flex items-center gap-1 lg:ms-0 lg:gap-2 2xl:ms-auto min-[112.5rem]:ms-0">
          <Link
            href="/search"
            aria-label={t("Search.label")}
            className="inline-flex size-11 items-center justify-center rounded-md border border-border bg-surface text-text hover:border-primary lg:hidden 2xl:inline-flex min-[112.5rem]:hidden"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              aria-hidden
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.500-3.500" />
            </svg>
          </Link>
          <ThemeToggle
            toDark={t("Theme.toDark")}
            toLight={t("Theme.toLight")}
            className={session ? undefined : "max-[399px]:hidden"}
          />
          {session ? (
            <>
              <Link
                href="/my-list"
                className="hidden min-h-11 items-center rounded-md px-3 text-sm text-text-2 hover:text-text lg:inline-flex"
              >
                {t("Nav.myList")}
              </Link>
              <Link
                href="/notifications"
                className="relative inline-flex size-11 items-center justify-center rounded-md text-text-2 hover:text-text"
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  aria-hidden
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M6 9a6 6 0 1 1 12 0c0 6 2.500 7.500 2.500 7.500h-17S6 15 6 9z" />
                  <path d="M10 20a2 2 0 0 0 4 0" />
                </svg>
                <span className="sr-only">{t("Nav.notifications")}</span>
                {unread > 0 ? (
                  <span className="absolute end-1 top-1 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[0.625rem] font-bold leading-4 text-bg">
                    {unread > 99 ? "99+" : unread}
                  </span>
                ) : null}
              </Link>
              <Link
                href="/profiles"
                className="inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm hover:bg-surface-2"
              >
                {profile ? <Avatar avatar={profile.avatar} name={profile.name} size={28} /> : null}
                <span className="hidden max-w-32 truncate lg:inline">
                  {profile?.name ?? t("Profiles.switchProfile")}
                </span>
              </Link>
              <Link
                href="/account"
                className="hidden lg:inline-flex min-h-11 items-center rounded-md px-3 text-sm text-text-2 hover:text-text"
              >
                {t("Nav.myShomer")}
              </Link>
              <form action={signOutAction} className="hidden lg:block">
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
                className="inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-2 text-sm text-text-2 hover:text-text lg:px-3"
              >
                {t("Site.signIn")}
              </Link>
              <Link
                href="/sign-up"
                className="btn-vivid inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-2 text-sm font-semibold min-[360px]:px-3 lg:px-4"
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
