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
  ranked,
}: {
  title: string;
  cards: CardModel[];
  locale: string;
  seeAllHref?: string;
  /** Top-10 style: shows the rank as a large number on each card. */
  ranked?: boolean;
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
          <Link
            href={seeAllHref}
            className="inline-flex min-h-11 items-center whitespace-nowrap text-sm text-primary underline underline-offset-4"
          >
            {t("seeAll")}
          </Link>
        ) : undefined
      }
      items={cards.map((c, i) =>
        ranked ? (
          <div key={c.slug} className="relative">
            <span
              aria-hidden
              className="pointer-events-none absolute z-10 rounded-md bg-primary px-2 py-0.5 text-lg font-extrabold text-white shadow"
              style={{ insetBlockStart: "0.25rem", insetInlineStart: "0.25rem" }}
            >
              {i + 1}
            </span>
            <CatalogCard card={c} locale={locale} />
          </div>
        ) : (
          <CatalogCard key={c.slug} card={c} locale={locale} />
        ),
      )}
    />
  );
}
