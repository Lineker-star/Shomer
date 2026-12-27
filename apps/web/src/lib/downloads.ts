import "server-only";
import { expiryAfterFirstPlay, syncVerdict } from "@shomer/core";
import { getEnv } from "@/env";
import { authorizeDownload, authorizeSave } from "./playback";
import type { Session, ViewerProfile } from "./session";
import { adminClient } from "./supabase-server";

export const offlineFileUrl = (licenceId: string) => `/api/downloads/file/${licenceId}`;

/** The device must be one of this account's registered, non-revoked devices (decideAccess: DEVICE_NOT_REGISTERED). */
export async function ownedDevice(
  accountId: string,
  deviceId: string | null,
): Promise<string | null> {
  const db = adminClient();
  if (!db || !deviceId || !/^[0-9a-f-]{36}$/i.test(deviceId)) return null;
  const { data } = await db
    .from("devices")
    .select("id")
    .eq("id", deviceId)
    .eq("account_id", accountId)
    .is("revoked_at", null)
    .maybeSingle();
  return data?.id ?? null;
}

type Common = {
  session: Session;
  profile: ViewerProfile;
  deviceId: string | null;
  country: string;
};

/** True when an offline file can actually be served: the bundled test clip outside production, else a ready offline rendition. */
async function offlineAvailable(titleId: string, episodeId: string | null): Promise<boolean> {
  const db = adminClient();
  if (!db) return false;
  const q = db
    .from("video_assets")
    .select("id,provider")
    .eq("kind", "offline_mp4")
    .eq("status", "ready")
    .limit(1);
  const { data } = await (
    episodeId ? q.eq("episode_id", episodeId) : q.eq("title_id", titleId)
  ).maybeSingle();
  if (data) return true;
  // The transcoder writes offline.mp4 beside the main HLS files, so a ready r2hls main asset counts.
  const r2 = db
    .from("video_assets")
    .select("id")
    .eq("kind", "main")
    .eq("status", "ready")
    .eq("provider", "r2hls")
    .limit(1);
  const { data: hls } = await (
    episodeId ? r2.eq("episode_id", episodeId) : r2.eq("title_id", titleId)
  ).maybeSingle();
  if (hls) return true;
  // TEST MODE: a playable mock main asset implies the bundled offline clip.
  if (getEnv().APP_ENV === "production") return false;
  const main = db
    .from("video_assets")
    .select("id")
    .eq("kind", "main")
    .eq("status", "ready")
    .eq("provider", "mock")
    .limit(1);
  const { data: m } = await (
    episodeId ? main.eq("episode_id", episodeId) : main.eq("title_id", titleId)
  ).maybeSingle();
  return Boolean(m);
}

export type IssueResult =
  | { ok: true; licenceId: string; expiresAt: string; fileUrl: string; testMode: boolean }
  | { ok: false; status: number; code: string };

export async function issueLicence(
  c: Common & { slug: string; episodeId: string | null },
): Promise<IssueResult> {
  const db = adminClient();
  if (!db) return { ok: false, status: 503, code: "UNCONFIGURED" };
  const deviceId = await ownedDevice(c.session.userId, c.deviceId);
  const input = {
    accountId: c.session.userId,
    suspended: c.session.suspended,
    profile: c.profile,
    deviceId,
    slug: c.slug,
    episodeId: c.episodeId,
    country: c.country,
  };
  // Uploaded originals can be saved by anyone who may watch the title (same rule as the web Download button): no plan
  // download quota. Titles without such a file fall back to the plan-based offline rendition.
  const save = await authorizeSave(input);
  const direct = save.ok && Boolean(save.saveKey);
  if (!save.ok && save.code !== "NO_OFFLINE_FILE")
    return { ok: false, status: save.status, code: save.code };
  const grant = direct ? { ...save, licenceTtlHours: 720 } : await authorizeDownload(input);
  if (!grant.ok)
    return { ok: false, status: grant.status === 429 ? 429 : grant.status, code: grant.code };
  if (!deviceId) return { ok: false, status: 409, code: "DEVICE_NOT_REGISTERED" };
  if (!direct && !(await offlineAvailable(grant.titleId, grant.episodeId)))
    return { ok: false, status: 404, code: "NO_OFFLINE_FILE" };

  const now = new Date();
  const expiresAt = new Date(now.getTime() + grant.licenceTtlHours * 3_600_000).toISOString();
  // Re-downloading the same item on the same device renews its licence instead of using a second slot.
  let q = db
    .from("download_licences")
    .select("id")
    .eq("device_id", deviceId)
    .eq("title_id", grant.titleId)
    .eq("status", "active");
  q = grant.episodeId ? q.eq("episode_id", grant.episodeId) : q.is("episode_id", null);
  const { data: existing } = await q.maybeSingle();
  if (existing) {
    await db
      .from("download_licences")
      .update({ expires_at: expiresAt, last_synced_at: now.toISOString() })
      .eq("id", existing.id);
    return {
      ok: true,
      licenceId: existing.id,
      expiresAt,
      fileUrl: offlineFileUrl(existing.id),
      testMode: true,
    };
  }
  const { data, error } = await db
    .from("download_licences")
    .insert({
      account_id: c.session.userId,
      device_id: deviceId,
      title_id: grant.titleId,
      episode_id: grant.episodeId,
      expires_at: expiresAt,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, status: 500, code: "ERROR" };
  return {
    ok: true,
    licenceId: data.id,
    expiresAt,
    fileUrl: offlineFileUrl(data.id),
    testMode: true,
  };
}

export interface SyncItem {
  id: string;
  played?: boolean;
}
export interface SyncResult {
  id: string;
  status: "active" | "revoked" | "expired";
  expiresAt: string | null;
  reason?: string;
}

/** Renews or revokes the device's licences against today's rights/plan; unknown ids come back revoked so the app deletes them. */
export async function syncLicences(c: Common, items: SyncItem[]): Promise<SyncResult[]> {
  const db = adminClient();
  if (!db) return [];
  const deviceId = await ownedDevice(c.session.userId, c.deviceId);
  const now = new Date();
  const { data: rows } = await db
    .from("download_licences")
    .select("id,status,expires_at,title_id,episode_id,device_id,titles(slug)")
    .eq("account_id", c.session.userId)
    .in(
      "id",
      items.map((i) => i.id),
    );
  const byId = new Map((rows ?? []).map((r) => [r.id, r]));
  const out: SyncResult[] = [];
  for (const it of items) {
    const r = byId.get(it.id);
    if (!r || r.device_id !== deviceId) {
      out.push({ id: it.id, status: "revoked", expiresAt: null, reason: "unknown" });
      continue;
    }
    let expiresAt = new Date(r.expires_at);
    if (r.status === "active" && it.played) expiresAt = expiryAfterFirstPlay(expiresAt, now);
    const grant =
      r.status === "active" && expiresAt > now
        ? await authorizeDownload({
            accountId: c.session.userId,
            suspended: c.session.suspended,
            profile: c.profile,
            deviceId,
            slug: r.titles?.slug ?? "",
            episodeId: r.episode_id,
            country: c.country,
            excludeLicenceId: r.id,
          })
        : null;
    const verdict = syncVerdict(
      { status: r.status as "active" | "revoked" | "expired", expiresAt },
      grant?.ok
        ? { ok: true, ttlHours: grant.licenceTtlHours }
        : { ok: false, reason: grant && !grant.ok ? grant.code : "expired" },
      now,
    );
    if (verdict.keep) {
      await db
        .from("download_licences")
        .update({ expires_at: verdict.expiresAt.toISOString(), last_synced_at: now.toISOString() })
        .eq("id", r.id);
      out.push({ id: r.id, status: "active", expiresAt: verdict.expiresAt.toISOString() });
    } else {
      if (r.status === "active")
        await db
          .from("download_licences")
          .update({
            status: verdict.status,
            revoked_reason: verdict.reason,
            last_synced_at: now.toISOString(),
          })
          .eq("id", r.id);
      out.push({ id: r.id, status: verdict.status, expiresAt: null, reason: verdict.reason });
    }
  }
  return out;
}
