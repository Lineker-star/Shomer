import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { QueueButtons } from "@/components/music/QueueButtons";
import { CatalogCard } from "@/components/CatalogCard";
import { SubmitButton } from "@/components/forms";
import { deletePlaylistAction, removeFromPlaylistAction } from "@/lib/actions/social";
import { getPlaylist } from "@/lib/catalog";
import { requireProfile } from "@/lib/session";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string; id: string }> };

export default async function PlaylistPage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { profile } = await requireProfile(locale);
  const t = await getTranslations({ locale, namespace: "Social" });
  const tm = await getTranslations({ locale, namespace: "Music" });
  const pl = await getPlaylist(locale, id, profile);
  if (!pl) notFound();
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-fluid-xl font-semibold">{pl.name}</h1>
        <form action={deletePlaylistAction}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={id} />
          <SubmitButton>{t("deletePlaylist")}</SubmitButton>
        </form>
      </div>
      {pl.cards.some((c) => c.type === "music_video") ? (
        <QueueButtons
          tracks={pl.cards
            .filter((c) => c.type === "music_video")
            .map((c) => ({ slug: c.slug, title: c.title }))}
          labels={{
            playAll: tm("playAll"),
            shuffle: tm("shuffle"),
            addToQueue: tm("addToQueue"),
            added: tm("added"),
          }}
        />
      ) : null}
      {pl.cards.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">
          {t("playlistEmpty")}
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {pl.cards.map((c) => (
            <li key={c.slug} className="grid gap-2">
              <CatalogCard card={c} locale={locale} />
              <form action={removeFromPlaylistAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="playlistId" value={id} />
                <input type="hidden" name="slug" value={c.slug} />
                <button type="submit" className="min-h-11 text-sm text-text-2 underline">
                  {t("removeFromPlaylist")}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
