import { isRightsCurrent, rightsAllowAction, territoryAllows } from "../rights";
import {
  AGE_RATINGS,
  QUALITIES,
  type AccessDecision,
  type AgeRating,
  type DecideAccessInput,
  type DenyReason,
  type Quality,
  type TitleAccessFacts,
  type ViewerFacts,
} from "./types";

const DEFAULT_LICENCE_TTL_HOURS = 720; // 30 days

export const ageRank = (a: AgeRating): number => AGE_RATINGS.indexOf(a);
export const qualityRank = (q: Quality): number => QUALITIES.indexOf(q);

const deny = (reason: DenyReason): AccessDecision => ({ allowed: false, reason });

/**
 * The single source of truth for "can this viewer do this to this title right now?".
 * Pure and deterministic: the same input always gives the same decision. Clients never decide.
 *
 * Order: account -> publication -> window -> kids/age -> (metadata stops here) -> rights -> territory
 *        -> (trailer stops here) -> sign-in -> entitlement -> action limits.
 * Anonymous visitors may read metadata and watch trailers; anything else needs an account.
 */
export function decideAccess(input: DecideAccessInput): AccessDecision {
  const { action, now, title, viewer, usage, planLimits } = input;

  if (viewer !== null && !viewer.accountActive) return deny("ACCOUNT_SUSPENDED");
  if (title.status !== "published") return deny("NOT_PUBLISHED");
  if (
    (title.availableFrom !== null && now < title.availableFrom) ||
    (title.availableUntil !== null && now >= title.availableUntil)
  ) {
    return deny("OUTSIDE_WINDOW");
  }

  const profile = viewer?.profile;
  if (profile) {
    if (profile.isKids && !(title.isKidsSafe && title.kidsReviewApproved)) {
      return deny("KIDS_PROFILE_BLOCKED");
    }
    if (ageRank(title.ageRating) > ageRank(profile.maxAgeRating)) return deny("AGE_RESTRICTED");
  }

  const allow = (extra?: { licenceTtlHours: number }): AccessDecision => ({
    allowed: true,
    maxQuality: planLimits.maxQuality,
    watermark: title.requirement !== "free",
    ...extra,
  });

  if (action === "view_metadata") return allow();

  const permitting = title.rights.filter(
    (r) =>
      isRightsCurrent(r, now) && rightsAllowAction(r, action) && (!profile?.isKids || r.allowKids),
  );
  if (permitting.length === 0) return deny("RIGHTS_FORBID_ACTION");
  if (!permitting.some((r) => territoryAllows(r, input.country))) return deny("TERRITORY_BLOCKED");

  if (action === "trailer") return allow();

  if (viewer === null) return deny("REQUIRES_PLAN");

  const unmet = unmetRequirement(title, viewer);
  if (unmet !== null) return deny(input.storeBuild ? "STORE_BUILD_PURCHASE_HIDDEN" : unmet);

  if (action === "download") {
    if (planLimits.maxDownloads <= 0) return deny("REQUIRES_PLAN");
    if (!viewer.deviceRegistered) return deny("DEVICE_NOT_REGISTERED");
    if (
      usage.downloadsOnAccount >= planLimits.maxDownloads ||
      usage.downloadsOnDevice >= planLimits.maxDownloadsPerDevice
    ) {
      return deny("DOWNLOAD_LIMIT_REACHED");
    }
    return allow({ licenceTtlHours: planLimits.licenceTtlHours ?? DEFAULT_LICENCE_TTL_HOURS });
  }

  // stream and audio_only share the concurrent-stream limit
  if (usage.activeStreams >= planLimits.maxStreams) return deny("STREAM_LIMIT_REACHED");
  return allow();
}

/** The first payment requirement the viewer has not met, or null when entitled. */
function unmetRequirement(title: TitleAccessFacts, viewer: ViewerFacts): DenyReason | null {
  switch (title.requirement) {
    case "free":
      return null;
    case "plan": {
      const sub = viewer.subscription;
      const active = sub !== null && (sub.status === "active" || sub.status === "grace");
      const included = active && (title.planIds.length === 0 || title.planIds.includes(sub.planId));
      return included ? null : "REQUIRES_PLAN";
    }
    case "rental":
      return viewer.hasActiveRental || viewer.hasPurchase ? null : "REQUIRES_RENTAL";
    case "purchase":
      return viewer.hasPurchase ? null : "REQUIRES_PURCHASE";
  }
}
