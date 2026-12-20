import { getTranslations } from "next-intl/server";
import { ContentRail } from "@shomer/ui";
import type { CardModel } from "@/lib/catalog";
import { Link } from "@/i18n/navigation";
import { CatalogCard } from "./CatalogCard";

export async function CatalogRail({
  title,
  cards,
  locale,
  seeAllHref,
}: {
  title: string;
  cards: CardModel[];
  locale: string;
  seeAllHref?: string;
}) {
  if (cards.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "Common" });
  return (
    <ContentRail
      title={title}
      prevLabel={t("previous")}
      nextLabel={t("next")}
      scrollLabel={title}
      seeAll={
        seeAllHref ? (
          <Link href={seeAllHref} className="text-sm text-primary underline underline-offset-4">
            {t("seeAll")}
          </Link>
        ) : undefined
      }
      items={cards.map((c) => (
        <CatalogCard key={c.slug} card={c} locale={locale} />
      ))}
    />
  );
}
