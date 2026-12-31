import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LOCALES } from "@shomer/i18n";
import { ConfirmDelete } from "@/components/admin/ConfirmDelete";
import { LocalDateTime } from "@/components/admin/LocalDateTime";
import { first, Flash, input, Label, Panel } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { Link } from "@/i18n/navigation";
import {
  addCollectionItemAction,
  removeCollectionItemAction,
  togglePublishCollectionAction,
} from "@/lib/admin/actions";
import {
  deleteCollectionAction,
  moveCollectionItemAction,
  saveCollectionTranslationAction,
  updateCollectionAction,
} from "@/lib/admin/catalogue-actions";
import { collectionState } from "@/lib/admin/collection-state";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function CollectionAdmin({ params, searchParams }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "content_admin"]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const { data: c } = await db
    .from("collections")
    .select(
      "id,slug,kind,is_published,sort,starts_at,ends_at,home_sort,locales,countries,collection_translations(locale,name,description),collection_items(sort,titles(id,slug,original_title))",
    )
    .eq("id", id)
    .maybeSingle();
  if (!c) notFound();
  const items = [...c.collection_items].sort((a, b) => a.sort - b.sort);
  return (
    <div className="grid max-w-3xl gap-6">
      <div>
        <Link href="/admin/editorial" className="text-sm text-primary underline underline-offset-4">
          {t("common.back")}
        </Link>
        <h1 className="mt-1 text-fluid-xl font-semibold">
          {c.collection_translations.find((x) => x.locale === locale)?.name ?? c.slug}
        </h1>
        <p className="text-sm text-text-2">
          {t(`editorial.kinds.${c.kind as "editorial" | "playlist" | "hero"}`)} ·{" "}
          {t(`editorial.states.${collectionState(c)}`)}
        </p>
      </div>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      <form action={togglePublishCollectionAction}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="publish" value={c.is_published ? "0" : "1"} />
        <SubmitButton variant="secondary">{t("editorial.togglePublish")}</SubmitButton>
      </form>
      <section aria-labelledby="items" className="grid gap-3">
        <h2 id="items" className="text-fluid-base font-semibold">
          {t("editorial.items")}
        </h2>
        {items.length === 0 ? (
          <p className="text-text-2">{t("common.none")}</p>
        ) : (
          <ul className="grid gap-2">
            {items.map((i, n) =>
              i.titles ? (
                <li
                  key={i.titles.id}
                  className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface p-3"
                >
                  <span className="min-w-0 flex-1">{i.titles.original_title}</span>
                  <form
                    action={moveCollectionItemAction}
                    aria-label={i.titles.original_title}
                    className="flex gap-2"
                  >
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="collectionId" value={id} />
                    <input type="hidden" name="titleId" value={i.titles.id} />
                    {n > 0 ? (
                      <SubmitButton variant="secondary" name="intent" value="up">
                        {t("common.moveUp")}
                      </SubmitButton>
                    ) : null}
                    {n < items.length - 1 ? (
                      <SubmitButton variant="secondary" name="intent" value="down">
                        {t("common.moveDown")}
                      </SubmitButton>
                    ) : null}
                  </form>
                  <form action={removeCollectionItemAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={id} />
                    <input type="hidden" name="titleId" value={i.titles.id} />
                    <SubmitButton variant="secondary">{t("common.remove")}</SubmitButton>
                  </form>
                </li>
              ) : null,
            )}
          </ul>
        )}
        <form action={addCollectionItemAction} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={id} />
          <div>
            <Label htmlFor="slug">{t("editorial.titleSlug")}</Label>
            <input id="slug" name="slug" required className={input} />
          </div>
          <SubmitButton>{t("common.add")}</SubmitButton>
        </form>
      </section>

      <Panel id="campaign" title={t("editorial.campaign")}>
        <p className="text-sm text-text-2">
          {c.kind === "hero" ? t("editorial.heroHelp") : t("editorial.campaignHelp")}
        </p>
        <form action={updateCollectionAction} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={id} />
          <div>
            <Label htmlFor="startsAt">{t("editorial.startsAt")}</Label>
            <LocalDateTime
              id="startsAt"
              name="startsAt"
              value={c.starts_at}
              hint={t("common.timeZone")}
            />
          </div>
          <div>
            <Label htmlFor="endsAt">{t("editorial.endsAt")}</Label>
            <LocalDateTime
              id="endsAt"
              name="endsAt"
              value={c.ends_at}
              hint={t("common.timeZone")}
            />
          </div>
          {c.kind === "hero" ? null : (
            <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                name="onHome"
                defaultChecked={c.home_sort !== null}
                className="size-5"
              />
              {t("editorial.onHome")}
            </label>
          )}
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-medium">{t("editorial.languages")}</legend>
            <p className="text-xs text-text-2">{t("editorial.languagesHelp")}</p>
            <div className="flex flex-wrap gap-x-5">
              {LOCALES.map((l) => (
                <label key={l.code} className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="locales"
                    value={l.code}
                    defaultChecked={c.locales.includes(l.code)}
                    className="size-5"
                  />
                  <span lang={l.code}>{l.nativeName}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <Label htmlFor="countries">{t("editorial.countries")}</Label>
            <input
              id="countries"
              name="countries"
              defaultValue={c.countries.join(", ")}
              placeholder="CM, NG, FR"
              aria-describedby="countries-hint"
              className={input}
            />
            <p id="countries-hint" className="mt-1 text-xs text-text-2">
              {t("editorial.countriesHelp")}
            </p>
          </div>
          <div>
            <Label htmlFor="sort">{t("editorial.sort")}</Label>
            <input id="sort" name="sort" type="number" defaultValue={c.sort} className={input} />
          </div>
          <div className="sm:col-span-2">
            <SubmitButton>{t("common.save")}</SubmitButton>
          </div>
        </form>
      </Panel>

      <Panel id="names" title={t("titles.translations")}>
        {LOCALES.map((l) => {
          const tr = c.collection_translations.find((x) => x.locale === l.code);
          return (
            <details
              key={l.code}
              open={l.code === locale || Boolean(tr)}
              className="rounded-md border border-border p-3"
            >
              <summary className="min-h-11 cursor-pointer font-medium" lang={l.code}>
                {l.nativeName} ({l.code})
              </summary>
              <form action={saveCollectionTranslationAction} className="mt-2 grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="tlocale" value={l.code} />
                <div>
                  <Label htmlFor={`n-${l.code}`}>{t("common.name")}</Label>
                  <input
                    id={`n-${l.code}`}
                    name="name"
                    required
                    maxLength={160}
                    defaultValue={tr?.name ?? ""}
                    lang={l.code}
                    dir={l.dir}
                    className={input}
                  />
                </div>
                <div>
                  <Label htmlFor={`d-${l.code}`}>{t("editorial.description")}</Label>
                  <textarea
                    id={`d-${l.code}`}
                    name="description"
                    rows={2}
                    maxLength={1000}
                    defaultValue={tr?.description ?? ""}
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

      <ConfirmDelete
        action={deleteCollectionAction}
        fields={{ locale, id }}
        label={t("editorial.deleteCollection")}
        help={t("editorial.deleteHelp")}
        confirm={t("common.confirmDelete")}
      />
    </div>
  );
}
