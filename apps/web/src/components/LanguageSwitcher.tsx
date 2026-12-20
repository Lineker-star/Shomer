"use client";
import { useLocale, useTranslations } from "next-intl";
import { LOCALES } from "@shomer/i18n";
import { Link, usePathname } from "@/i18n/navigation";

export function LanguageSwitcher() {
  const current = useLocale();
  const pathname = usePathname();
  const t = useTranslations("Home");

  return (
    <nav aria-label={t("languageLabel")}>
      <ul className="flex flex-wrap items-center justify-center gap-2">
        {LOCALES.map((l) => (
          <li key={l.code}>
            <Link
              href={pathname}
              locale={l.code}
              lang={l.code}
              hrefLang={l.code}
              aria-current={l.code === current ? "true" : undefined}
              className={`inline-flex min-h-11 items-center rounded-md border px-4 text-sm transition-colors ${
                l.code === current
                  ? "border-primary bg-surface-2 text-primary"
                  : "border-border text-text-2 hover:border-primary hover:text-text"
              }`}
            >
              {l.nativeName}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
