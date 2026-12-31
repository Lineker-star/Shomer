import { getTranslations } from "next-intl/server";
import { Notice } from "@/components/forms";
import { safetyAction } from "@/lib/actions/community";

const REASONS = ["spam", "abuse", "hate", "sexual", "false_teaching", "other"] as const;

/** "Report or block" for one post or comment. Plain forms, so it works without JavaScript. */
export async function SafetyMenu({
  locale,
  kind,
  id,
  slug,
}: {
  locale: string;
  kind: "post" | "comment";
  id: string;
  slug?: string;
}) {
  const t = await getTranslations({ locale, namespace: "Safety" });
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      {slug ? <input type="hidden" name="slug" value={slug} /> : null}
    </>
  );
  return (
    <details className="text-sm open:basis-full">
      <summary className="inline-flex min-h-11 cursor-pointer items-center px-2 text-text-2">
        {t("menu")}
      </summary>
      <div className="grid gap-3 rounded-lg border border-border bg-bg p-3">
        <form action={safetyAction} className="flex flex-wrap items-end gap-2">
          {hidden}
          <label className="grid gap-1">
            <span className="text-text-2">{t("why")}</span>
            <select
              name="reason"
              className="min-h-11 rounded-md border border-border bg-surface px-3"
            >
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {t(`reasons.${r}`)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="min-h-11 rounded-md border border-border bg-surface-2 px-4"
          >
            {t("report")}
          </button>
        </form>
        <form action={safetyAction} className="grid gap-1">
          {hidden}
          <input type="hidden" name="intent" value="block" />
          <button type="submit" className="min-h-11 justify-self-start text-danger">
            {t("block")}
          </button>
          <p className="text-xs text-text-2">{t("blockHint")}</p>
        </form>
      </div>
    </details>
  );
}

/** Result of a report or block, from ?c=. */
export async function SafetyNotice({ locale, status }: { locale: string; status?: string }) {
  if (status !== "reported" && status !== "blocked" && status !== "safetyError") return null;
  const t = await getTranslations({ locale, namespace: "Safety" });
  return <Notice tone={status === "safetyError" ? "error" : "success"}>{t(status)}</Notice>;
}
