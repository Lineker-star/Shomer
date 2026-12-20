import { getTranslations, setRequestLocale } from "next-intl/server";

export default async function Forbidden({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Admin" });
  return (
    <div className="mx-auto grid max-w-prose gap-2 rounded-lg border border-border bg-surface p-6">
      <h1 className="text-fluid-lg font-semibold">{t("noAccess")}</h1>
    </div>
  );
}
