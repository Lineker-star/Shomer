import { useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { use } from "react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { LogoMark, Wordmark } from "@/components/Logo";

export default function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = use(params);
  setRequestLocale(locale);
  const t = useTranslations();

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col items-center justify-center gap-8 px-6 py-16 text-center">
      <div className="flex flex-col items-center gap-4">
        <LogoMark size={72} title={t("Brand.logoLabel")} />
        <Wordmark className="text-fluid-lg" />
        <p className="text-fluid-base text-accent">{t("Brand.tagline")}</p>
      </div>

      <div className="flex flex-col items-center gap-4 rounded-lg border border-border bg-surface p-8 shadow-md">
        <span className="rounded-full bg-surface-2 px-4 py-1 text-sm text-primary">
          {t("Home.eyebrow")}
        </span>
        <h1 className="text-fluid-xl font-semibold">{t("Home.headline")}</h1>
        <p className="max-w-prose text-fluid-base text-text-2">{t("Home.body")}</p>
        <p className="text-sm text-muted">{t("Home.status")}</p>
      </div>

      <LanguageSwitcher />
    </main>
  );
}
