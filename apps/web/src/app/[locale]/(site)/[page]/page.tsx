import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { legalDoc } from "@/content/legal";
import { LEGAL_SLUGS, isLegalSlug } from "@/lib/browse";
import { pageMetadata } from "@/lib/seo";
import { LOCALE_CODES } from "@shomer/i18n";

type Props = { params: Promise<{ locale: string; page: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return LOCALE_CODES.flatMap((locale) => LEGAL_SLUGS.map((page) => ({ locale, page })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, page } = await params;
  if (!isLegalSlug(page)) return {};
  const { doc } = legalDoc(locale, page);
  return pageMetadata({ locale, path: `/${page}`, title: doc.title, description: doc.intro });
}

export default async function LegalPage({ params }: Props) {
  const { locale, page } = await params;
  if (!isLegalSlug(page)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Legal" });
  const { doc, lang } = legalDoc(locale, page);
  return (
    <article className="mx-auto grid max-w-prose gap-6">
      <p role="note" className="rounded-md border border-warning bg-surface p-3 text-sm">
        {t("draftNotice")}
      </p>
      <div lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className="grid gap-6">
        <header className="grid gap-3">
          <h1 className="text-fluid-xl font-semibold">{doc.title}</h1>
          <p className="text-text-2">{doc.intro}</p>
        </header>
        {doc.sections.map((s) => (
          <section key={s.h} className="grid gap-2">
            <h2 className="text-lg font-semibold">{s.h}</h2>
            {s.li ? (
              <ul className="grid list-disc gap-1.5 ps-5 text-text-2">
                {s.li.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            ) : null}
            {s.p?.map((x) => (
              <p key={x} className="text-text-2">
                {x}
              </p>
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}
