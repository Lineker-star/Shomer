import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { first, Flash, input, Label } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { Link } from "@/i18n/navigation";
import {
  addCollectionItemAction,
  removeCollectionItemAction,
  togglePublishCollectionAction,
} from "@/lib/admin/actions";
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
      "id,slug,kind,is_published,collection_translations(locale,name),collection_items(sort,titles(id,slug,original_title))",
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
          {c.is_published ? t("editorial.published") : t("titles.statusLabels.draft")}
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
            {items.map((i) =>
              i.titles ? (
                <li
                  key={i.titles.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface p-3"
                >
                  <span>{i.titles.original_title}</span>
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
    </div>
  );
}
