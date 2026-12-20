import "server-only";
import { AGE_RATINGS, TOKEN_TTL_S, countActiveStreams, signPlaybackToken } from "@shomer/core";
import { getEnv } from "@/env";
import { playbackSecret } from "./playback";
import type { ViewerProfile } from "./session";
import { adminClient } from "./supabase-server";
import { publicClient } from "./supabase";

export async function liveEnabled(): Promise<boolean> {
  const { data } = (await publicClient()
    ?.from("app_config")
    .select("value")
    .eq("key", "features.live_events")
    .maybeSingle()) ?? { data: null };
  return data?.value === true;
}

export interface LiveCard {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  status: "scheduled" | "live" | "ended";
  requirement: "free" | "plan";
  replayTitleId: string | null;
  isDemo: boolean;
}

export async function listLiveEvents(): Promise<LiveCard[]> {
  const db = publicClient();
  if (!db) return [];
  const { data } = await db
    .from("live_events")
    .select(
      "id,slug,title,description,starts_at,ends_at,status,requirement,replay_title_id,is_demo",
    )
    .in("status", ["scheduled", "live", "ended"])
    .order("starts_at", { ascending: false })
    .limit(60);
  return (data ?? []).map((e) => ({
    id: e.id,
    slug: e.slug,
    title: e.title,
    description: e.description,
    startsAt: e.starts_at,
    endsAt: e.ends_at,
    status: e.status as LiveCard["status"],
    requirement: e.requirement as LiveCard["requirement"],
    replayTitleId: e.replay_title_id,
    isDemo: e.is_demo,
  }));
}

export async function getLiveEvent(
  slug: string,
): Promise<(LiveCard & { ageRating: string; chatEnabled: boolean }) | null> {
  const db = publicClient();
  if (!db) return null;
  const { data: e } = await db
    .from("live_events")
    .select(
      "id,slug,title,description,starts_at,ends_at,status,requirement,replay_title_id,is_demo,age_rating,chat_enabled",
    )
    .eq("slug", slug)
    .in("status", ["scheduled", "live", "ended"])
    .maybeSingle();
  if (!e) return null;
  return {
    id: e.id,
    slug: e.slug,
    title: e.title,
    description: e.description,
    startsAt: e.starts_at,
    endsAt: e.ends_at,
    status: e.status as LiveCard["status"],
    requirement: e.requirement as LiveCard["requirement"],
    replayTitleId: e.replay_title_id,
    isDemo: e.is_demo,
    ageRating: e.age_rating,
    chatEnabled: e.chat_enabled,
  };
}

export type LiveStart =
  | { ok: true; sessionId: string; manifestUrl: string; testMode: boolean; expiresInS: number }
  | { ok: false; status: number; code: string };

/** The server decides who may watch a live event: status, kids, age, plan, and the shared stream limit. */
export async function startLiveSession(input: {
  accountId: string;
  suspended: boolean;
  profile: ViewerProfile;
  slug: string;
}): Promise<LiveStart> {
  const db = adminClient();
  const secret = playbackSecret();
  if (!db || !secret) return { ok: false, status: 503, code: "UNCONFIGURED" };
  const env = getEnv();
  const now = new Date();
  if (!(await liveEnabled())) return { ok: false, status: 404, code: "NOT_FOUND" };
  const { data: ev } = await db
    .from("live_events")
    .select("id,status,requirement,age_rating,live_event_streams(provider,playback_url)")
    .eq("slug", input.slug)
    .maybeSingle();
  if (!ev || ev.status === "cancelled") return { ok: false, status: 404, code: "NOT_FOUND" };
  if (ev.status !== "live") return { ok: false, status: 409, code: "NOT_LIVE" };
  if (input.suspended) return { ok: false, status: 403, code: "ACCOUNT_SUSPENDED" };
  // Kids profiles never join live events (no moderation of live content).
  if (input.profile.isKids) return { ok: false, status: 403, code: "KIDS_PROFILE" };
  const order = AGE_RATINGS as readonly string[];
  if (order.indexOf(ev.age_rating) > order.indexOf(input.profile.maxAgeRating))
    return { ok: false, status: 403, code: "AGE_RESTRICTED" };

  const { data: sub } = await db
    .from("subscriptions")
    .select("plan_id,plans(max_streams)")
    .eq("account_id", input.accountId)
    .in("status", ["active", "grace"])
    .gt("current_period_end", now.toISOString())
    .order("current_period_end", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (ev.requirement === "plan" && !sub) return { ok: false, status: 402, code: "REQUIRES_PLAN" };

  // Live and on-demand viewing share the same concurrent-stream allowance.
  const [{ data: vod }, { data: live }] = await Promise.all([
    db
      .from("playback_sessions")
      .select("id,last_heartbeat_at")
      .eq("account_id", input.accountId)
      .is("ended_at", null),
    db
      .from("live_sessions")
      .select("id,last_heartbeat_at")
      .eq("account_id", input.accountId)
      .is("ended_at", null),
  ]);
  const active = countActiveStreams(
    [...(vod ?? []), ...(live ?? [])].map((s) => ({
      id: s.id,
      endedAt: null,
      lastHeartbeatAt: new Date(s.last_heartbeat_at),
    })),
    now,
  );
  if (active >= (sub?.plans?.max_streams ?? 1))
    return { ok: false, status: 429, code: "STREAM_LIMIT_REACHED" };

  const stream = Array.isArray(ev.live_event_streams)
    ? ev.live_event_streams[0]
    : ev.live_event_streams;
  if (!stream) return { ok: false, status: 404, code: "NO_STREAM" };
  const mock = stream.playback_url === "mock";
  if (mock && env.APP_ENV === "production") return { ok: false, status: 404, code: "NO_STREAM" };

  const { data: session, error } = await db
    .from("live_sessions")
    .insert({ event_id: ev.id, account_id: input.accountId, profile_id: input.profile.id })
    .select("id")
    .single();
  if (error || !session) return { ok: false, status: 500, code: "UNCONFIGURED" };

  let manifestUrl = stream.playback_url;
  if (mock) {
    const token = await signPlaybackToken(
      {
        sid: session.id,
        aid: ev.id,
        exp: Math.floor(now.getTime() / 1000) + TOKEN_TTL_S,
        maxh: 480,
      },
      secret,
    );
    manifestUrl = `/api/live/media/${token}/master.m3u8`;
  }
  return { ok: true, sessionId: session.id, manifestUrl, testMode: mock, expiresInS: TOKEN_TTL_S };
}

/** Queues one in-app (and, with push set up, browser) notification per reminder when an event starts within 15 minutes. */
export async function queueLiveReminders(): Promise<number> {
  const db = adminClient();
  if (!db) return 0;
  const soon = new Date(Date.now() + 15 * 60_000).toISOString();
  const { data: evs } = await db
    .from("live_events")
    .select("id")
    .in("status", ["scheduled", "live"])
    .lte("starts_at", soon)
    .gt("starts_at", new Date(Date.now() - 3_600_000).toISOString());
  let n = 0;
  for (const ev of evs ?? []) {
    const { data: rem } = await db
      .from("live_event_reminders")
      .select("account_id")
      .eq("event_id", ev.id)
      .is("notified_at", null);
    for (const r of rem ?? []) {
      const { error } = await db.from("notifications").insert({
        account_id: r.account_id,
        category: "account",
        payload: { key: "liveSoon", eventId: ev.id },
        dedupe_key: `live:${ev.id}`,
      });
      if (error && !/duplicate/i.test(error.message)) continue;
      await db
        .from("live_event_reminders")
        .update({ notified_at: new Date().toISOString() })
        .eq("event_id", ev.id)
        .eq("account_id", r.account_id);
      n += 1;
    }
  }
  return n;
}
