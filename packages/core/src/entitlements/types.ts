export const QUALITIES = ["240p", "360p", "480p", "720p", "1080p"] as const;
export type Quality = (typeof QUALITIES)[number];

export const AGE_RATINGS = ["all", "7", "10", "13", "16"] as const;
export type AgeRating = (typeof AGE_RATINGS)[number];

export type AccessAction = "view_metadata" | "stream" | "download" | "trailer" | "audio_only";
export type ContentStatus =
  "draft" | "in_review" | "scheduled" | "published" | "unpublished" | "archived";
export type AccessRequirement = "free" | "plan" | "rental" | "purchase";

export interface RightsFacts {
  status: "pending" | "approved" | "blocked" | "expired";
  startsAt: Date;
  endsAt: Date | null;
  allowStream: boolean;
  allowDownload: boolean;
  allowTrailer: boolean;
  allowAudioOnly: boolean;
  allowKids: boolean;
  territoriesMode: "allow_list" | "worldwide_except";
  /** ISO-3166 alpha-2 codes. */
  territories: string[];
}

export interface TitleAccessFacts {
  status: ContentStatus;
  availableFrom: Date | null;
  availableUntil: Date | null;
  ageRating: AgeRating;
  isKidsSafe: boolean;
  kidsReviewApproved: boolean;
  requirement: AccessRequirement;
  /** Plans that include the title when requirement = "plan". Empty = any paid plan. */
  planIds: string[];
  rights: RightsFacts[];
}

export interface ViewerFacts {
  accountActive: boolean;
  profile: { isKids: boolean; maxAgeRating: AgeRating };
  subscription: {
    planId: string;
    status: "active" | "grace" | "expired" | "cancelled";
  } | null;
  hasActiveRental: boolean;
  hasPurchase: boolean;
  deviceRegistered: boolean;
}

export interface UsageFacts {
  /** Streams currently active on the account, excluding the one being requested. */
  activeStreams: number;
  downloadsOnAccount: number;
  downloadsOnDevice: number;
}

export interface PlanLimits {
  maxStreams: number;
  maxDownloads: number;
  maxDownloadsPerDevice: number;
  maxQuality: Quality;
  licenceTtlHours?: number;
}

export type DenyReason =
  | "NOT_PUBLISHED"
  | "OUTSIDE_WINDOW"
  | "TERRITORY_BLOCKED"
  | "RIGHTS_FORBID_ACTION"
  | "AGE_RESTRICTED"
  | "KIDS_PROFILE_BLOCKED"
  | "REQUIRES_PLAN"
  | "REQUIRES_RENTAL"
  | "REQUIRES_PURCHASE"
  | "STREAM_LIMIT_REACHED"
  | "DOWNLOAD_LIMIT_REACHED"
  | "DEVICE_NOT_REGISTERED"
  | "ACCOUNT_SUSPENDED"
  | "STORE_BUILD_PURCHASE_HIDDEN";

export type AccessDecision =
  | { allowed: true; maxQuality: Quality; watermark: boolean; licenceTtlHours?: number }
  | { allowed: false; reason: DenyReason };

export interface DecideAccessInput {
  action: AccessAction;
  now: Date;
  /** Server-determined country (CF-IPCountry combined with billing country). Never a client value. */
  country: string;
  title: TitleAccessFacts;
  /** null = anonymous visitor. */
  viewer: ViewerFacts | null;
  usage: UsageFacts;
  planLimits: PlanLimits;
  /** Store builds (Google Play / App Store) hide purchase UI. */
  storeBuild?: boolean;
}
