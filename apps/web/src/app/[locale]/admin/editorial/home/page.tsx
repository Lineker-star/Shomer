import { getTranslations, setRequestLocale } from "next-intl/server";
import { HOME_RAILS, type HomeRailKey } from "@shomer/core";
import { first, Flash } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { Link } from "@/i18n/navigation";
import { editHomeAction } from "@/lib/admin/catalogue-actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function HomeOrder({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "content_admin"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const [rails, cols] = await Promise.all([
    db.from("home_rails").select("key,sort,is_visible"),
    db
      .from("collections")
      .select("id,slug,home_sort,is_published,kind,collection_translations(locale,name)")
      .not("home_sort", "is", null),
  ]);
  const known = (k: string): k is HomeRailKey => (HOME_RAILS as readonly string[]).includes(k);
  const rows = [
    ...(rails.data ?? []).flatMap((r) =>
      known(r.key)
        ? [
            {
              id: `rail:${r.key}`,
              sort: r.sort,
              name: t(`editorial.rails.${r.key}`),
              visible: r.is_visible,
              href: null as string | null,
            },
          ]
        : [],
    ),
    ...(cols.data ?? []).map((c) => ({
      id: `collection:${c.id}`,
      sort: c.home_sort!,
      name:
        c.collection_translations.find((x) => x.locale === locale)?.name ??
        c.collection_translations[0]?.name ??
        c.slug,
      visible: c.is_published,
      href: `/admin/editorial/${c.id}` as string | null,
    })),
  ].sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id));
  return (
    <div className="grid max-w-3xl gap-6">
      <div>
        <Link href="/admin/editorial" className="text-sm text-primary underline underline-offset-4">
          {t("common.back")}
        </Link>
        <h1 className="mt-1 text-fluid-xl font-semibold">{t("editorial.homeOrder")}</h1>
        <p className="text-sm text-text-2">{t("editorial.homeHelp")}</p>
      </div>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      {rails.error || cols.error ? (
        <p role="alert">{t("errors.generic")}</p>
      ) : (
        <ol className="divide-y divide-border rounded-lg border border-border bg-surface">
          {rows.map((r, i) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 p-3">
              <span className="min-w-40 flex-1 text-sm">
                {r.href ? (
                  <Link href={r.href} className="text-primary underline underline-offset-4">
                    {r.name}
                  </Link>
                ) : (
                  r.name
                )}
                {r.visible ? null : (
                  <span className="text-text-2"> · {t("editorial.hiddenRow")}</span>
                )}
              </span>
              <form
                action={editHomeAction}
                aria-label={r.name}
                className="flex flex-wrap items-center gap-2"
              >
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="item" value={r.id} />
                {i > 0 ? (
                  <SubmitButton variant="secondary" name="intent" value="up">
                    {t("common.moveUp")}
                  </SubmitButton>
                ) : null}
                {i < rows.length - 1 ? (
                  <SubmitButton variant="secondary" name="intent" value="down">
                    {t("common.moveDown")}
                  </SubmitButton>
                ) : null}
                {r.href ? null : (
                  <SubmitButton
                    variant="secondary"
                    name="intent"
                    value={r.visible ? "hide" : "show"}
                  >
                    {r.visible ? t("editorial.hide") : t("editorial.show")}
                  </SubmitButton>
                )}
              </form>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
