import { getTranslations, setRequestLocale } from "next-intl/server";
import { first, Flash, fmtDate, input, Label, td, th } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { replyTicketAdminAction, setTicketStatusAction } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
const STATUSES = ["open", "pending", "resolved", "closed"] as const;

export default async function SupportAdmin({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "support_agent"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const filter = first(sp.status);
  let q = db
    .from("support_tickets")
    .select("id,subject,status,created_at,updated_at")
    .order("updated_at", { ascending: false })
    .limit(100);
  if (filter && (STATUSES as readonly string[]).includes(filter)) q = q.eq("status", filter);
  const { data: tickets } = await q;
  const id = first(sp.t);
  const [{ data: one }, { data: replies }] = id
    ? await Promise.all([
        db
          .from("support_tickets")
          .select("id,subject,body,status,created_at")
          .eq("id", id)
          .maybeSingle(),
        db
          .from("support_replies")
          .select("id,is_staff,body,created_at")
          .eq("ticket_id", id)
          .order("created_at"),
      ])
    : [{ data: null }, { data: null }];

  return (
    <div className="grid max-w-5xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("support.title")}</h1>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      <nav aria-label={t("support.filter")} className="flex flex-wrap gap-2 text-sm">
        {[null, ...STATUSES].map((s) => (
          <a
            key={s ?? "all"}
            href={`/${locale}/admin/support${s ? `?status=${s}` : ""}`}
            aria-current={(filter ?? null) === s ? "page" : undefined}
            className="rounded-md border border-border px-3 py-1.5 aria-[current=page]:bg-primary aria-[current=page]:text-white"
          >
            {s ? t(`support.status.${s}`) : t("support.all")}
          </a>
        ))}
      </nav>

      {one ? (
        <section
          aria-labelledby="t"
          className="grid gap-3 rounded-lg border border-border bg-surface p-4"
        >
          <h2 id="t" className="text-fluid-base font-semibold">
            {one.subject}
          </h2>
          <p className="text-xs text-text-2">{fmtDate(locale, one.created_at)}</p>
          <p className="whitespace-pre-wrap rounded-md bg-bg p-3 text-sm">{one.body}</p>
          {(replies ?? []).map((r) => (
            <p
              key={r.id}
              className={`whitespace-pre-wrap rounded-md p-3 text-sm ${r.is_staff ? "bg-primary/10" : "bg-bg"}`}
            >
              <span className="mb-1 block text-xs text-text-2">
                {r.is_staff ? t("support.staff") : t("support.customer")} ·{" "}
                {fmtDate(locale, r.created_at)}
              </span>
              {r.body}
            </p>
          ))}
          <form action={replyTicketAdminAction} className="grid gap-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={one.id} />
            <Label htmlFor="body">{t("support.reply")}</Label>
            <textarea
              id="body"
              name="body"
              required
              maxLength={5000}
              rows={4}
              className={`${input} py-2`}
            />
            <div>
              <SubmitButton>{t("support.send")}</SubmitButton>
            </div>
          </form>
          <form action={setTicketStatusAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={one.id} />
            <div>
              <Label htmlFor="status">{t("support.setStatus")}</Label>
              <select id="status" name="status" defaultValue={one.status} className={input}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`support.status.${s}`)}
                  </option>
                ))}
              </select>
            </div>
            <SubmitButton variant="secondary">{t("support.update")}</SubmitButton>
          </form>
        </section>
      ) : null}

      {!tickets || tickets.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-4 text-text-2">
          {t("support.empty")}
        </p>
      ) : (
        <table className="w-full border-collapse rounded-lg border border-border bg-surface">
          <thead>
            <tr>
              <th className={th}>{t("support.subject")}</th>
              <th className={th}>{t("support.statusCol")}</th>
              <th className={th}>{t("support.updated")}</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((x) => (
              <tr key={x.id} className="border-t border-border">
                <td className={td}>
                  <a className="text-primary underline" href={`/${locale}/admin/support?t=${x.id}`}>
                    {x.subject}
                  </a>
                </td>
                <td className={td}>{t(`support.status.${x.status}`)}</td>
                <td className={td}>{fmtDate(locale, x.updated_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
