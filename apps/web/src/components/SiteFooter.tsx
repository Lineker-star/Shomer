import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { showDemoContent } from "@/lib/catalog";
import { LanguageSwitcher } from "./LanguageSwitcher";

const LEGAL = [
  ["about", "about"],
  ["contact", "contact"],
  ["help", "help"],
  ["terms", "terms"],
  ["privacy", "privacy"],
  ["kids-privacy", "kidsPrivacy"],
  ["content-policy", "contentPolicy"],
  ["community-guidelines", "communityGuidelines"],
  ["takedown", "takedown"],
  ["refund", "refund"],
  ["download", "download"],
] as const;

export async function SiteFooter({ locale }: { locale: string }) {
  const t = await getTranslations({ locale });
  return (
    <footer className="brand-line-top mt-8 border-t lg:mt-16 border-border bg-bg">
      {/* Phones and tablets: one collapsed row instead of a tall block of links. */}
      <details className="group mx-auto max-w-7xl px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-3 lg:hidden">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm text-text-2">
          <span>{t("Tabs.aboutLegal")}</span>
          <span aria-hidden className="transition-transform group-open:rotate-180">
            ▾
          </span>
        </summary>
        <div className="grid gap-4 pb-4 pt-2">
          <ul className="flex flex-wrap gap-x-2 gap-y-1">
            {LEGAL.map(([slug, key]) => (
              <li key={slug}>
                <Link
                  href={`/${slug}`}
                  className="inline-flex min-h-11 items-center px-2 text-sm text-text-2 underline-offset-4 hover:text-text hover:underline"
                >
                  {t(`Site.${key}`)}
                </Link>
              </li>
            ))}
          </ul>
          <LanguageSwitcher />
          <p className="text-sm text-text-2">
            {t("Site.copyright", { year: new Date().getFullYear() })}
          </p>
        </div>
      </details>
      <div className="mx-auto hidden max-w-7xl gap-6 px-4 py-8 lg:grid">
        <nav aria-label={t("Site.legalNav")}>
          <ul className="flex flex-wrap gap-x-2 gap-y-1">
            {LEGAL.map(([slug, key]) => (
              <li key={slug}>
                <Link
                  href={`/${slug}`}
                  className="inline-flex min-h-11 items-center px-2 text-sm text-text-2 underline-offset-4 hover:text-text hover:underline"
                >
                  {t(`Site.${key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <LanguageSwitcher />
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-text-2">
          <p>{t("Site.copyright", { year: new Date().getFullYear() })}</p>
          {showDemoContent() ? <p>{t("Site.demoNotice")}</p> : null}
        </div>
      </div>
    </footer>
  );
}
