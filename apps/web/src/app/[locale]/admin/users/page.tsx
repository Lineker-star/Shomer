import { getTranslations, setRequestLocale } from "next-intl/server";
import { first, Flash, fmtDate, input, Label, td, th } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { grantRoleAction, revokeRoleAction } from "@/lib/admin/actions";
import { ALL_ROLES, requireAdmin } from "@/lib/admin/ctx";
import { adminClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Users({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db, session } = await requireAdmin(locale, ["super_admin"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const { data } = await db
    .from("user_roles")
    .select("id,user_id,role,granted_at")
    .is("revoked_at", null)
    .order("granted_at", { ascending: false });
  // Resolve emails with the service role (server only) purely for display.
  const emails = new Map<string, string>();
  const svc = adminClient();
  if (svc) {
    for (const uid of new Set((data ?? []).map((r) => r.user_id))) {
      const { data: u } = await svc.auth.admin.getUserById(uid);
      if (u.user?.email) emails.set(uid, u.user.email);
    }
  }
  return (
    <div className="grid max-w-3xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("users.title")}</h1>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      <form
        action={grantRoleAction}
        className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      >
        <input type="hidden" name="locale" value={locale} />
        <div>
          <Label htmlFor="email">{t("users.email")}</Label>
          <input id="email" name="email" type="email" required className={input} />
        </div>
        <div>
          <Label htmlFor="role">{t("users.role")}</Label>
          <select id="role" name="role" className={input}>
            {ALL_ROLES.map((r) => (
              <option key={r} value={r}>
                {t(`roleNames.${r}`)}
              </option>
            ))}
          </select>
        </div>
        <SubmitButton>{t("users.grant")}</SubmitButton>
      </form>
      <h2 className="text-fluid-base font-semibold">{t("users.current")}</h2>
      {!data || data.length === 0 ? (
        <p className="text-text-2">{t("users.none")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[32rem]">
            <caption className="sr-only">{t("users.current")}</caption>
            <thead className="bg-surface-2">
              <tr>
                <th scope="col" className={th}>
                  {t("users.email")}
                </th>
                <th scope="col" className={th}>
                  {t("users.role")}
                </th>
                <th scope="col" className={th}>
                  {t("common.actions")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.map((r) => (
                <tr key={r.id}>
                  <td className={`${td} break-all`}>
                    {emails.get(r.user_id) ?? r.user_id.slice(0, 8)}
                  </td>
                  <td className={td}>
                    {t(`roleNames.${r.role}`)}
                    <span className="block text-xs text-text-2">
                      {t("users.since", { date: fmtDate(locale, r.granted_at) })}
                    </span>
                  </td>
                  <td className={td}>
                    {r.user_id === session.userId ? null : (
                      <form action={revokeRoleAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={r.id} />
                        <SubmitButton variant="secondary">{t("users.revoke")}</SubmitButton>
                      </form>
                    )}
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
