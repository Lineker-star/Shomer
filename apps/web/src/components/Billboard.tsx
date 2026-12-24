import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { CardModel } from "@/lib/catalog";

/** Cinematic featured title for signed-in viewers: full-bleed artwork, fading into the page. */
export async function Billboard({ card, locale }: { card: CardModel; locale: string }) {
  const t = await getTranslations({ locale });
  const art = card.backdropSrc ?? card.imageSrc;
  const playable = ["film", "documentary", "short", "kids_film", "teaching"].includes(card.type);
  return (
    <section
      aria-label={t("Billboard.label")}
      className="relative isolate overflow-hidden rounded-3xl bg-surface-2 shadow-lg"
    >
      {art ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={art}
          alt=""
          className="absolute inset-0 -z-20 size-full object-cover object-top"
          fetchPriority="high"
        />
      ) : (
        <div aria-hidden className="bg-vivid absolute inset-0 -z-20" />
      )}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-linear-to-t from-black/90 via-black/45 to-black/10 ltr:sm:bg-linear-to-r rtl:sm:bg-linear-to-l sm:from-black/85 sm:via-black/40 sm:to-transparent"
      />
      <div className="grid min-h-[26rem] content-end gap-4 p-6 text-white sm:min-h-[30rem] sm:max-w-2xl sm:p-12">
        <p className="text-sm font-semibold uppercase tracking-widest text-white/80">
          {t("Billboard.featured")} · {t(`Types.${card.type}`)}
          {card.year ? ` · ${card.year}` : ""}
        </p>
        <h2 className="text-fluid-hero font-extrabold leading-[1.05] drop-shadow">{card.title}</h2>
        {card.tagline ? (
          <p className="max-w-prose text-fluid-base text-white/90">{card.tagline}</p>
        ) : null}
        <div className="flex flex-wrap gap-3">
          {playable ? (
            <Link
              href={`/watch/${card.slug}`}
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-7 font-semibold text-violet-900 shadow-md transition hover:-translate-y-0.5"
            >
              <span aria-hidden className="rtl:-scale-x-100">
                ▶
              </span>
              {t("Billboard.play")}
            </Link>
          ) : null}
          <Link
            href={`/title/${card.slug}`}
            className="inline-flex min-h-12 items-center rounded-full border-2 border-white/80 px-7 font-semibold text-white backdrop-blur transition hover:bg-white/15"
          >
            {t("Billboard.moreInfo")}
          </Link>
        </div>
      </div>
    </section>
  );
}
