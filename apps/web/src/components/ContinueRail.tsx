import { getTranslations } from "next-intl/server";
import { Badge, ContentRail, TitleCard } from "@shomer/ui";
import { cardVariant } from "@/lib/browse";
import type { ContinueItem } from "@/lib/catalog";
import { removeProgressAction } from "@/lib/actions/progress";

export async function ContinueRail({ items, locale }: { items: ContinueItem[]; locale: string }) {
  if (items.length === 0) return null;
  const t = await getTranslations({ locale });
  return (
    <ContentRail
      title={t("Rails.continue")}
      prevLabel={t("Common.previous")}
      nextLabel={t("Common.next")}
      scrollLabel={t("Rails.continue")}
      items={items.map((i) => (
        <div key={i.progressId} className="grid gap-2">
          <TitleCard
            variant={cardVariant(i.card.type)}
            title={i.card.title}
            subtitle={t(`Types.${i.card.type}`)}
            href={`/${locale}/watch/${i.card.slug}${i.episodeId ? `?e=${i.episodeId}` : ""}`}
            imageSrc={i.card.imageSrc}
            progress={i.progress}
            progressLabel={t("Rails.progressLabel", { percent: i.progress })}
            badges={i.card.isKids ? <Badge tone="kids">{t("Badges.kids")}</Badge> : undefined}
          />
          <form action={removeProgressAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={i.progressId} />
            <button
              type="submit"
              className="min-h-11 text-sm text-primary underline underline-offset-4"
            >
              {t("Rails.removeProgress")}
              <span className="sr-only">: {i.card.title}</span>
            </button>
          </form>
        </div>
      ))}
    />
  );
}
