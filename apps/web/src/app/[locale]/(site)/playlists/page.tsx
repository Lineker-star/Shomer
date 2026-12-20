import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Field, inputClass, Notice, SubmitButton } from "@/components/forms";
import { Link } from "@/i18n/navigation";
import { createPlaylistAction } from "@/lib/actions/social";
import { first } from "@/lib/auth-errors";
import { listPlaylists } from "@/lib/catalog";
import { pageMetadata } from "@/lib/seo";
import { requireProfile } from "@/lib/session";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Social" });
  return pageMetadata({ locale, path: "/playlists", title: t("playlists"), noindex: true });
}

export default async function PlaylistsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { profile } = await requireProfile(locale);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Social" });
  const lists = await listPlaylists();
  const err = first(sp.err);
  return (
    <div className="grid max-w-2xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("playlists")}</h1>
      {err ? <Notice tone="error">{t(err === "name" ? "errName" : "errFailed")}</Notice> : null}
      {profile.isKids ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">
          {t("kidsNoPlaylists")}
        </p>
      ) : (
        <form action={createPlaylistAction} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="locale" value={locale} />
          <Field label={t("newPlaylist")} id="pl-name">
            <input id="pl-name" name="name" required maxLength={80} className={inputClass} />
          </Field>
          <SubmitButton>{t("create")}</SubmitButton>
        </form>
      )}
      {lists.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">
          {t("playlistsEmpty")}
        </p>
      ) : (
        <ul className="grid gap-2">
          {lists.map((l) => (
            <li key={l.id}>
              <Link
                href={`/playlists/${l.id}`}
                className="flex min-h-12 items-center justify-between rounded-lg border border-border bg-surface px-4 py-3 hover:bg-surface-2"
              >
                <span>{l.name}</span>
                <span className="text-sm text-text-2">{t("itemCount", { count: l.count })}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
