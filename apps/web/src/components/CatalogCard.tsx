import { getTranslations } from "next-intl/server";
import { Badge, TitleCard } from "@shomer/ui";
import { cardVariant } from "@/lib/browse";
import type { CardModel } from "@/lib/catalog";

export async function CatalogCard({ card, locale }: { card: CardModel; locale: string }) {
  const t = await getTranslations({ locale });
  const meta = [t(`Types.${card.type}`), card.year].filter(Boolean).join(" · ");
  return (
    <TitleCard
      variant={cardVariant(card.type)}
      title={card.title}
      subtitle={meta}
      href={`/${locale}/title/${card.slug}`}
      imageSrc={card.imageSrc}
      badges={
        <>
          {card.isKids ? <Badge tone="kids">{t("Badges.kids")}</Badge> : null}
          {card.isFree ? <Badge tone="success">{t("Badges.free")}</Badge> : null}
          {card.isDemo ? <Badge>{t("Title.demo")}</Badge> : null}
        </>
      }
    />
  );
}
