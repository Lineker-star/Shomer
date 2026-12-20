import { getTranslations, setRequestLocale } from "next-intl/server";
import { first, Flash, input, Label } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { Link } from "@/i18n/navigation";
import { kidsReviewAction } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function KidsQueue({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "kids_reviewer"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const { data } = await db
    .from("titles")
    .select(
      "id,original_title,type,age_rating,advisories,synopsis:title_translations(locale,synopsis)",
    )
    .eq("kids_review_status", "pending")
    .is("deleted_at", null)
    .order("updated_at");
  return (
    <div className="grid max-w-3xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("kids.title")}</h1>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      {!data || data.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">
          {t("kids.empty")}
        </p>
      ) : (
        <ul className="grid gap-4">
          {data.map((r) => (
            <li key={r.id} className="grid gap-3 rounded-lg border border-border bg-surface p-4">
              <p className="font-medium">
                {r.original_title}{" "}
                <span className="text-sm text-text-2">
                  ({t(`titles.typeLabels.${r.type}`)} · {r.age_rating})
                </span>
              </p>
              <p className="text-sm text-text-2">
                {r.synopsis.find((s) => s.locale === locale)?.synopsis ??
                  r.synopsis[0]?.synopsis ??
                  ""}
              </p>
              <Link
                href={`/admin/titles/${r.id}`}
                className="text-sm text-primary underline underline-offset-4"
              >
                {t("kids.openTitle")}
              </Link>
              <form action={kidsReviewAction} className="grid gap-2">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={r.id} />
                <div>
                  <Label htmlFor={`n-${r.id}`}>{t("kids.notes")}</Label>
                  <input id={`n-${r.id}`} name="notes" className={input} />
                </div>
                <div className="flex gap-2">
                  <button
                    name="decision"
                    value="approved"
                    className="min-h-11 rounded-md bg-primary px-5 text-sm font-semibold text-bg"
                  >
                    {t("kids.approve")}
                  </button>
                  <button
                    name="decision"
                    value="rejected"
                    className="min-h-11 rounded-md border border-border bg-surface-2 px-5 text-sm"
                  >
                    {t("kids.reject")}
                  </button>
                </div>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
