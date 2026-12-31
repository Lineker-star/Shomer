import "server-only";
import { AGE_RATINGS, decideAccess, type DenyReason } from "@shomer/core";
import { applicableRights, toRightsFacts } from "./playback";
import type { ViewerProfile } from "./session";
import { adminClient } from "./supabase-server";

export type TrailerResult =
  | { ok: true; key: string }
  | { ok: false; status: number; code: DenyReason | "NO_TRAILER" | "UNCONFIGURED" };

/**
 * The trailer this visitor may watch. Guests may (no account or plan is needed), but publication, dates, the kids and age
 * limits of the active profile, the trailer right and the territory all apply.
 */
export async function findTrailer(v: {
  slug: string;
  profile: ViewerProfile | null;
  suspended: boolean;
  country: string | null;
}): Promise<TrailerResult> {
  const db = adminClient();
  if (!db) return { ok: false, status: 503, code: "UNCONFIGURED" };
  const { data: t } = await db
    .from("titles")
    .select(
      "id,status,available_from,available_until,age_rating,is_kids_safe,kids_review_status,is_free,access_rules(requirement),video_assets(r2_prefix,created_at),rights_records(status,starts_at,ends_at,allow_stream,allow_download,allow_trailer,allow_audio_only,allow_kids,territories_mode,territories)",
    )
    .eq("slug", v.slug)
    .is("deleted_at", null)
    .eq("video_assets.kind", "trailer")
    .eq("video_assets.status", "ready")
    .eq("video_assets.delivery", "direct")
    .maybeSingle();
  // The newest ready trailer wins, so a replacement can be uploaded before the old one is deleted.
  const key = t?.video_assets
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .find((a) => a.r2_prefix)?.r2_prefix;
  if (!t || !key) return { ok: false, status: 404, code: "NO_TRAILER" };
  const decision = decideAccess({
    action: "trailer",
    now: new Date(),
    country: v.country ?? "ZZ",
    title: {
      status: t.status,
      availableFrom: t.available_from ? new Date(t.available_from) : null,
      availableUntil: t.available_until ? new Date(t.available_until) : null,
      ageRating: (AGE_RATINGS as readonly string[]).includes(t.age_rating) ? t.age_rating : "16",
      isKidsSafe: t.is_kids_safe,
      kidsReviewApproved: t.kids_review_status === "approved",
      requirement: t.access_rules?.requirement ?? (t.is_free ? "free" : "plan"),
      planIds: [],
      rights: applicableRights(t.rights_records).map(toRightsFacts),
    },
    viewer: v.profile
      ? {
          accountActive: !v.suspended,
          profile: { isKids: v.profile.isKids, maxAgeRating: v.profile.maxAgeRating },
          subscription: null,
          hasActiveRental: false,
          hasPurchase: false,
          deviceRegistered: false,
        }
      : null,
    usage: { activeStreams: 0, downloadsOnAccount: 0, downloadsOnDevice: 0 },
    planLimits: { maxStreams: 1, maxDownloads: 0, maxDownloadsPerDevice: 0, maxQuality: "1080p" },
  });
  if (!decision.allowed) return { ok: false, status: 403, code: decision.reason };
  return { ok: true, key };
}
