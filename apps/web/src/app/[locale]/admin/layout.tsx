import { ThemeToggle } from "@/components/ThemeToggle";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LogoMark, Wordmark } from "@/components/Logo";
import { Link } from "@/i18n/navigation";
import { signOutAction } from "@/lib/actions/auth";
import { getMyRoles, MODULE_ROLES } from "@/lib/admin/ctx";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { robots: { index: false, follow: false } };

const NAV = [
  ["dashboard", ""],
  ["search", "/search"],
  ["titles", "/titles"],
  ["upload", "/upload"],
  ["rights", "/rights"],
  ["kids", "/kids-review"],
  ["people", "/people"],
  ["editorial", "/editorial"],
  ["calendar", "/calendar"],
  ["plans", "/plans"],
  ["reports", "/reports"],
  ["traffic", "/traffic"],
  ["transactions", "/transactions"],
  ["vouchers", "/vouchers"],
  ["promos", "/promos"],
  ["moderation", "/moderation"],
  ["support", "/support"],
  ["audit", "/audit"],
  ["partners", "/partners"],
  ["live", "/live"],
  ["users", "/users"],
  ["settings", "/settings"],
  ["security", "/security"],
] as const;
const LABEL: Record<string, string> = {
  dashboard: "dashboard",
  search: "search",
  titles: "titles",
  upload: "upload",
  rights: "rights",
  kids: "kidsReview",
  people: "people",
  editorial: "editorial",
  calendar: "calendar",
  plans: "plans",
  reports: "reports",
  traffic: "traffic",
  transactions: "transactions",
  vouchers: "vouchers",
  promos: "promos",
  moderation: "moderation",
  support: "support",
  audit: "audit",
  partners: "partners",
  live: "live",
  users: "users",
  settings: "settings",
  security: "security",
};

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Admin" });
  const [session, roles] = await Promise.all([getSession(), getMyRoles()]);
  const items = NAV.filter(([key]) => MODULE_ROLES[key]!.some((r) => roles.includes(r)));

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-bg"
      >
        {(await getTranslations({ locale, namespace: "Site" }))("skipToContent")}
      </a>
      <aside className="border-b border-border bg-surface md:border-b-0 md:border-e">
        <div className="flex items-center gap-2 p-4">
          <LogoMark size={28} />
          <Wordmark className="text-xs" />
        </div>
        <p className="px-4 pb-2 text-sm text-text-2">{t("appName")}</p>
        {items.length > 0 ? (
          <nav aria-label={t("appName")} className="px-2 pb-4">
            <ul className="flex flex-wrap gap-1 md:grid">
              {items.map(([key, href]) => (
                <li key={key}>
                  <Link
                    href={`/admin${href}`}
                    className="inline-flex min-h-11 w-full items-center rounded-md px-3 text-sm text-text-2 hover:bg-surface-2 hover:text-text"
                  >
                    {t(`nav.${LABEL[key]}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <div className="grid gap-2 border-t border-border p-4 text-sm text-text-2">
          {session ? (
            <p className="break-words">{t("signedInAs", { email: session.email })}</p>
          ) : null}
          {roles.length > 0 ? <p>{roles.map((r) => t(`roleNames.${r}`)).join(", ")}</p> : null}
          <ThemeToggle
            toDark={(await getTranslations({ locale, namespace: "Theme" }))("toDark")}
            toLight={(await getTranslations({ locale, namespace: "Theme" }))("toLight")}
          />
          <Link href="/" className="text-primary underline underline-offset-4">
            {t("backToSite")}
          </Link>
          {session ? (
            <form action={signOutAction}>
              <input type="hidden" name="locale" value={locale} />
              <button
                type="submit"
                className="min-h-11 text-start text-primary underline underline-offset-4"
              >
                {(await getTranslations({ locale, namespace: "Auth" }))("signOut")}
              </button>
            </form>
          ) : null}
        </div>
      </aside>
      <main id="admin-main" className="min-w-0 p-4 md:p-8">
        {children}
      </main>
    </div>
  );
}
