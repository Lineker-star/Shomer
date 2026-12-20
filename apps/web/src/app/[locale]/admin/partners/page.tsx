import { getTranslations, setRequestLocale } from "next-intl/server";
import { first, Flash, fmtDate, input, Label, td, th } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import {
  createTitleFromSubmissionAction,
  invitePartnerAction,
  reviewSubmissionAction,
  setPartnerStatusAction,
} from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";
import { Link } from "@/i18n/navigation";
import { adminClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PartnersAdmin({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "content_admin"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const tp = await getTranslations({ locale, namespace: "Partner" });
  const [{ data: partners }, { data: subs }] = await Promise.all([
    db
      .from("partners")
      .select("id,name,status,created_at")
      .order("created_at", { ascending: false }),
    db
      .from("partner_submissions")
      .select("*, partners(name)")
      .order("updated_at", { ascending: false })
      .limit(100),
  ]);
  // Short-lived links to the private evidence files (service role, after the role gate above).
  const svc = adminClient();
  const links = new Map<string, string>();
  const masters = new Map<string, string>();
  for (const s of subs ?? []) {
    if (!svc) continue;
    if (s.master_path) {
      const m = await svc.storage.from("partner-masters").createSignedUrl(s.master_path, 600);
      if (m.data?.signedUrl) masters.set(s.id, m.data.signedUrl);
    }
    if (!s.evidence_path) continue;
    const { data } = await svc.storage
      .from("rights-evidence")
      .createSignedUrl(s.evidence_path, 120);
    if (data?.signedUrl) links.set(s.id, data.signedUrl);
  }
  return (
    <div className="grid max-w-5xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("nav.partners")}</h1>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      <form
        action={invitePartnerAction}
        className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2"
      >
        <h2 className="text-fluid-base font-semibold sm:col-span-2">{t("partners.invite")}</h2>
        <p className="text-sm text-text-2 sm:col-span-2">{t("partners.inviteHint")}</p>
        <input type="hidden" name="locale" value={locale} />
        <div>
          <Label htmlFor="pe">{t("partners.email")}</Label>
          <input id="pe" name="email" type="email" required className={input} />
        </div>
        <div>
          <Label htmlFor="pn">{t("partners.name")}</Label>
          <input id="pn" name="name" required maxLength={120} className={input} />
        </div>
        <div className="sm:col-span-2">
          <SubmitButton>{t("partners.inviteButton")}</SubmitButton>
        </div>
      </form>

      <section aria-labelledby="pl" className="overflow-x-auto">
        <h2 id="pl" className="mb-2 text-fluid-base font-semibold">
          {t("partners.partners")}
        </h2>
        {(partners ?? []).length === 0 ? (
          <p className="text-text-2">{t("common.none")}</p>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>{t("partners.name")}</th>
                <th className={th}>{t("common.status")}</th>
                <th className={th}>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {(partners ?? []).map((p) => (
                <tr key={p.id} className="border-t border-border">
                  <td className={td}>{p.name}</td>
                  <td className={td}>{t(`partners.pstatus.${p.status}`)}</td>
                  <td className={td}>
                    <form action={setPartnerStatusAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={p.id} />
                      <input
                        type="hidden"
                        name="status"
                        value={p.status === "active" ? "suspended" : "active"}
                      />
                      <SubmitButton variant="secondary">
                        {p.status === "active" ? t("partners.suspend") : t("partners.activate")}
                      </SubmitButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section aria-labelledby="sl" className="grid gap-3">
        <h2 id="sl" className="text-fluid-base font-semibold">
          {t("partners.submissions")}
        </h2>
        {(subs ?? []).length === 0 ? (
          <p className="text-text-2">{t("common.none")}</p>
        ) : (
          (subs ?? []).map((s) => (
            <article
              key={s.id}
              className="grid gap-2 rounded-lg border border-border bg-surface p-4"
            >
              <h3 className="font-semibold">
                {s.title}{" "}
                <span className="text-sm font-normal text-text-2">
                  — {(s.partners as { name: string } | null)?.name} · {tp(`types.${s.type}`)} ·{" "}
                  {tp(`status.${s.status}`)} · {fmtDate(locale, s.updated_at)}
                </span>
              </h3>
              {s.synopsis ? <p className="text-sm">{s.synopsis}</p> : null}
              <p className="text-sm text-text-2">
                {tp("fHolder")}: {s.rights_holder}
                {s.rights_notes ? ` — ${s.rights_notes}` : ""}
              </p>
              {s.master_link ? (
                <p className="text-sm">
                  <a
                    className="underline"
                    href={s.master_link}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    {tp("fMaster")}
                  </a>
                </p>
              ) : null}
              {masters.get(s.id) ? (
                <p className="text-sm">
                  <a
                    className="underline"
                    href={masters.get(s.id)}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    {tp("master.title")} ({Math.round(Number(s.master_size ?? 0) / 1048576)} MB)
                  </a>
                </p>
              ) : null}
              {links.get(s.id) ? (
                <p className="text-sm">
                  <a
                    className="underline"
                    href={links.get(s.id)}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    {tp("fEvidence")}
                  </a>
                </p>
              ) : null}
              {s.review_note ? (
                <p className="text-sm text-text-2">
                  {tp("reviewNote")}: {s.review_note}
                </p>
              ) : null}
              {s.status === "approved" && s.title_id ? (
                <Link className="underline" href={`/admin/titles/${s.title_id}`}>
                  {t("partners.openTitle")}
                </Link>
              ) : null}
              {s.status === "approved" && !s.title_id ? (
                <form action={createTitleFromSubmissionAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={s.id} />
                  <SubmitButton>{t("partners.createTitle")}</SubmitButton>
                </form>
              ) : null}
              {s.status !== "draft" && s.status !== "approved" ? (
                <form
                  action={reviewSubmissionAction}
                  className="grid gap-2 sm:grid-cols-[1fr_auto_auto]"
                >
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={s.id} />
                  <div>
                    <Label htmlFor={`n-${s.id}`}>{t("partners.note")}</Label>
                    <input id={`n-${s.id}`} name="note" maxLength={1000} className={input} />
                  </div>
                  <div>
                    <Label htmlFor={`s-${s.id}`}>{t("common.status")}</Label>
                    <select
                      id={`s-${s.id}`}
                      name="status"
                      className={input}
                      defaultValue="in_review"
                    >
                      {["in_review", "changes_requested", "approved", "rejected"].map((x) => (
                        <option key={x} value={x}>
                          {tp(`status.${x}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="self-end">
                    <SubmitButton>{t("common.save")}</SubmitButton>
                  </div>
                </form>
              ) : null}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
