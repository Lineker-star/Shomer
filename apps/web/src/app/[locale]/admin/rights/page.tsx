import { getTranslations, setRequestLocale } from "next-intl/server";
import { first, Flash, fmtDate } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { Link } from "@/i18n/navigation";
import { reviewRightsAction } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function RightsQueue({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "rights_manager"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const { data } = await db
    .from("rights_records")
    .select("id,holder,evidence_path,starts_at,ends_at,created_at,titles(id,original_title)")
    .eq("status", "pending")
    .order("created_at");
  return (
    <div className="grid max-w-3xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("rights.queue")}</h1>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      {!data || data.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">
          {t("rights.empty")}
        </p>
      ) : (
        <ul className="grid gap-3">
          {data.map((r) => (
            <li key={r.id} className="grid gap-2 rounded-lg border border-border bg-surface p-4">
              <p className="font-medium">
                {r.titles ? (
                  <Link
                    href={`/admin/titles/${r.titles.id}`}
                    className="text-primary underline underline-offset-4"
                  >
                    {r.titles.original_title}
                  </Link>
                ) : null}{" "}
                — {r.holder}
              </p>
              <p className="text-sm text-text-2">
                {fmtDate(locale, r.starts_at)} → {fmtDate(locale, r.ends_at)}
                {r.evidence_path ? ` · ${t("rights.evidenceOnFile")}` : ""}
              </p>
              <div className="flex gap-2">
                {(["approved", "blocked"] as const).map((d) => (
                  <form key={d} action={reviewRightsAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="rightsId" value={r.id} />
                    <input type="hidden" name="decision" value={d} />
                    <input type="hidden" name="back" value="/rights" />
                    <SubmitButton variant="secondary">
                      {t(d === "approved" ? "rights.approve" : "rights.block")}
                    </SubmitButton>
                  </form>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
