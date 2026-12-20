import { getTranslations, setRequestLocale } from "next-intl/server";
import { first, Flash, fmtDate, input, Label, td, th } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import {
  banChatAuthorAction,
  createLiveEventAction,
  moderateChatAction,
  setLiveChatAction,
  saveLiveStreamAction,
  setLiveReplayAction,
  setLiveStatusAction,
} from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
const AGES = ["all", "7", "10", "13", "16"];

export default async function LiveAdmin({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "content_admin"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const [{ data: events }, { data: streams }, { data: flag }, { data: chat }] = await Promise.all([
    db
      .from("live_events")
      .select("*, titles:replay_title_id(slug)")
      .order("starts_at", { ascending: false })
      .limit(100),
    db.from("live_event_streams").select("event_id,provider"),
    db.from("app_config").select("value").eq("key", "features.live_events").maybeSingle(),
    db
      .from("live_chat_messages")
      .select("id,event_id,display_name,body,created_at")
      .is("hidden_at", null)
      .order("created_at", { ascending: false })
      .limit(300),
  ]);
  const hasStream = new Map((streams ?? []).map((s) => [s.event_id, s.provider]));
  return (
    <div className="grid max-w-5xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("nav.live")}</h1>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      {flag?.value !== true ? (
        <p className="rounded-md border border-border bg-surface p-3 text-sm">
          {t("live.flagOff")}
        </p>
      ) : null}
      <form
        action={createLiveEventAction}
        className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2"
      >
        <h2 className="text-fluid-base font-semibold sm:col-span-2">{t("live.new")}</h2>
        <input type="hidden" name="locale" value={locale} />
        <div>
          <Label htmlFor="lt">{t("common.title")}</Label>
          <input id="lt" name="title" required maxLength={200} className={input} />
        </div>
        <div>
          <Label htmlFor="ls">{t("common.slug")}</Label>
          <input id="ls" name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" className={input} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="ld">{t("live.description")}</Label>
          <textarea id="ld" name="description" maxLength={4000} rows={3} className={input} />
        </div>
        <div>
          <Label htmlFor="la">{t("live.startsAt")}</Label>
          <input id="la" name="startsAt" type="datetime-local" required className={input} />
        </div>
        <div>
          <Label htmlFor="le">{t("live.endsAt")}</Label>
          <input id="le" name="endsAt" type="datetime-local" className={input} />
        </div>
        <div>
          <Label htmlFor="lr">{t("live.requirement")}</Label>
          <select id="lr" name="requirement" className={input}>
            <option value="free">{t("live.free")}</option>
            <option value="plan">{t("live.plan")}</option>
          </select>
        </div>
        <div>
          <Label htmlFor="lg">{t("live.age")}</Label>
          <select id="lg" name="ageRating" className={input} defaultValue="all">
            {AGES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="lh">{t("live.rightsHolder")}</Label>
          <input id="lh" name="rightsHolder" maxLength={200} className={input} />
        </div>
        <div className="grid content-end gap-2">
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name="rightsConfirmed" className="size-5" />
            {t("live.rightsConfirmed")}
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name="demo" className="size-5" />
            {t("live.demo")}
          </label>
        </div>
        <div className="sm:col-span-2">
          <SubmitButton>{t("common.create")}</SubmitButton>
        </div>
      </form>

      {(events ?? []).length === 0 ? (
        <p className="text-text-2">{t("common.none")}</p>
      ) : (
        (events ?? []).map((e) => (
          <article key={e.id} className="grid gap-3 rounded-lg border border-border bg-surface p-4">
            <h2 className="font-semibold">
              {e.title}{" "}
              <span className="text-sm font-normal text-text-2">
                — {t(`live.status.${e.status}`)} · {fmtDate(locale, e.starts_at)} ·{" "}
                {e.rights_confirmed ? t("live.rightsOk") : t("live.rightsMissing")}
              </span>
            </h2>
            <form action={saveLiveStreamAction} className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={e.id} />
              <div>
                <Label htmlFor={`u-${e.id}`}>
                  {t("live.streamUrl")}{" "}
                  {hasStream.has(e.id)
                    ? `(${t("live.streamSet")})`
                    : `(${t("live.streamMissing")})`}
                </Label>
                <input
                  id={`u-${e.id}`}
                  name="url"
                  required
                  placeholder="https://…"
                  className={input}
                />
              </div>
              <div className="self-end">
                <SubmitButton variant="secondary">{t("common.save")}</SubmitButton>
              </div>
            </form>
            <form action={setLiveReplayAction} className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={e.id} />
              <div>
                <Label htmlFor={`r-${e.id}`}>{t("live.replaySlug")}</Label>
                <input
                  id={`r-${e.id}`}
                  name="slug"
                  defaultValue={(e.titles as { slug: string } | null)?.slug ?? ""}
                  className={input}
                />
              </div>
              <div className="self-end">
                <SubmitButton variant="secondary">{t("common.save")}</SubmitButton>
              </div>
            </form>
            <div className="grid gap-2 rounded-md border border-border p-3">
              <form action={setLiveChatAction} className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={e.id} />
                <input type="hidden" name="on" value={e.chat_enabled ? "0" : "1"} />
                <span className="text-sm">
                  {t("live.chat")}: {e.chat_enabled ? t("live.chatOn") : t("live.chatOff")}
                </span>
                <SubmitButton variant="secondary">
                  {e.chat_enabled ? t("live.chatDisable") : t("live.chatEnable")}
                </SubmitButton>
              </form>
              {(chat ?? [])
                .filter((m) => m.event_id === e.id)
                .slice(0, 10)
                .map((m) => (
                  <form
                    key={m.id}
                    action={moderateChatAction}
                    className="flex flex-wrap items-center gap-2 text-sm"
                  >
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={m.id} />
                    <span className="min-w-0 flex-1 break-words">
                      <strong>{m.display_name}</strong>: {m.body}
                    </span>
                    <SubmitButton variant="secondary">{t("live.chatHide")}</SubmitButton>
                    <SubmitButton variant="danger" formAction={banChatAuthorAction}>
                      {t("live.chatHideBan")}
                    </SubmitButton>
                  </form>
                ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {(["scheduled", "live", "ended", "cancelled"] as const)
                .filter((s) => s !== e.status)
                .map((s) => (
                  <form key={s} action={setLiveStatusAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={e.id} />
                    <input type="hidden" name="status" value={s} />
                    {s === "live" && !e.rights_confirmed ? (
                      <label className="flex min-h-11 items-center gap-2 text-sm">
                        <input type="checkbox" name="rightsConfirmed" className="size-5" />
                        {t("live.rightsConfirmed")}
                      </label>
                    ) : null}
                    <SubmitButton variant={s === "cancelled" ? "danger" : "secondary"}>
                      {t(`live.to.${s}`)}
                    </SubmitButton>
                  </form>
                ))}
            </div>
          </article>
        ))
      )}
    </div>
  );
}
