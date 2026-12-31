import { ArtworkDrop } from "@/components/admin/ArtworkDrop";
import { VideoUploader } from "@/components/admin/VideoUploader";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LOCALES } from "@shomer/i18n";
import { first, Flash, input, Label, Panel, fmtDate, toLocalInput } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import {
  addEpisodeAction,
  addMockSubtitlesAction,
  addMockVideoAction,
  deleteAssetAction,
  deleteSubtitleAction,
  saveEpisodeMarkersAction,
  setEpisodeStatusAction,
  uploadSubtitleAction,
  retryAssetAction,
  reviewSubtitleAction,
  addRightsAction,
  addSeasonAction,
  reviewRightsAction,
  saveTaxonomyAction,
  saveTranslationAction,
  setStatusAction,
  updateTitleAction,
  uploadArtworkAction,
} from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";
import { CAPTION_LOCALES } from "@/lib/caption-locales";
import { publicArtworkUrl } from "@/lib/admin/artwork";
import { getEnv } from "@/env";
import { Link } from "@/i18n/navigation";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminTitle({ params, searchParams }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const ctx = await requireAdmin(locale, [
    "super_admin",
    "content_admin",
    "rights_manager",
    "kids_reviewer",
    "translator",
  ]);
  if (!UUID.test(id)) notFound();
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const { db } = ctx;

  const { data: title } = await db
    .from("titles")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!title) notFound();

  const [translations, genres, themes, countries, tg, tt, tc, artwork, rights, seasons] =
    await Promise.all([
      db.from("title_translations").select("*").eq("title_id", id),
      db.from("genres").select("id,slug,genre_translations(locale,name)").order("sort"),
      db.from("themes").select("id,slug,theme_translations(locale,name)").order("sort"),
      db.from("countries").select("code,name").order("name"),
      db.from("title_genres").select("genre_id").eq("title_id", id),
      db.from("title_themes").select("theme_id").eq("title_id", id),
      db.from("title_countries").select("country_code").eq("title_id", id),
      db.from("artwork").select("id,kind,variants,blurhash").eq("title_id", id),
      db
        .from("rights_records")
        .select("*")
        .eq("title_id", id)
        .order("created_at", { ascending: false }),
      db
        .from("series_seasons")
        .select(
          "id,number,episodes(id,number,status,intro_start_s,intro_end_s,credits_start_s,episode_translations(locale,title))",
        )
        .eq("series_title_id", id)
        .order("number"),
    ]);
  const epIds = (seasons.data ?? []).flatMap((x) => x.episodes.map((e) => e.id));
  const scopeFilter = epIds.length
    ? `title_id.eq.${id},episode_id.in.(${epIds.join(",")})`
    : `title_id.eq.${id}`;
  const [assetsRes, subsRes] = await Promise.all([
    db
      .from("video_assets")
      .select("id,status,provider,title_id,episode_id,duration_s,error,source_filename,size_bytes")
      .or(scopeFilter),
    db
      .from("subtitle_tracks")
      .select("id,locale,status,source,title_id,episode_id")
      .or(scopeFilter)
      .order("locale"),
  ]);

  const canWrite = ctx.has("super_admin", "content_admin");
  const canTranslate = ctx.has("super_admin", "content_admin", "translator");
  const canRights = ctx.has("super_admin", "rights_manager");
  const isSeries = title.type === "series" || title.type === "kids_series";
  const nameOf = (rows: { locale: string; name: string }[] | null, fallback: string) =>
    rows?.find((r) => r.locale === locale)?.name ??
    rows?.find((r) => r.locale === "en")?.name ??
    fallback;
  const selected = (set: (string | null)[]) => new Set(set);
  const gSel = selected((tg.data ?? []).map((r) => r.genre_id));
  const tSel = selected((tt.data ?? []).map((r) => r.theme_id));
  const cSel = selected((tc.data ?? []).map((r) => r.country_code));

  const checklist: { key: string; ok: boolean; required: boolean }[] = [
    {
      key: "video",
      required: true,
      ok: (assetsRes.data ?? []).some((a) => a.status === "ready"),
    },
    {
      key: "rights",
      required: false,
      ok: (rights.data ?? []).some((r) => r.status === "approved"),
    },
    ...(title.is_kids_safe
      ? [{ key: "kids", required: true, ok: title.kids_review_status === "approved" }]
      : []),
    {
      key: "synopsis",
      required: false,
      ok: (translations.data ?? []).some((x) => x.locale === "en" && Boolean(x.synopsis?.trim())),
    },
    {
      key: "poster",
      required: false,
      ok: (artwork.data ?? []).some((a) => a.kind === "poster"),
    },
    {
      key: "backdrop",
      required: false,
      ok: (artwork.data ?? []).some((a) => a.kind === "backdrop"),
    },
    { key: "genres", required: false, ok: (tg.data ?? []).length > 0 },
  ];
  const isProd = getEnv().APP_ENV === "production";
  const scopes: { key: string; label: string; episodeId: string | null }[] = isSeries
    ? (seasons.data ?? []).flatMap((x) =>
        [...x.episodes]
          .sort((a, b) => a.number - b.number)
          .map((e) => ({
            key: e.id,
            label: `${t("titles.season", { number: x.number })} · ${t("titles.episodeNumber")} ${e.number}`,
            episodeId: e.id,
          })),
      )
    : [{ key: id, label: title.original_title, episodeId: null }];
  const supabaseUrl = getEnv().NEXT_PUBLIC_SUPABASE_URL;
  const checkRow = "flex min-h-11 items-center gap-2 text-sm";

  return (
    <div className="grid max-w-4xl gap-6">
      <div>
        <Link href="/admin/titles" className="text-sm text-primary underline underline-offset-4">
          {t("common.back")}
        </Link>
        <h1 className="mt-1 text-fluid-xl font-semibold">{title.original_title}</h1>
        <p className="text-sm text-text-2">
          {t(`titles.typeLabels.${title.type}`)} · {t(`titles.statusLabels.${title.status}`)} ·{" "}
          {title.slug}
        </p>
      </div>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />

      {canWrite ? (
        <Panel id="publishing" title={t("titles.publishing")}>
          <p className="text-sm text-text-2">{t("titles.publishHelp")}</p>
          <ul aria-label={t("titles.checklist.title")} className="grid gap-1 sm:grid-cols-2">
            {checklist.map((c) => (
              <li key={c.key} className="flex items-center gap-2 text-sm">
                <span
                  aria-hidden
                  className={c.ok ? "text-success" : c.required ? "text-danger" : "text-warning"}
                >
                  {c.ok ? "✓" : c.required ? "✕" : "○"}
                </span>
                <span>
                  {t(`titles.checklist.${c.key}`)}
                  <span className="sr-only">
                    {" — "}
                    {c.ok
                      ? t("titles.checklist.done")
                      : c.required
                        ? t("titles.checklist.required")
                        : t("titles.checklist.recommended")}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3">
            {(["review", "publish", "unpublish", "archive"] as const).map((intent) => (
              <form key={intent} action={setStatusAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="intent" value={intent} />
                <SubmitButton variant={intent === "publish" ? "primary" : "secondary"}>
                  {t(`titles.${intent === "review" ? "submitReview" : intent}`)}
                </SubmitButton>
              </form>
            ))}
          </div>
        </Panel>
      ) : null}

      {canWrite ? (
        <Panel id="details" title={t("titles.details")}>
          <form action={updateTitleAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={id} />
            <div className="sm:col-span-2">
              <Label htmlFor="originalTitle">{t("titles.originalTitle")}</Label>
              <input
                id="originalTitle"
                name="originalTitle"
                required
                defaultValue={title.original_title}
                className={input}
              />
            </div>
            <div>
              <Label htmlFor="year">{t("common.year")}</Label>
              <input
                id="year"
                name="year"
                type="number"
                min={1900}
                max={2100}
                defaultValue={title.year ?? ""}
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
                defaultValue={title.duration_s ? Math.round(title.duration_s / 60) : ""}
                className={input}
              />
            </div>
            <div>
              <Label htmlFor="ageRating">{t("titles.ageRating")}</Label>
              <select
                id="ageRating"
                name="ageRating"
                defaultValue={title.age_rating}
                className={input}
              >
                {["all", "7", "10", "13", "16"].map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="featuredRank">{t("titles.featuredRank")}</Label>
              <input
                id="featuredRank"
                name="featuredRank"
                type="number"
                min={0}
                defaultValue={title.featured_rank ?? ""}
                className={input}
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="advisories">{t("titles.advisories")}</Label>
              <input
                id="advisories"
                name="advisories"
                defaultValue={title.advisories.join(", ")}
                className={input}
              />
            </div>
            <div>
              <Label htmlFor="availableFrom">{t("titles.availableFrom")}</Label>
              <input
                id="availableFrom"
                name="availableFrom"
                type="datetime-local"
                defaultValue={toLocalInput(title.available_from)}
                className={input}
              />
            </div>
            <div>
              <Label htmlFor="availableUntil">{t("titles.availableUntil")}</Label>
              <input
                id="availableUntil"
                name="availableUntil"
                type="datetime-local"
                defaultValue={toLocalInput(title.available_until)}
                className={input}
              />
            </div>
            <label className={checkRow}>
              <input
                type="checkbox"
                name="kidsSafe"
                defaultChecked={title.is_kids_safe}
                className="size-5"
              />
              {t("titles.kidsSafe")}
            </label>
            <label className={checkRow}>
              <input
                type="checkbox"
                name="free"
                defaultChecked={title.is_free}
                className="size-5"
              />
              {t("titles.free")}
            </label>
            <label className={checkRow}>
              <input
                type="checkbox"
                name="drm"
                defaultChecked={title.drm_required}
                className="size-5"
              />
              {t("titles.drm")}
            </label>
            <div className="sm:col-span-2">
              <SubmitButton>{t("common.save")}</SubmitButton>
            </div>
          </form>
        </Panel>
      ) : null}

      <Panel id="translations" title={t("titles.translations")}>
        <div className="grid gap-4">
          {LOCALES.map((l) => {
            const tr = translations.data?.find((x) => x.locale === l.code);
            return (
              <details
                key={l.code}
                open={l.code === "en" || l.code === "fr" || Boolean(tr)}
                className="rounded-md border border-border p-3"
              >
                <summary className="min-h-11 cursor-pointer font-medium" lang={l.code}>
                  {l.nativeName} ({l.code}){tr ? ` — ${t(`titles.sourceLabels.${tr.source}`)}` : ""}
                </summary>
                {canTranslate ? (
                  <form action={saveTranslationAction} className="mt-3 grid gap-3">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={id} />
                    <input type="hidden" name="tlocale" value={l.code} />
                    <div>
                      <Label htmlFor={`t-${l.code}`}>{t("common.title")}</Label>
                      <input
                        id={`t-${l.code}`}
                        name="title"
                        required
                        defaultValue={tr?.title ?? ""}
                        lang={l.code}
                        dir={l.dir}
                        className={input}
                      />
                    </div>
                    <div>
                      <Label htmlFor={`g-${l.code}`}>{t("titles.tagline")}</Label>
                      <input
                        id={`g-${l.code}`}
                        name="tagline"
                        defaultValue={tr?.tagline ?? ""}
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
                        defaultValue={tr?.synopsis ?? ""}
                        lang={l.code}
                        dir={l.dir}
                        className={`${input} py-2`}
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label htmlFor={`o-${l.code}`}>{t("titles.source")}</Label>
                        <select
                          id={`o-${l.code}`}
                          name="source"
                          defaultValue={tr?.source ?? "machine"}
                          className={input}
                        >
                          {(["original", "human", "machine"] as const).map((s) => (
                            <option key={s} value={s}>
                              {t(`titles.sourceLabels.${s}`)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <label className={`${checkRow} self-end`}>
                        <input
                          type="checkbox"
                          name="reviewed"
                          defaultChecked={Boolean(tr?.reviewed_at)}
                          className="size-5"
                        />
                        {t("titles.markReviewed")}
                      </label>
                    </div>
                    <div>
                      <SubmitButton variant="secondary">{t("common.save")}</SubmitButton>
                    </div>
                  </form>
                ) : (
                  <p className="mt-2 text-sm">{tr?.title ?? "—"}</p>
                )}
              </details>
            );
          })}
        </div>
      </Panel>

      {canWrite ? (
        <Panel id="taxonomy" title={t("titles.taxonomy")}>
          <form action={saveTaxonomyAction} className="grid gap-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={id} />
            <fieldset className="grid gap-1">
              <legend className="mb-1 text-sm font-medium">{t("titles.genres")}</legend>
              <div className="flex flex-wrap gap-x-5">
                {genres.data?.map((g) => (
                  <label key={g.id} className={checkRow}>
                    <input
                      type="checkbox"
                      name="genre"
                      value={g.id}
                      defaultChecked={gSel.has(g.id)}
                      className="size-5"
                    />
                    {nameOf(g.genre_translations, g.slug)}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="grid gap-1">
              <legend className="mb-1 text-sm font-medium">{t("titles.themes")}</legend>
              <div className="flex flex-wrap gap-x-5">
                {themes.data?.map((g) => (
                  <label key={g.id} className={checkRow}>
                    <input
                      type="checkbox"
                      name="theme"
                      value={g.id}
                      defaultChecked={tSel.has(g.id)}
                      className="size-5"
                    />
                    {nameOf(g.theme_translations, g.slug)}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="grid gap-1">
              <legend className="mb-1 text-sm font-medium">{t("titles.countries")}</legend>
              <div className="flex flex-wrap gap-x-5">
                {countries.data?.map((c) => (
                  <label key={c.code} className={checkRow}>
                    <input
                      type="checkbox"
                      name="country"
                      value={c.code}
                      defaultChecked={cSel.has(c.code)}
                      className="size-5"
                    />
                    {c.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <SubmitButton variant="secondary">{t("common.save")}</SubmitButton>
            </div>
          </form>
        </Panel>
      ) : null}

      <Panel id="artwork" title={t("titles.artwork")}>
        <p className="text-sm text-text-2">{t("titles.autoCoverHint")}</p>
        {!artwork.data || artwork.data.length === 0 ? (
          <p className="text-sm text-text-2">{t("titles.noArtwork")}</p>
        ) : (
          <ul className="flex flex-wrap gap-4">
            {artwork.data.map((a) => {
              const variants = a.variants as Record<string, string>;
              const key = variants["320"] ?? Object.values(variants)[0];
              const src = key ? publicArtworkUrl(supabaseUrl, key) : null;
              return (
                <li key={a.id} className="grid gap-1 text-sm">
                  {src ? (
                    <img src={src} alt="" width={120} className="rounded-md border border-border" />
                  ) : null}
                  <span>{t(`titles.kinds.${a.kind as "poster" | "backdrop" | "thumb"}`)}</span>
                </li>
              );
            })}
          </ul>
        )}
        {canWrite ? (
          <form
            action={uploadArtworkAction}
            encType="multipart/form-data"
            className="grid gap-3 sm:grid-cols-2"
          >
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={id} />
            <div>
              <Label htmlFor="kind">{t("titles.artworkKind")}</Label>
              <select id="kind" name="kind" className={input}>
                {(["poster", "backdrop", "thumb"] as const).map((k) => (
                  <option key={k} value={k}>
                    {t(`titles.kinds.${k}`)}
                  </option>
                ))}
              </select>
            </div>
            <ArtworkDrop
              labels={{
                label: t("titles.upload"),
                drop: t("titles.artDrop"),
                hint: t("titles.artworkHint"),
                badType: t("titles.artBadType"),
                tooLarge: t("titles.artTooLarge"),
              }}
            />
            <div className="sm:col-span-2">
              <SubmitButton variant="secondary">{t("titles.upload")}</SubmitButton>
            </div>
          </form>
        ) : null}
      </Panel>

      {isSeries ? (
        <Panel id="seasons" title={t("titles.seasons")}>
          {(seasons.data ?? []).map((s) => (
            <div key={s.id} className="grid gap-2 rounded-md border border-border p-3">
              <h3 className="font-medium">{t("titles.season", { number: s.number })}</h3>
              <ul className="grid gap-2 text-sm">
                {[...s.episodes]
                  .sort((a, b) => a.number - b.number)
                  .map((e) => (
                    <li
                      key={e.id}
                      className="grid gap-2 border-b border-border pb-2 last:border-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="min-w-0 flex-1">
                          {e.number}.{" "}
                          {e.episode_translations.find((x) => x.locale === locale)?.title ??
                            e.episode_translations[0]?.title}
                        </span>
                        <span className="text-text-2">{t(`titles.statusLabels.${e.status}`)}</span>
                        {canWrite ? (
                          <form action={setEpisodeStatusAction}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="id" value={id} />
                            <input type="hidden" name="episodeId" value={e.id} />
                            <input
                              type="hidden"
                              name="status"
                              value={e.status === "published" ? "unpublished" : "published"}
                            />
                            <SubmitButton variant="secondary">
                              {e.status === "published"
                                ? t("titles.unpublishEpisode")
                                : t("titles.publishEpisode")}
                            </SubmitButton>
                          </form>
                        ) : null}
                      </div>
                      {canWrite ? (
                        <details>
                          <summary className="inline-flex min-h-11 cursor-pointer items-center text-primary">
                            {t("titles.markers")}
                          </summary>
                          <form
                            action={saveEpisodeMarkersAction}
                            className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
                          >
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="id" value={id} />
                            <input type="hidden" name="episodeId" value={e.id} />
                            {(
                              [
                                ["introStart", e.intro_start_s],
                                ["introEnd", e.intro_end_s],
                                ["creditsStart", e.credits_start_s],
                              ] as const
                            ).map(([k, v]) => (
                              <div key={k}>
                                <Label htmlFor={`${k}-${e.id}`}>{t(`titles.${k}`)}</Label>
                                <input
                                  id={`${k}-${e.id}`}
                                  name={k}
                                  type="number"
                                  min={0}
                                  max={36000}
                                  defaultValue={v ?? ""}
                                  className={input}
                                />
                              </div>
                            ))}
                            <SubmitButton variant="secondary">{t("common.save")}</SubmitButton>
                          </form>
                        </details>
                      ) : null}
                    </li>
                  ))}
              </ul>
              {canWrite ? (
                <form
                  action={addEpisodeAction}
                  className="grid gap-2 sm:grid-cols-[6rem_1fr_auto] sm:items-end"
                >
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="seasonId" value={s.id} />
                  <div>
                    <Label htmlFor={`en-${s.id}`}>{t("titles.episodeNumber")}</Label>
                    <input
                      id={`en-${s.id}`}
                      name="number"
                      type="number"
                      min={1}
                      required
                      className={input}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`et-${s.id}`}>{t("titles.episodeTitle")}</Label>
                    <input id={`et-${s.id}`} name="title" required className={input} />
                  </div>
                  <SubmitButton variant="secondary">{t("titles.addEpisode")}</SubmitButton>
                </form>
              ) : null}
            </div>
          ))}
          {canWrite ? (
            <form action={addSeasonAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={id} />
              <SubmitButton variant="secondary">{t("titles.addSeason")}</SubmitButton>
            </form>
          ) : null}
        </Panel>
      ) : null}

      <Panel id="video" title={t("video.title")}>
        <p className="text-sm text-text-2">{t("video.uploadHelp")}</p>
        {scopes.length === 0 ? <p className="text-text-2">{t("video.none")}</p> : null}
        {scopes.map((sc) => {
          const assets = (assetsRes.data ?? []).filter((a) =>
            sc.episodeId ? a.episode_id === sc.episodeId : a.title_id === id,
          );
          const subs = (subsRes.data ?? []).filter((x) =>
            sc.episodeId ? x.episode_id === sc.episodeId : x.title_id === id,
          );
          return (
            <div key={sc.key} className="grid gap-2 rounded-md border border-border p-3">
              <h3 className="font-medium">{sc.label}</h3>
              {assets.length === 0 ? (
                <p className="text-sm text-text-2">{t("video.none")}</p>
              ) : (
                <ul className="text-sm">
                  {assets.map((a) => (
                    <li key={a.id} className="grid gap-1 border-b border-border py-2 last:border-0">
                      <span>
                        {t(`video.statusLabels.${a.status}`)} · {t("video.provider")}: {a.provider}
                        {a.provider === "mock" ? " · TEST MODE" : ""}
                        {a.duration_s
                          ? ` · ${Math.floor(a.duration_s / 60)}:${String(a.duration_s % 60).padStart(2, "0")}`
                          : ""}
                      </span>
                      {a.source_filename ? (
                        <span className="text-xs text-text-2">
                          {a.source_filename}
                          {a.size_bytes
                            ? ` · ${(Number(a.size_bytes) / 1048576).toFixed(1)} MB`
                            : ""}
                        </span>
                      ) : null}
                      {a.status === "queued" || a.status === "processing" ? (
                        <span className="text-xs text-text-2">{t("video.processingNote")}</span>
                      ) : null}
                      {a.error ? <span className="text-xs text-danger">{a.error}</span> : null}
                      {canWrite ? (
                        <span className="flex flex-wrap gap-2">
                          {a.status === "failed" && a.provider === "r2hls" ? (
                            <form action={retryAssetAction}>
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="id" value={id} />
                              <input type="hidden" name="assetId" value={a.id} />
                              <SubmitButton variant="secondary">{t("video.retry")}</SubmitButton>
                            </form>
                          ) : null}
                          <form action={deleteAssetAction}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="id" value={id} />
                            <input type="hidden" name="assetId" value={a.id} />
                            <SubmitButton variant="secondary">
                              {t("video.deleteVideo")}
                            </SubmitButton>
                          </form>
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {canWrite && assets.every((a) => a.status === "failed") ? (
                <VideoUploader
                  titleId={id}
                  {...(sc.episodeId ? { episodeId: sc.episodeId } : {})}
                />
              ) : null}
              {canWrite && !isProd && assets.length === 0 ? (
                <form action={addMockVideoAction} className="grid gap-1">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={id} />
                  {sc.episodeId ? (
                    <input type="hidden" name="episodeId" value={sc.episodeId} />
                  ) : null}
                  <div>
                    <SubmitButton variant="secondary">{t("video.addMock")}</SubmitButton>
                  </div>
                  <p className="text-xs text-text-2">{t("video.mockNote")}</p>
                </form>
              ) : null}
              <h4 className="mt-2 text-sm font-medium">{t("video.subtitles")}</h4>
              <p className="text-xs text-text-2">{t("video.subsNote")}</p>
              {subs.length === 0 ? (
                <p className="text-sm text-text-2">{t("video.subtitlesNone")}</p>
              ) : (
                <ul className="grid gap-1 text-sm">
                  {subs.map((x) => (
                    <li key={x.id} className="flex flex-wrap items-center gap-2">
                      <span>
                        {x.locale} · {t(`video.subtitleStatus.${x.status}`)}
                      </span>
                      {canTranslate && x.status !== "approved" ? (
                        <form action={reviewSubtitleAction} className="flex gap-2">
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="id" value={id} />
                          <input type="hidden" name="subId" value={x.id} />
                          <button
                            name="decision"
                            value="approved"
                            className="min-h-11 rounded-md border border-border bg-surface-2 px-3"
                          >
                            {t("video.approve")}
                          </button>
                          <button
                            name="decision"
                            value="rejected"
                            className="min-h-11 rounded-md border border-border bg-surface-2 px-3"
                          >
                            {t("video.reject")}
                          </button>
                        </form>
                      ) : null}
                      {canTranslate ? (
                        <form action={deleteSubtitleAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="id" value={id} />
                          <input type="hidden" name="subId" value={x.id} />
                          <button className="min-h-11 px-2 text-danger">
                            {t("video.deleteSubs")}
                          </button>
                        </form>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {canTranslate ? (
                <form
                  action={uploadSubtitleAction}
                  className="grid gap-2 sm:grid-cols-[12rem_1fr_auto] sm:items-end"
                >
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={id} />
                  {sc.episodeId ? (
                    <input type="hidden" name="episodeId" value={sc.episodeId} />
                  ) : null}
                  <div>
                    <Label htmlFor={`cl-${sc.key}`}>{t("video.subsLanguage")}</Label>
                    <select
                      id={`cl-${sc.key}`}
                      name="lang"
                      defaultValue={title.original_locale}
                      className={input}
                    >
                      {CAPTION_LOCALES.map((l) => (
                        <option key={l} value={l}>
                          {new Intl.DisplayNames([locale], { type: "language" }).of(l) ?? l}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label htmlFor={`cf-${sc.key}`}>{t("video.subsFile")}</Label>
                    <input
                      id={`cf-${sc.key}`}
                      name="file"
                      type="file"
                      accept=".vtt,.srt,text/vtt,application/x-subrip"
                      required
                      className={`${input} py-2`}
                    />
                  </div>
                  <SubmitButton variant="secondary">{t("video.subsUpload")}</SubmitButton>
                </form>
              ) : null}
              {canTranslate && !isProd && subs.length === 0 ? (
                <form action={addMockSubtitlesAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={id} />
                  {sc.episodeId ? (
                    <input type="hidden" name="episodeId" value={sc.episodeId} />
                  ) : null}
                  <SubmitButton variant="secondary">{t("video.addMockSubs")}</SubmitButton>
                </form>
              ) : null}
            </div>
          );
        })}
      </Panel>

      <Panel id="rights" title={t("titles.rightsSummary")}>
        {!rights.data || rights.data.length === 0 ? (
          <p className="text-sm text-text-2">{t("titles.noRights")}</p>
        ) : (
          <ul className="grid gap-2">
            {rights.data.map((r) => (
              <li key={r.id} className="grid gap-2 rounded-md border border-border p-3 text-sm">
                <p>
                  <strong>{r.holder}</strong> — {t(`rights.statusLabels.${r.status}`)}
                  {r.evidence_path ? ` · ${t("rights.evidenceOnFile")}` : ""}
                </p>
                <p className="text-text-2">
                  {fmtDate(locale, r.starts_at)} → {fmtDate(locale, r.ends_at)}
                </p>
                {canRights && r.status === "pending" ? (
                  <div className="flex gap-2">
                    {(["approved", "blocked"] as const).map((d) => (
                      <form key={d} action={reviewRightsAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="rightsId" value={r.id} />
                        <input type="hidden" name="decision" value={d} />
                        <input type="hidden" name="back" value={`/titles/${id}`} />
                        <SubmitButton variant="secondary">
                          {t(d === "approved" ? "rights.approve" : "rights.block")}
                        </SubmitButton>
                      </form>
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {canRights ? (
          <form
            action={addRightsAction}
            encType="multipart/form-data"
            className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2"
          >
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={id} />
            <div>
              <Label htmlFor="holder">{t("rights.holder")}</Label>
              <input id="holder" name="holder" required className={input} />
            </div>
            <div>
              <Label htmlFor="contractRef">{t("rights.contractRef")}</Label>
              <input id="contractRef" name="contractRef" className={input} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="evidence">{t("rights.evidence")}</Label>
              <input
                id="evidence"
                name="evidence"
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                aria-describedby="evidence-hint"
                className={input}
              />
              <p id="evidence-hint" className="mt-1 text-sm text-text-2">
                {t("rights.evidenceHint")}
              </p>
            </div>
            <fieldset className="grid gap-1 sm:col-span-2">
              <legend className="sr-only">{t("rights.title")}</legend>
              <div className="flex flex-wrap gap-x-5">
                {(
                  [
                    ["allowStream", true],
                    ["allowDownload", false],
                    ["allowTrailer", true],
                    ["allowAudioOnly", false],
                    ["allowKids", false],
                  ] as const
                ).map(([name, dflt]) => (
                  <label key={name} className={checkRow}>
                    <input type="checkbox" name={name} defaultChecked={dflt} className="size-5" />
                    {t(`rights.${name}`)}
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <Label htmlFor="territoriesMode">{t("rights.territoriesMode")}</Label>
              <select id="territoriesMode" name="territoriesMode" className={input}>
                <option value="worldwide_except">{t("rights.modes.worldwide_except")}</option>
                <option value="allow_list">{t("rights.modes.allow_list")}</option>
              </select>
            </div>
            <div>
              <Label htmlFor="territories">{t("rights.territories")}</Label>
              <input id="territories" name="territories" className={input} />
            </div>
            <div>
              <Label htmlFor="startsAt">{t("rights.startsAt")}</Label>
              <input id="startsAt" name="startsAt" type="datetime-local" className={input} />
            </div>
            <div>
              <Label htmlFor="endsAt">{t("rights.endsAt")}</Label>
              <input id="endsAt" name="endsAt" type="datetime-local" className={input} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="notes">{t("rights.notes")}</Label>
              <input id="notes" name="notes" className={input} />
            </div>
            <div className="sm:col-span-2">
              <SubmitButton variant="secondary">{t("rights.add")}</SubmitButton>
            </div>
          </form>
        ) : null}
      </Panel>
    </div>
  );
}
