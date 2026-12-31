import { getTranslations, setRequestLocale } from "next-intl/server";
import { first, Flash, fmtDate } from "@/components/admin/ui";
import { Notice, SubmitButton } from "@/components/forms";
import { moderateContentAction } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Posts and comments viewers reported, most reported first. */
export default async function ModerationPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "content_admin"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const tr = await getTranslations({ locale, namespace: "Safety" });
  const { data: rows, error } = await db.rpc("moderation_queue");

  return (
    <div className="grid max-w-4xl gap-6">
      <header className="grid gap-1">
        <h1 className="text-fluid-xl font-semibold">{t("moderation.title")}</h1>
        <p className="text-text-2">{t("moderation.intro")}</p>
      </header>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      {error ? (
        <Notice tone="error">{t("errors.generic")}</Notice>
      ) : !rows || rows.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-4 text-text-2">
          {t("moderation.empty")}
        </p>
      ) : (
        <ul className="grid gap-3">
          {rows.map((r) => (
            <li
              key={`${r.kind}-${r.id}`}
              className="grid gap-3 rounded-lg border border-border bg-surface p-4"
            >
              <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-text-2">
                <strong className="text-text">
                  {t("moderation.reports", { count: Number(r.reports) })}
                </strong>
                <span>{t(`moderation.kind.${r.kind as "post"}`)}</span>
                <span>{r.name}</span>
                <span>{fmtDate(locale, r.created_at)}</span>
                {r.context ? <span>{r.context}</span> : null}
                {r.hidden ? (
                  <span className="text-warning">{t("moderation.autoHidden")}</span>
                ) : null}
              </p>
              <p className="whitespace-pre-line break-words rounded-md bg-bg p-3">{r.body}</p>
              <p className="text-sm text-text-2">
                {t("moderation.reasons")}:{" "}
                {r.reasons.map((x) => tr(`reasons.${x as "spam"}`)).join(", ")}
              </p>
              <div className="flex flex-wrap gap-2">
                {(["kept", "removed"] as const).map((d) => (
                  <form key={d} action={moderateContentAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="kind" value={r.kind} />
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="decision" value={d} />
                    <SubmitButton variant={d === "kept" ? "secondary" : "primary"}>
                      {t(`moderation.${d}`)}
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
