import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LOCALES } from "@shomer/i18n";
import { ConfirmDelete } from "@/components/admin/ConfirmDelete";
import { LocalDateTime } from "@/components/admin/LocalDateTime";
import { LocalTime } from "@/components/LocalTime";
import { first, Flash, input, Label, Panel } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { Link } from "@/i18n/navigation";
import {
  deleteEpisodeAction,
  saveEpisodeTranslationAction,
  scheduleEpisodeAction,
  updateEpisodeAction,
} from "@/lib/admin/catalogue-actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string; id: string; episodeId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminEpisode({ params, searchParams }: Props) {
  const { locale, id, episodeId } = await params;
  setRequestLocale(locale);
  const ctx = await requireAdmin(locale, ["super_admin", "content_admin", "translator"]);
  if (!UUID.test(id) || !UUID.test(episodeId)) notFound();
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const { data: e } = await ctx.db
    .from("episodes")
    .select(
      "id,number,duration_s,status,publish_at,publish_error,series_seasons!inner(number,series_title_id,titles(original_title)),episode_translations(locale,title,synopsis,source)",
    )
    .eq("id", episodeId)
    .maybeSingle();
  if (!e || e.series_seasons.series_title_id !== id) notFound();
  const canWrite = ctx.has("super_admin", "content_admin");
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="episodeId" value={episodeId} />
    </>
  );
  const name =
    e.episode_translations.find((x) => x.locale === locale)?.title ??
    e.episode_translations[0]?.title ??
    `${t("titles.episodeNumber")} ${e.number}`;
  return (
    <div className="grid max-w-3xl gap-6">
      <div>
        <Link
          href={`/admin/titles/${id}`}
          className="text-sm text-primary underline underline-offset-4"
        >
          {t("common.back")}
        </Link>
        <h1 className="mt-1 text-fluid-xl font-semibold">{name}</h1>
        <p className="text-sm text-text-2">
          {e.series_seasons.titles?.original_title} ·{" "}
          {t("titles.season", { number: e.series_seasons.number })} ·{" "}
          {t(`titles.statusLabels.${e.status}`)}
        </p>
      </div>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />

      {canWrite ? (
        <Panel id="details" title={t("titles.episodeDetails")}>
          <form action={updateEpisodeAction} className="grid gap-3 sm:grid-cols-2">
            {hidden}
            <div>
              <Label htmlFor="number">{t("titles.episodeNumber")}</Label>
              <input
                id="number"
                name="number"
                type="number"
                min={1}
                max={9999}
                required
                defaultValue={e.number}
                className={input}
              />
            </div>
            <div>
              <Label htmlFor="duration">{t("titles.duration")}</Label>
              <input
                id="duration"
                name="duration"
                type="number"
                min={1}
                max={1000}
                defaultValue={e.duration_s ? Math.max(1, Math.round(e.duration_s / 60)) : ""}
                className={input}
              />
            </div>
            <div className="sm:col-span-2">
              <SubmitButton>{t("common.save")}</SubmitButton>
            </div>
          </form>
        </Panel>
      ) : null}

      {canWrite && e.status !== "published" ? (
        <Panel id="schedule" title={t("titles.schedule")}>
          <p className="text-sm text-text-2">{t("titles.scheduleEpisodeHelp")}</p>
          {e.status === "scheduled" && e.publish_at ? (
            <p className="text-sm font-medium">
              {t("titles.scheduledFor")} <LocalTime iso={e.publish_at} locale={locale} />
            </p>
          ) : null}
          {e.publish_error ? (
            <p role="alert" className="text-sm text-danger">
              {t("titles.scheduleProblem")}{" "}
              {e.publish_error.includes("VIDEO_NOT_READY")
                ? t("errors.EPISODE_NOT_READY")
                : t("errors.generic")}
            </p>
          ) : null}
          <form action={scheduleEpisodeAction} className="grid gap-3">
            {hidden}
            <div className="max-w-xs">
              <Label htmlFor="publishAt">{t("titles.publishAt")}</Label>
              <LocalDateTime
                id="publishAt"
                name="publishAt"
                value={e.publish_at}
                required
                hint={t("common.timeZone")}
              />
            </div>
            <div>
              <SubmitButton>{t("titles.schedule")}</SubmitButton>
            </div>
          </form>
          {e.status === "scheduled" ? (
            <form action={scheduleEpisodeAction}>
              {hidden}
              <input type="hidden" name="cancel" value="1" />
              <SubmitButton variant="secondary">{t("titles.unschedule")}</SubmitButton>
            </form>
          ) : null}
        </Panel>
      ) : null}

      <Panel id="translations" title={t("titles.episodeText")}>
        <div className="grid gap-3">
          {LOCALES.map((l) => {
            const tr = e.episode_translations.find((x) => x.locale === l.code);
            return (
              <details
                key={l.code}
                open={l.code === locale || Boolean(tr)}
                className="rounded-md border border-border p-3"
              >
                <summary className="min-h-11 cursor-pointer font-medium" lang={l.code}>
                  {l.nativeName} ({l.code})
                </summary>
                <form action={saveEpisodeTranslationAction} className="mt-2 grid gap-3">
                  {hidden}
                  <input type="hidden" name="tlocale" value={l.code} />
                  <div>
                    <Label htmlFor={`t-${l.code}`}>{t("titles.episodeTitle")}</Label>
                    <input
                      id={`t-${l.code}`}
                      name="title"
                      required
                      maxLength={200}
                      defaultValue={tr?.title ?? ""}
                      lang={l.code}
                      dir={l.dir}
                      className={input}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`s-${l.code}`}>{t("titles.synopsis")}</Label>
                    <textarea
                      id={`s-${l.code}`}
                      name="synopsis"
                      rows={3}
                      maxLength={2000}
                      defaultValue={tr?.synopsis ?? ""}
                      lang={l.code}
                      dir={l.dir}
                      className={`${input} py-2`}
                    />
                  </div>
                  <div className="max-w-xs">
                    <Label htmlFor={`o-${l.code}`}>{t("titles.source")}</Label>
                    <select
                      id={`o-${l.code}`}
                      name="source"
                      defaultValue={tr?.source ?? "human"}
                      className={input}
                    >
                      {(["original", "human", "machine"] as const).map((s) => (
                        <option key={s} value={s}>
                          {t(`titles.sourceLabels.${s}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <SubmitButton variant="secondary">{t("common.save")}</SubmitButton>
                  </div>
                </form>
              </details>
            );
          })}
        </div>
      </Panel>

      {canWrite ? (
        <ConfirmDelete
          action={deleteEpisodeAction}
          fields={{ locale, id, episodeId }}
          label={t("titles.deleteEpisode")}
          help={t("titles.deleteEpisodeHelp")}
          confirm={t("common.confirmDelete")}
        />
      ) : null}
    </div>
  );
}
