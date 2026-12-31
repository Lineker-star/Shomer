import { getTranslations, setRequestLocale } from "next-intl/server";
import { first, Flash, input, Label, td, th } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { ButtonLink } from "@/components/ButtonLink";
import { Link } from "@/i18n/navigation";
import { createCollectionAction } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";

import { collectionState } from "@/lib/admin/collection-state";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Editorial({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "content_admin"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const { data } = await db
    .from("collections")
    .select("id,slug,kind,sort,is_published,starts_at,ends_at,collection_translations(locale,name)")
    .order("sort");
  return (
    <div className="grid max-w-3xl gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-fluid-xl font-semibold">{t("editorial.collections")}</h1>
        <ButtonLink href="/admin/editorial/home" variant="secondary">
          {t("editorial.homeOrder")}
        </ButtonLink>
      </div>
      <p className="-mt-4 text-sm text-text-2">{t("editorial.intro")}</p>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      {!data || data.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">
          {t("editorial.empty")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[32rem]">
            <caption className="sr-only">{t("editorial.collections")}</caption>
            <thead className="bg-surface-2">
              <tr>
                <th scope="col" className={th}>
                  {t("common.name")}
                </th>
                <th scope="col" className={th}>
                  {t("editorial.kind")}
                </th>
                <th scope="col" className={th}>
                  {t("editorial.published")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.map((c) => (
                <tr key={c.id}>
                  <td className={td}>
                    <Link
                      href={`/admin/editorial/${c.id}`}
                      className="font-medium text-primary underline underline-offset-4"
                    >
                      {c.collection_translations.find((x) => x.locale === locale)?.name ??
                        c.collection_translations[0]?.name ??
                        c.slug}
                    </Link>
                  </td>
                  <td className={td}>
                    {t(`editorial.kinds.${c.kind as "editorial" | "playlist" | "hero"}`)}
                  </td>
                  <td className={td}>{t(`editorial.states.${collectionState(c)}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <form
        action={createCollectionAction}
        className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2"
      >
        <h2 className="text-fluid-base font-semibold sm:col-span-2">
          {t("editorial.newCollection")}
        </h2>
        <input type="hidden" name="locale" value={locale} />
        <div>
          <Label htmlFor="slug">{t("editorial.slug")}</Label>
          <input
            id="slug"
            name="slug"
            required
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            className={input}
          />
        </div>
        <div>
          <Label htmlFor="name">{t("editorial.name")}</Label>
          <input id="name" name="name" required className={input} />
        </div>
        <div>
          <Label htmlFor="kind">{t("editorial.kind")}</Label>
          <select id="kind" name="kind" className={input}>
            {(["editorial", "playlist", "hero"] as const).map((k) => (
              <option key={k} value={k}>
                {t(`editorial.kinds.${k}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="sort">{t("editorial.sort")}</Label>
          <input id="sort" name="sort" type="number" defaultValue={0} className={input} />
        </div>
        <div className="sm:col-span-2">
          <SubmitButton>{t("common.create")}</SubmitButton>
        </div>
      </form>
    </div>
  );
}
