import { getTranslations, setRequestLocale } from "next-intl/server";
import { ButtonLink } from "@/components/ButtonLink";
import { first, Flash, input, Label, td, th } from "@/components/admin/ui";
import { Link } from "@/i18n/navigation";
import { bulkTitlesAction } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
const STATUSES = [
  "draft",
  "in_review",
  "scheduled",
  "published",
  "unpublished",
  "archived",
] as const;

export default async function AdminTitles({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await requireAdmin(locale, [
    "super_admin",
    "content_admin",
    "rights_manager",
    "kids_reviewer",
    "translator",
  ]);
  const sp = await searchParams;
  const canBulk = ctx.has("super_admin", "content_admin");
  const t = await getTranslations({ locale, namespace: "Admin" });
  const status = STATUSES.find((s) => s === first(sp.status));
  const q = (first(sp.q) ?? "")
    .trim()
    .slice(0, 60)
    .replace(/[%,()]/g, " ");

  let query = ctx.db
    .from("titles")
    .select("id,slug,type,original_title,status,year,is_demo,updated_at")
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .limit(100);
  if (status) query = query.eq("status", status);
  if (q) query = query.or(`original_title.ilike.%${q}%,slug.ilike.%${q}%`);
  const { data } = await query;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-fluid-xl font-semibold">{t("titles.title")}</h1>
        {ctx.has("super_admin", "content_admin") ? (
          <div className="flex gap-2">
            <ButtonLink href="/admin/titles/import" variant="secondary">
              {t("import.link")}
            </ButtonLink>
            <ButtonLink href="/admin/titles/new">{t("titles.new")}</ButtonLink>
          </div>
        ) : null}
      </div>
      {first(sp.ok) === "bulk" ? (
        <p role="status" className="rounded-md border border-border bg-surface-2 p-3 text-sm">
          {t("bulk.result", { n: Number(first(sp.n) ?? 0), failed: Number(first(sp.failed) ?? 0) })}
        </p>
      ) : (
        <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      )}
      <form method="get" className="flex flex-wrap items-end gap-3">
        <div>
          <Label htmlFor="q">{t("titles.search")}</Label>
          <input id="q" name="q" defaultValue={q} className={input} />
        </div>
        <div>
          <Label htmlFor="status">{t("common.status")}</Label>
          <select id="status" name="status" defaultValue={status ?? ""} className={input}>
            <option value="">{t("common.all")}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`titles.statusLabels.${s}`)}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="min-h-11 rounded-md border border-border bg-surface-2 px-4 text-sm hover:border-primary"
        >
          {t("common.filter")}
        </button>
      </form>
      {!data || data.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">
          {t("titles.noResults")}
        </p>
      ) : (
        <form action={bulkTitlesAction} className="grid gap-3">
          <input type="hidden" name="locale" value={locale} />
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[40rem]">
              <caption className="sr-only">{t("titles.title")}</caption>
              <thead className="bg-surface-2">
                <tr>
                  {canBulk ? (
                    <th scope="col" className={th}>
                      <span className="sr-only">{t("bulk.select")}</span>
                    </th>
                  ) : null}
                  <th scope="col" className={th}>
                    {t("common.title")}
                  </th>
                  <th scope="col" className={th}>
                    {t("common.type")}
                  </th>
                  <th scope="col" className={th}>
                    {t("common.status")}
                  </th>
                  <th scope="col" className={th}>
                    {t("common.year")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.map((r) => (
                  <tr key={r.id}>
                    {canBulk ? (
                      <td className={td}>
                        <input
                          type="checkbox"
                          name="ids"
                          value={r.id}
                          aria-label={r.original_title}
                          className="size-5"
                        />
                      </td>
                    ) : null}
                    <td className={td}>
                      <Link
                        href={`/admin/titles/${r.id}`}
                        className="font-medium text-primary underline underline-offset-4"
                      >
                        {r.original_title}
                      </Link>
                      <span className="block text-xs text-text-2">{r.slug}</span>
                    </td>
                    <td className={td}>{t(`titles.typeLabels.${r.type}`)}</td>
                    <td className={td}>{t(`titles.statusLabels.${r.status}`)}</td>
                    <td className={td}>{r.year ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canBulk ? (
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <Label htmlFor="op">{t("bulk.action")}</Label>
                <select id="op" name="op" className={input}>
                  {(["review", "publish", "unpublish", "archive", "delete"] as const).map((o) => (
                    <option key={o} value={o}>
                      {t(`bulk.ops.${o}`)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="min-h-11 rounded-md border border-border bg-surface-2 px-4 text-sm hover:border-primary"
              >
                {t("bulk.apply")}
              </button>
              {/* A file download, not a page navigation. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a className="text-primary underline" href="/api/admin/export?kind=titles" download>
                {t("bulk.export")}
              </a>
            </div>
          ) : null}
        </form>
      )}
    </div>
  );
}
