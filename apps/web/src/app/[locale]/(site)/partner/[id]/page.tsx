import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Field, inputClass, Notice, SubmitButton } from "@/components/forms";
import { MasterUpload } from "@/components/MasterUpload";
import { saveSubmissionAction, submitSubmissionAction } from "@/lib/actions/partner";
import { first } from "@/lib/auth-errors";
import { requirePartner } from "@/lib/partner";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
const TYPES = [
  "film",
  "series",
  "music_video",
  "kids_film",
  "kids_series",
  "documentary",
  "teaching",
  "short",
  "trailer",
];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Partner" });
  return pageMetadata({ locale, path: "/partner", title: t("title"), noindex: true });
}

export default async function SubmissionPage({ params, searchParams }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { db, partner } = await requirePartner(locale);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Partner" });
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: s } = isNew
    ? { data: null }
    : await db
        .from("partner_submissions")
        .select("*")
        .eq("id", id)
        .eq("partner_id", partner.id)
        .maybeSingle();
  if (!isNew && !s) notFound();
  const editable = isNew || s?.status === "draft" || s?.status === "changes_requested";
  const err = first(sp.err);
  const ok = first(sp.ok);
  const dis = !editable;
  return (
    <div className="grid max-w-2xl gap-5">
      <h1 className="text-fluid-xl font-semibold">{isNew ? t("newSubmission") : s!.title}</h1>
      {err ? (
        <Notice tone="error">
          {["invalid", "locked", "upload", "failed"].includes(err)
            ? t(`err.${err}`)
            : t("err.failed")}
        </Notice>
      ) : null}
      {ok ? (
        <Notice tone="success">{t(ok === "submitted" ? "okSubmitted" : "okSaved")}</Notice>
      ) : null}
      {s ? (
        <p className="text-text-2">
          {t("statusLabel")}: <strong>{t(`status.${s.status}`)}</strong>
        </p>
      ) : null}
      {s?.review_note ? (
        <Notice tone="info">
          {t("reviewNote")}: {s.review_note}
        </Notice>
      ) : null}
      {dis ? <p className="text-text-2">{t("readOnly")}</p> : null}
      <form action={saveSubmissionAction} encType="multipart/form-data" className="grid gap-4">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="id" value={isNew ? "new" : id} />
        <fieldset disabled={dis} className="grid gap-4">
          <Field label={t("fTitle")} id="f-title">
            <input
              id="f-title"
              name="title"
              required
              maxLength={200}
              defaultValue={s?.title ?? ""}
              className={inputClass}
            />
          </Field>
          <Field label={t("fType")} id="f-type">
            <select id="f-type" name="type" defaultValue={s?.type ?? "film"} className={inputClass}>
              {TYPES.map((x) => (
                <option key={x} value={x}>
                  {t(`types.${x}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("fLocale")} id="f-locale">
            <input
              id="f-locale"
              name="originalLocale"
              required
              defaultValue={s?.original_locale ?? "en"}
              className={inputClass}
            />
          </Field>
          <Field label={t("fYear")} id="f-year">
            <input
              id="f-year"
              name="year"
              type="number"
              min={1900}
              max={2100}
              defaultValue={s?.year ?? ""}
              className={inputClass}
            />
          </Field>
          <Field label={t("fSynopsis")} id="f-syn">
            <textarea
              id="f-syn"
              name="synopsis"
              maxLength={4000}
              rows={4}
              defaultValue={s?.synopsis ?? ""}
              className={inputClass}
            />
          </Field>
          <Field label={t("fHolder")} id="f-holder">
            <input
              id="f-holder"
              name="rightsHolder"
              required
              maxLength={200}
              defaultValue={s?.rights_holder ?? ""}
              className={inputClass}
            />
          </Field>
          <Field label={t("fRightsNotes")} id="f-rn">
            <textarea
              id="f-rn"
              name="rightsNotes"
              maxLength={2000}
              rows={3}
              defaultValue={s?.rights_notes ?? ""}
              className={inputClass}
            />
          </Field>
          <Field label={t("fMaster")} id="f-master" hint={t("fMasterHint")}>
            <input
              id="f-master"
              name="masterLink"
              type="url"
              pattern="https://.*"
              maxLength={500}
              defaultValue={s?.master_link ?? ""}
              className={inputClass}
            />
          </Field>
          <Field
            label={t("fEvidence")}
            id="f-ev"
            hint={s?.evidence_path ? t("evidenceHave") : t("evidenceHint")}
          >
            <input
              id="f-ev"
              name="evidence"
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              className={inputClass}
            />
          </Field>
        </fieldset>
        {editable ? (
          <div className="flex flex-wrap gap-3">
            <SubmitButton>{t("save")}</SubmitButton>
            <SubmitButton formAction={submitSubmissionAction} variant="secondary">
              {t("submitForReview")}
            </SubmitButton>
          </div>
        ) : null}
      </form>

      {!isNew && editable ? (
        <section
          aria-labelledby="m-up"
          className="grid gap-2 rounded-lg border border-border bg-surface p-4"
        >
          <h2 id="m-up" className="text-fluid-base font-semibold">
            {t("master.title")}
          </h2>
          <p className="text-sm text-text-2">
            {s?.master_size ? t("master.have") : t("master.hint")}
          </p>
          <MasterUpload
            submissionId={id}
            supabaseUrl={process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}
            anonKey={process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""}
            hasMaster={Boolean(s?.master_path)}
            labels={{
              choose: t("master.choose"),
              upload: t("master.upload"),
              uploading: t("master.uploading"),
              done: t("master.done"),
              have: t("master.have"),
              badType: t("master.badType"),
              tooLarge: t("master.tooLarge"),
              failed: t("master.failed"),
              offline: t("master.offline"),
              drop: t("master.drop"),
              cancel: t("master.cancel"),
              cancelled: t("master.cancelled"),
              retry: t("master.retry"),
              remove: t("master.remove"),
              progress: t("master.progress"),
            }}
          />
        </section>
      ) : null}
      {isNew ? <p className="text-sm text-text-2">{t("master.saveFirst")}</p> : null}
    </div>
  );
}
