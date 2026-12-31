import "server-only";
import { createHash } from "node:crypto";
import {
  AGE_RATINGS,
  QUALITIES,
  TOKEN_TTL_S,
  countActiveStreams,
  decideAccess,
  effectiveQuality,
  maxHeight,
  resumePosition,
  signPlaybackToken,
  type AccessDecision,
  type DenyReason,
  type Quality,
  type RightsFacts,
} from "@shomer/core";
import { createDrmProvider, createVideoProvider, type DrmConfig } from "@shomer/providers";
import { getEnv } from "@/env";
import { r2 } from "@/lib/r2";
import { adminClient } from "./supabase-server";
import type { ViewerProfile } from "./session";

/** The token secret. Outside production a per-project value is derived from the service key so dev needs no extra setup. */
export function playbackSecret(): string | null {
  const env = getEnv();
  if (env.PLAYBACK_JWT_SECRET) return env.PLAYBACK_JWT_SECRET;
  if (env.APP_ENV === "production" || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return createHash("sha256")
    .update(`shomer-dev-playback:${env.SUPABASE_SERVICE_ROLE_KEY}`)
    .digest("hex");
}

export type StartResult =
  | {
      ok: true;
      sessionId: string;
      manifestUrl: string;
      /** True when the original uploaded file plays as is (not an HLS playlist). */
      direct: boolean;
      baseUrl: string;
      testMode: boolean;
      audioOnly: boolean;
      maxQuality: Quality;
      watermark: boolean;
      resumeAt: number;
      durationS: number | null;
      subtitles: { locale: string; url: string }[];
      /** WebVTT sprite map for seek previews (absent for audio-only). */
      thumbnailsUrl: string | null;
      expiresInS: number;
      markers: { introStart: number | null; introEnd: number | null; creditsStart: number | null };
      /** Present only for DRM titles. `testMode` configs protect nothing and must be labelled in the UI. */
      drm: DrmConfig | null;
    }
  | {
      ok: false;
      status: number;
      code:
        | DenyReason
        | "NOT_FOUND"
        | "NO_VIDEO"
        | "UNCONFIGURED"
        | "DRM_UNAVAILABLE"
        | "DRM_NO_OFFLINE"
        | "SCREEN_TIME_LIMIT";
    };

const DENY_STATUS: Partial<Record<DenyReason, number>> = {
  REQUIRES_PLAN: 402,
  REQUIRES_RENTAL: 402,
  REQUIRES_PURCHASE: 402,
  STREAM_LIMIT_REACHED: 429,
};

export type DownloadGrant =
  | {
      ok: true;
      titleId: string;
      episodeId: string | null;
      licenceTtlHours: number;
      /** "save" only: storage key of the original file to hand to the browser. */
      saveKey?: string;
      durationS: number | null;
    }
  | { ok: false; status: number; code: string };

type StartInput = {
  accountId: string;
  suspended: boolean;
  profile: ViewerProfile;
  deviceId: string | null;
  slug: string;
  episodeId: string | null;
  country: string;
  action?: "stream" | "download" | "audio_only" | "save";
  /** Music audio-only mode: needs rights.allow_audio_only and an audio_only (or, in TEST MODE, the mock) asset. */
  audioOnly?: boolean;
  /** A licence being renewed does not count against its own limit. */
  excludeLicenceId?: string;
};

export async function startPlayback(input: StartInput): Promise<StartResult> {
  return (await run({
    ...input,
    action: input.audioOnly ? "audio_only" : "stream",
  })) as StartResult;
}

/** Same rights/plan/territory decision as streaming, for an offline download (device + per-account/device limits apply). */
/** Can this viewer save the original file to their device? (Same access rules as watching, plus the rights' download permission.) */
export async function authorizeSave(input: StartInput): Promise<DownloadGrant> {
  return (await run({ ...input, action: "save" })) as DownloadGrant;
}

export async function authorizeDownload(input: StartInput): Promise<DownloadGrant> {
  const r = await run({ ...input, action: "download" });
  return "licenceTtlHours" in r ? r : (r as DownloadGrant);
}

/** Where uploaded caption files live in the private bucket. */
export const CAPTION_PREFIX = "captions/";

/** Default when a title has no rights record: open to everyone, forever. */
const OPEN_RIGHTS = {
  status: "approved" as const,
  starts_at: "1970-01-01T00:00:00Z",
  ends_at: null,
  allow_stream: true,
  allow_download: true,
  allow_trailer: true,
  allow_audio_only: true,
  allow_kids: true,
  territories_mode: "deny_list",
  territories: [] as string[],
};

type RightsRow = Omit<typeof OPEN_RIGHTS, "status" | "ends_at"> & {
  status: RightsFacts["status"];
  ends_at: string | null;
};

/** The rights rows that count: without an approved or blocked record nothing restricts the title. */
export function applicableRights<T extends { status: string }>(rows: T[]) {
  return rows.some((r) => r.status === "approved" || r.status === "blocked") ? rows : [OPEN_RIGHTS];
}

export const toRightsFacts = (r: RightsRow): RightsFacts => ({
  status: r.status,
  startsAt: new Date(r.starts_at),
  endsAt: r.ends_at ? new Date(r.ends_at) : null,
  allowStream: r.allow_stream,
  allowDownload: r.allow_download,
  allowTrailer: r.allow_trailer,
  allowAudioOnly: r.allow_audio_only,
  allowKids: r.allow_kids,
  territoriesMode: r.territories_mode as RightsFacts["territoriesMode"],
  territories: r.territories,
});

async function run(input: StartInput): Promise<StartResult | DownloadGrant> {
  const db = adminClient();
  const secret = playbackSecret();
  if (!db || !secret) return { ok: false, status: 503, code: "UNCONFIGURED" };
  const env = getEnv();
  const now = new Date();

  const { data: title } = await db
    .from("titles")
    .select(
      "id,type,status,drm_required,available_from,available_until,age_rating,is_kids_safe,kids_review_status,is_free,access_rules(requirement,plan_ids,rental_hours),rights_records(status,starts_at,ends_at,allow_stream,allow_download,allow_trailer,allow_audio_only,allow_kids,territories_mode,territories)",
    )
    .eq("slug", input.slug)
    .is("deleted_at", null)
    .maybeSingle();
  if (!title) return { ok: false, status: 404, code: "NOT_FOUND" };

  let episode: {
    id: string;
    status: string;
    intro_start_s: number | null;
    intro_end_s: number | null;
    credits_start_s: number | null;
    duration_s: number | null;
  } | null = null;
  if (input.episodeId) {
    const { data: ep } = await db
      .from("episodes")
      .select(
        "id,status,intro_start_s,intro_end_s,credits_start_s,duration_s,series_seasons!inner(series_title_id)",
      )
      .eq("id", input.episodeId)
      .maybeSingle();
    if (!ep || ep.series_seasons.series_title_id !== title.id || ep.status !== "published") {
      return { ok: false, status: 404, code: "NOT_FOUND" };
    }
    episode = ep;
  }

  // Subscription + plan limits (free viewers get the default plan limits).
  const { data: sub } = await db
    .from("subscriptions")
    .select("plan_id,status,current_period_end,plans(max_streams,max_quality,max_downloads)")
    .eq("account_id", input.accountId)
    .in("status", ["active", "grace"])
    .gt("current_period_end", now.toISOString())
    .order("current_period_end", { ascending: false })
    .limit(1)
    .maybeSingle();
  const planMax = (QUALITIES as readonly string[]).includes(sub?.plans?.max_quality ?? "")
    ? (sub!.plans!.max_quality as Quality)
    : ("480p" as Quality);

  const [{ data: rental }, { data: purchase }] = await Promise.all([
    db
      .from("rentals")
      .select("id,first_played_at")
      .eq("account_id", input.accountId)
      .eq("title_id", title.id)
      .gt("expires_at", now.toISOString())
      .order("expires_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("purchases")
      .select("id")
      .eq("account_id", input.accountId)
      .eq("title_id", title.id)
      .maybeSingle(),
  ]);

  const { data: sessions } = await db
    .from("playback_sessions")
    .select("id,ended_at,last_heartbeat_at")
    .eq("account_id", input.accountId)
    .is("ended_at", null);
  const activeStreams = countActiveStreams(
    (sessions ?? []).map((s) => ({
      id: s.id,
      endedAt: null,
      lastHeartbeatAt: new Date(s.last_heartbeat_at),
    })),
    now,
  );

  // Live licences count against the plan (expired ones are ignored even if not yet swept).
  const { data: licences } = await db
    .from("download_licences")
    .select("id,device_id")
    .eq("account_id", input.accountId)
    .eq("status", "active")
    .gt("expires_at", now.toISOString());
  const counted = (licences ?? []).filter((l) => l.id !== input.excludeLicenceId);
  const downloadsOnAccount = counted.length;
  const downloadsOnDevice = counted.filter((l) => l.device_id === input.deviceId).length;

  const rightsRows = applicableRights(title.rights_records);
  const decision: AccessDecision = decideAccess({
    // Saving a file to the device follows the same access rules as watching (no stream-count limit, no plan download quota).
    action:
      input.action === "audio_only"
        ? "audio_only"
        : input.action === "save"
          ? "stream"
          : (input.action ?? "stream"),
    now,
    country: input.country,
    title: {
      status: title.status,
      availableFrom: title.available_from ? new Date(title.available_from) : null,
      availableUntil: title.available_until ? new Date(title.available_until) : null,
      ageRating: (AGE_RATINGS as readonly string[]).includes(title.age_rating)
        ? title.age_rating
        : "16",
      isKidsSafe: title.is_kids_safe,
      kidsReviewApproved: title.kids_review_status === "approved",
      requirement: title.access_rules?.requirement ?? (title.is_free ? "free" : "plan"),
      planIds: title.access_rules?.plan_ids ?? [],
      // No approved or blocked rights record = nothing restricts the title: stream/download worldwide. Any record added later still applies.
      rights: rightsRows.map(toRightsFacts),
    },
    viewer: {
      accountActive: !input.suspended,
      profile: { isKids: input.profile.isKids, maxAgeRating: input.profile.maxAgeRating },
      subscription: sub
        ? { planId: sub.plan_id, status: sub.status === "grace" ? "grace" : "active" }
        : null,
      hasActiveRental: rental !== null,
      hasPurchase: purchase !== null,
      deviceRegistered: input.deviceId !== null,
    },
    usage: {
      activeStreams: input.action === "save" ? 0 : activeStreams,
      downloadsOnAccount,
      downloadsOnDevice,
    },
    planLimits: {
      maxStreams: sub?.plans?.max_streams ?? 1,
      maxDownloads: sub?.plans?.max_downloads ?? 0,
      maxDownloadsPerDevice: sub?.plans?.max_downloads ?? 0,
      maxQuality: planMax,
    },
  });
  if (!decision.allowed) {
    return { ok: false, status: DENY_STATUS[decision.reason] ?? 403, code: decision.reason };
  }

  // Kids screen-time limit (set by the guardian): enforced here, never on the client.
  if (input.profile.isKids && input.action !== "download") {
    const { data: lim } = await db
      .from("viewer_profiles")
      .select("daily_limit_min")
      .eq("id", input.profile.id)
      .maybeSingle();
    if (lim?.daily_limit_min != null) {
      const { data: used } = await db.rpc("profile_screen_seconds", {
        p_profile: input.profile.id,
      });
      if ((used ?? 0) >= lim.daily_limit_min * 60)
        return { ok: false, status: 403, code: "SCREEN_TIME_LIMIT" };
    }
  }

  // Protected titles: no offline copies (offline DRM licences are not implemented) and never served without a DRM provider in production.
  if (title.drm_required && input.action === "download")
    return { ok: false, status: 403, code: "DRM_NO_OFFLINE" };
  const drmProvider = title.drm_required
    ? createDrmProvider({
        appEnv: env.APP_ENV,
        secret: env.DRM_TOKEN_SECRET,
        widevineUrl: env.DRM_WIDEVINE_LICENSE_URL,
        playreadyUrl: env.DRM_PLAYREADY_LICENSE_URL,
        fairplayUrl: env.DRM_FAIRPLAY_LICENSE_URL,
        fairplayCertUrl: env.DRM_FAIRPLAY_CERT_URL,
      })
    : null;
  if (title.drm_required && !drmProvider)
    return { ok: false, status: 503, code: "DRM_UNAVAILABLE" };

  if (input.action === "save") {
    if (title.drm_required) return { ok: false, status: 403, code: "DRM_NO_OFFLINE" };
    const allowed = rightsRows.some(
      (r) =>
        r.status === "approved" &&
        r.allow_download &&
        new Date(r.starts_at) <= now &&
        (!r.ends_at || new Date(r.ends_at) > now) &&
        (!input.profile.isKids || r.allow_kids),
    );
    if (!allowed) return { ok: false, status: 403, code: "RIGHTS_FORBID_ACTION" };
    const q = db
      .from("video_assets")
      .select("r2_prefix")
      .eq("kind", "main")
      .eq("status", "ready")
      .eq("delivery", "direct")
      .not("r2_prefix", "is", null)
      .limit(1);
    const { data: file } = await (
      episode ? q.eq("episode_id", episode.id) : q.eq("title_id", title.id)
    ).maybeSingle();
    if (!file?.r2_prefix) return { ok: false, status: 404, code: "NO_OFFLINE_FILE" };
    return {
      ok: true,
      titleId: title.id,
      episodeId: episode?.id ?? null,
      licenceTtlHours: 0,
      durationS: null,
      saveKey: file.r2_prefix,
    };
  }

  if (input.action === "download") {
    return {
      ok: true,
      titleId: title.id,
      episodeId: episode?.id ?? null,
      licenceTtlHours: decision.licenceTtlHours ?? 720,
      durationS: episode?.duration_s ?? null,
    };
  }

  const wantKind = input.audioOnly ? "audio_only" : "main";
  const findAsset = async (kind: string) => {
    const q = db
      .from("video_assets")
      .select("id,provider,r2_prefix,duration_s,delivery")
      .eq("kind", kind as "main")
      .eq("status", "ready")
      .limit(1);
    return (
      await (episode ? q.eq("episode_id", episode.id) : q.eq("title_id", title.id)).maybeSingle()
    ).data;
  };
  let asset = await findAsset(wantKind);
  // TEST MODE only: a mock main asset stands in for its audio-only rendition (the bundled clip has one).
  if (!asset && input.audioOnly && env.APP_ENV !== "production") {
    const main = await findAsset("main");
    if (main?.provider === "mock") asset = main;
  }
  // Mock (test-pattern) assets are never served in production, whatever the database says.
  if (!asset || (asset.provider === "mock" && env.APP_ENV === "production")) {
    return { ok: false, status: 404, code: "NO_VIDEO" };
  }

  // The rental clock (48 h by default) starts at first play, not at purchase.
  if (rental && !purchase && rental.first_played_at === null) {
    const hours = title.access_rules?.rental_hours ?? 48;
    await db
      .from("rentals")
      .update({
        first_played_at: now.toISOString(),
        expires_at: new Date(now.getTime() + hours * 3_600_000).toISOString(),
      })
      .eq("id", rental.id);
  }

  // The new session is inserted by the server only (RLS denies clients).
  const { data: session, error } = await db
    .from("playback_sessions")
    .insert({
      account_id: input.accountId,
      profile_id: input.profile.id,
      device_id: input.deviceId,
      title_id: title.id,
      episode_id: episode?.id ?? null,
    })
    .select("id")
    .single();
  if (error || !session) return { ok: false, status: 500, code: "UNCONFIGURED" };

  const quality = effectiveQuality(decision.maxQuality, input.profile.dataSaver, QUALITIES, "360p");
  const token = await signPlaybackToken(
    {
      sid: session.id,
      aid: asset.id,
      exp: Math.floor(now.getTime() / 1000) + TOKEN_TTL_S,
      maxh: maxHeight(quality),
    },
    secret,
  );
  const exp = Math.floor(now.getTime() / 1000) + TOKEN_TTL_S;
  const drm = drmProvider
    ? drmProvider.configFor({ sessionId: session.id, assetId: asset.id, expiresAt: exp })
    : null;
  const provider = createVideoProvider({
    provider: asset.provider === "mock" ? "mock" : env.VIDEO_PROVIDER,
    workerUrl: env.MEDIA_WORKER_URL,
  });
  const urls = provider.urlsFor(
    {
      id: asset.id,
      provider: asset.provider,
      r2Prefix: asset.r2_prefix,
      kind: wantKind,
    },
    token,
  );

  // Uploaded originals (no conversion) play from private R2 through a signed link valid for six hours.
  const directUrl =
    asset.delivery === "direct" && asset.r2_prefix
      ? ((await r2()?.presignGet(asset.r2_prefix, 6 * 3600)) ?? null)
      : null;
  if (asset.delivery === "direct" && !directUrl)
    return { ok: false, status: 503, code: "UNCONFIGURED" };

  // Captions appear only once approved by a human (machine drafts are never shown to viewers).
  const { data: tracks } = await db
    .from("subtitle_tracks")
    .select("id,locale,r2_key")
    .eq("status", "approved")
    .eq(episode ? "episode_id" : "title_id", episode?.id ?? title.id);
  const progress = await db
    .from("watch_progress")
    .select("position_s,duration_s")
    .eq("profile_id", input.profile.id)
    .eq("episode_key", episode?.id ?? title.id)
    .maybeSingle();
  const durationS = asset.duration_s ?? episode?.duration_s ?? progress.data?.duration_s ?? null;

  return {
    ok: true,
    sessionId: session.id,
    manifestUrl: directUrl ?? urls.manifestUrl,
    direct: directUrl !== null,
    baseUrl: urls.baseUrl,
    testMode: provider.testMode,
    audioOnly: Boolean(input.audioOnly),
    maxQuality: quality,
    watermark: decision.watermark,
    resumeAt: progress.data
      ? resumePosition({ positionS: progress.data.position_s, durationS: progress.data.duration_s })
      : 0,
    durationS,
    subtitles: (tracks ?? []).map((t) => ({
      locale: t.locale,
      // Uploaded caption files are served by the app; converted/demo videos carry theirs next to the stream.
      url: t.r2_key?.startsWith(CAPTION_PREFIX)
        ? `/api/playback/captions/${token}/${t.id}`
        : `${urls.baseUrl}/${t.locale}.vtt`,
    })),
    // Uploaded originals have no preview sprite.
    thumbnailsUrl: input.audioOnly || directUrl ? null : `${urls.baseUrl}/thumbs/thumbs.vtt`,
    expiresInS: TOKEN_TTL_S,
    drm,
    markers: {
      introStart: episode?.intro_start_s ?? null,
      introEnd: episode?.intro_end_s ?? null,
      creditsStart: episode?.credits_start_s ?? null,
    },
  };
}
