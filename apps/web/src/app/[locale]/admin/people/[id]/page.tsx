import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LOCALES } from "@shomer/i18n";
import { ArtworkDrop } from "@/components/admin/ArtworkDrop";
import { ConfirmDelete } from "@/components/admin/ConfirmDelete";
import { first, Flash, input, Label, Panel } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { getEnv } from "@/env";
import { Link } from "@/i18n/navigation";
import { publicArtworkUrl } from "@/lib/admin/artwork";
import {
  deleteArtistAction,
  saveArtistTranslationAction,
  updateArtistAction,
  uploadArtistPhotoAction,
} from "@/lib/admin/catalogue-actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminArtist({ params, searchParams }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "content_admin"]);
  if (!UUID.test(id)) notFound();
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const kinds = await getTranslations({ locale, namespace: "Artist.kind" });
  const [{ data: a }, countries] = await Promise.all([
    db
      .from("artists")
      .select(
        "id,slug,name,kind,country_code,artist_translations(locale,name,bio),artwork(variants,created_at),title_credits(id,titles(id,original_title))",
      )
      .eq("id", id)
      .maybeSingle(),
    db.from("countries").select("code,name").order("name"),
  ]);
  if (!a) notFound();
  const variants = (a.artwork[0]?.variants ?? {}) as Record<string, string>;
  const key = variants["320"] ?? Object.values(variants)[0];
  const photo = key ? publicArtworkUrl(getEnv().NEXT_PUBLIC_SUPABASE_URL, key) : null;
  const titles = [
    ...new Map(
      a.title_credits.flatMap((c) => (c.titles ? [[c.titles.id, c.titles]] : [])),
    ).values(),
  ];
  return (
    <div className="grid max-w-3xl gap-6">
      <div>
        <Link href="/admin/people" className="text-sm text-primary underline underline-offset-4">
          {t("common.back")}
        </Link>
        <h1 className="mt-1 text-fluid-xl font-semibold">{a.name}</h1>
        <Link
          href={`/artist/${a.slug}`}
          className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4"
        >
          {t("people.publicPage")}
        </Link>
      </div>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />

      <Panel id="details" title={t("titles.details")}>
        <form action={updateArtistAction} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={id} />
          <div>
            <Label htmlFor="name">{t("common.name")}</Label>
            <input
              id="name"
              name="name"
              required
              maxLength={160}
              defaultValue={a.name}
              className={input}
            />
          </div>
          <div>
            <Label htmlFor="slug">{t("editorial.slug")}</Label>
            <input
              id="slug"
              name="slug"
              required
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              maxLength={120}
              defaultValue={a.slug}
              className={input}
            />
          </div>
          <div>
            <Label htmlFor="kind">{t("common.type")}</Label>
            <select id="kind" name="kind" defaultValue={a.kind} className={input}>
              {(["artist", "choir", "band", "ministry"] as const).map((k) => (
                <option key={k} value={k}>
                  {kinds(k)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="country">{t("people.country")}</Label>
            <select
              id="country"
              name="country"
              defaultValue={a.country_code ?? ""}
              className={input}
            >
              <option value="">—</option>
              {countries.data?.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <SubmitButton>{t("common.save")}</SubmitButton>
          </div>
        </form>
      </Panel>

      <Panel id="photo" title={t("people.photo")}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo}
            alt=""
            className="size-32 rounded-full border border-border object-cover"
          />
        ) : (
          <p className="text-sm text-text-2">{t("titles.noArtwork")}</p>
        )}
        <form action={uploadArtistPhotoAction} className="grid gap-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={id} />
          <ArtworkDrop
            labels={{
              label: t("titles.upload"),
              drop: t("titles.artDrop"),
              hint: t("titles.artworkHint"),
              badType: t("titles.artBadType"),
              tooLarge: t("titles.artTooLarge"),
            }}
          />
          <div>
            <SubmitButton variant="secondary">{t("titles.upload")}</SubmitButton>
          </div>
        </form>
      </Panel>

      <Panel id="bio" title={t("people.bio")}>
        <p className="text-sm text-text-2">{t("people.bioHelp")}</p>
        {LOCALES.map((l) => {
          const tr = a.artist_translations.find((x) => x.locale === l.code);
          return (
            <details
              key={l.code}
              open={l.code === locale || Boolean(tr)}
              className="rounded-md border border-border p-3"
            >
              <summary className="min-h-11 cursor-pointer font-medium" lang={l.code}>
                {l.nativeName} ({l.code})
              </summary>
              <form action={saveArtistTranslationAction} className="mt-2 grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="tlocale" value={l.code} />
                <div>
                  <Label htmlFor={`n-${l.code}`}>{t("common.name")}</Label>
                  <input
                    id={`n-${l.code}`}
                    name="name"
                    maxLength={160}
                    placeholder={a.name}
                    defaultValue={tr?.name ?? ""}
                    lang={l.code}
                    dir={l.dir}
                    className={input}
                  />
                </div>
                <div>
                  <Label htmlFor={`b-${l.code}`}>{t("people.bio")}</Label>
                  <textarea
                    id={`b-${l.code}`}
                    name="bio"
                    rows={4}
                    maxLength={4000}
                    defaultValue={tr?.bio ?? ""}
                    lang={l.code}
                    dir={l.dir}
                    className={`${input} py-2`}
                  />
                </div>
                <div>
                  <SubmitButton variant="secondary">{t("common.save")}</SubmitButton>
                </div>
              </form>
            </details>
          );
        })}
      </Panel>

      <Panel id="works" title={t("people.creditedOn")}>
        {titles.length === 0 ? (
          <p className="text-sm text-text-2">{t("common.none")}</p>
        ) : (
          <ul className="text-sm">
            {titles.map((x) => (
              <li key={x.id}>
                <Link
                  href={`/admin/titles/${x.id}`}
                  className="inline-flex min-h-11 items-center text-primary underline underline-offset-4"
                >
                  {x.original_title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <ConfirmDelete
        action={deleteArtistAction}
        fields={{ locale, id }}
        label={t("people.deleteArtist")}
        help={t("people.deleteArtistHelp", { count: titles.length })}
        confirm={t("common.confirmDelete")}
      />
    </div>
  );
}
