import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { LiveChat } from "@/components/LiveChat";
import { LivePlayer } from "@/components/LivePlayer";
import { SubmitButton } from "@/components/forms";
import { Link } from "@/i18n/navigation";
import { toggleLiveReminderAction } from "@/lib/actions/social";
import { getLiveEvent, liveEnabled } from "@/lib/live";
import { pageMetadata } from "@/lib/seo";
import { getActiveProfile, getSession } from "@/lib/session";
import { publicClient } from "@/lib/supabase";
import { userClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const e = (await liveEnabled()) ? await getLiveEvent(slug) : null;
  return pageMetadata({ locale, path: `/live/${slug}`, title: e?.title ?? "Live" });
}

export default async function LiveEventPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!(await liveEnabled())) notFound();
  const e = await getLiveEvent(slug);
  if (!e) notFound();
  const t = await getTranslations({ locale, namespace: "Live" });
  const fmt = await getFormatter({ locale });
  const [session, profile] = await Promise.all([getSession(), getActiveProfile()]);
  const kids = profile?.isKids ?? false;
  let reminded = false;
  if (session) {
    const db = await userClient();
    const { data } = (await db
      ?.from("live_event_reminders")
      .select("event_id")
      .eq("event_id", e.id)
      .eq("account_id", session.userId)
      .maybeSingle()) ?? { data: null };
    reminded = Boolean(data);
  }
  let replaySlug: string | null = null;
  if (e.status === "ended" && e.replayTitleId) {
    const { data } = (await publicClient()
      ?.from("titles")
      .select("slug")
      .eq("id", e.replayTitleId)
      .maybeSingle()) ?? { data: null };
    replaySlug = data?.slug ?? null;
  }
  const errors: Record<string, string> = {};
  for (const k of [
    "generic",
    "NETWORK",
    "UNAUTHENTICATED",
    "NO_PROFILE",
    "REQUIRES_PLAN",
    "STREAM_LIMIT_REACHED",
    "KIDS_PROFILE",
    "AGE_RESTRICTED",
    "NOT_LIVE",
    "NO_STREAM",
    "UNSUPPORTED",
    "ACCOUNT_SUSPENDED",
  ])
    errors[k] = t(`errors.${k}`);
  return (
    <div className="grid max-w-4xl gap-5">
      <h1 className="text-fluid-xl font-semibold">{e.title}</h1>
      <p className="text-text-2">
        {fmt.dateTime(new Date(e.startsAt), { dateStyle: "full", timeStyle: "short" })} ·{" "}
        {e.requirement === "free" ? t("free") : t("plan")}
        {e.isDemo ? ` · ${t("demo")}` : ""}
      </p>
      {e.description ? <p>{e.description}</p> : null}
      {kids ? (
        <p className="rounded-lg border border-border bg-surface p-6">{t("kidsNone")}</p>
      ) : !session ? (
        <p className="rounded-lg border border-border bg-surface p-6">
          <Link href={`/sign-in?next=/live/${slug}`} className="underline">
            {t("signIn")}
          </Link>
        </p>
      ) : e.status === "live" ? (
        <>
          <LivePlayer
            slug={slug}
            labels={{
              loading: t("loading"),
              live: t("liveBadge"),
              testMode: t("testMode"),
              ended: t("endedMessage"),
              retry: t("retry"),
              region: t("player"),
              errors,
            }}
          />
          {e.chatEnabled ? (
            <LiveChat
              slug={slug}
              labels={{
                title: t("chat.title"),
                empty: t("chat.empty"),
                placeholder: t("chat.placeholder"),
                send: t("chat.send"),
                offline: t("chat.offline"),
                waiting: t("chat.waiting"),
                rules: t("chat.rules"),
                you: t("chat.you"),
                errors: {
                  LINKS_NOT_ALLOWED: t("chat.errors.LINKS_NOT_ALLOWED"),
                  CHAT_BANNED: t("chat.errors.CHAT_BANNED"),
                  RATE_LIMITED: t("chat.errors.RATE_LIMITED"),
                  generic: t("chat.errors.generic"),
                },
              }}
            />
          ) : null}
        </>
      ) : e.status === "scheduled" ? (
        <div className="grid gap-3 rounded-lg border border-border bg-surface p-6">
          <p>{t("notStarted")}</p>
          <form action={toggleLiveReminderAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="intent" value={reminded ? "off" : "on"} />
            <SubmitButton variant="secondary">
              {reminded ? t("reminderOff") : t("reminderOn")}
            </SubmitButton>
          </form>
        </div>
      ) : (
        <div className="grid gap-2 rounded-lg border border-border bg-surface p-6">
          <p>{t("endedMessage")}</p>
          {replaySlug ? (
            <Link href={`/title/${replaySlug}`} className="underline">
              {t("watchReplay")}
            </Link>
          ) : null}
        </div>
      )}
    </div>
  );
}
