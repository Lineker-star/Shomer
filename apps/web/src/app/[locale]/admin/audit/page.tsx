import { getTranslations, setRequestLocale } from "next-intl/server";
import { fmtDate, td, th } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";

export default async function AuditLog({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin"]);
  const t = await getTranslations({ locale, namespace: "Admin.audit" });
  const { data } = await db
    .from("admin_audit_logs")
    .select("id,created_at,actor_id,action,entity_type,entity_id,details")
    .order("created_at", { ascending: false })
    .limit(200);
  return (
    <div className="grid gap-4">
      <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
      <p className="text-sm text-text-2">{t("immutable")}</p>
      {!data || data.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[48rem]">
            <caption className="sr-only">{t("title")}</caption>
            <thead className="bg-surface-2">
              <tr>
                <th scope="col" className={th}>
                  {t("time")}
                </th>
                <th scope="col" className={th}>
                  {t("actor")}
                </th>
                <th scope="col" className={th}>
                  {t("action")}
                </th>
                <th scope="col" className={th}>
                  {t("entity")}
                </th>
                <th scope="col" className={th}>
                  {t("details")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.map((r) => (
                <tr key={r.id}>
                  <td className={td}>{fmtDate(locale, r.created_at)}</td>
                  <td className={`${td} break-all text-xs`}>
                    {r.actor_id?.slice(0, 8) ?? "system"}
                  </td>
                  <td className={td}>{r.action}</td>
                  <td className={`${td} break-all`}>
                    {r.entity_type} {r.entity_id?.slice(0, 8)}
                  </td>
                  <td className={`${td} break-all text-xs text-text-2`}>
                    {r.details ? JSON.stringify(r.details).slice(0, 160) : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
