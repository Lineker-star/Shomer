import { describe, expect, it } from "vitest";
import { ageRank, decideAccess, qualityRank } from "./decideAccess";
import type {
  AccessAction,
  DecideAccessInput,
  DenyReason,
  RightsFacts,
  TitleAccessFacts,
  ViewerFacts,
} from "./types";

const NOW = new Date("2026-06-15T12:00:00Z");
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);

const rights = (o: Partial<RightsFacts> = {}): RightsFacts => ({
  status: "approved",
  startsAt: day(-30),
  endsAt: null,
  allowStream: true,
  allowDownload: true,
  allowTrailer: true,
  allowAudioOnly: true,
  allowKids: true,
  territoriesMode: "worldwide_except",
  territories: [],
  ...o,
});

const title = (o: Partial<TitleAccessFacts> = {}): TitleAccessFacts => ({
  status: "published",
  availableFrom: null,
  availableUntil: null,
  ageRating: "all",
  isKidsSafe: true,
  kidsReviewApproved: true,
  requirement: "plan",
  planIds: [],
  rights: [rights()],
  ...o,
});

const viewer = (o: Partial<ViewerFacts> = {}): ViewerFacts => ({
  accountActive: true,
  profile: { isKids: false, maxAgeRating: "16" },
  subscription: { planId: "standard", status: "active" },
  hasActiveRental: false,
  hasPurchase: false,
  deviceRegistered: true,
  ...o,
});

const input = (o: Partial<DecideAccessInput> = {}): DecideAccessInput => ({
  action: "stream",
  now: NOW,
  country: "CM",
  title: title(),
  viewer: viewer(),
  usage: { activeStreams: 0, downloadsOnAccount: 0, downloadsOnDevice: 0 },
  planLimits: { maxStreams: 2, maxDownloads: 5, maxDownloadsPerDevice: 3, maxQuality: "720p" },
  ...o,
});

const reason = (o: Partial<DecideAccessInput>): DenyReason | "ALLOWED" => {
  const d = decideAccess(input(o));
  return d.allowed ? "ALLOWED" : d.reason;
};

describe("helpers", () => {
  it("ranks ages and qualities", () => {
    expect(ageRank("all")).toBeLessThan(ageRank("16"));
    expect(qualityRank("240p")).toBeLessThan(qualityRank("1080p"));
  });
});

describe("account and publication", () => {
  it("blocks suspended accounts for every action", () => {
    const actions: AccessAction[] = [
      "view_metadata",
      "stream",
      "download",
      "trailer",
      "audio_only",
    ];
    for (const action of actions) {
      expect(reason({ action, viewer: viewer({ accountActive: false }) })).toBe(
        "ACCOUNT_SUSPENDED",
      );
    }
  });

  it("blocks unpublished titles", () => {
    for (const status of ["draft", "in_review", "scheduled", "unpublished", "archived"] as const) {
      expect(reason({ title: title({ status }) })).toBe("NOT_PUBLISHED");
    }
  });

  it("enforces the availability window", () => {
    expect(reason({ title: title({ availableFrom: day(1) }) })).toBe("OUTSIDE_WINDOW");
    expect(reason({ title: title({ availableUntil: day(-1) }) })).toBe("OUTSIDE_WINDOW");
    expect(reason({ title: title({ availableUntil: NOW }) })).toBe("OUTSIDE_WINDOW");
    expect(reason({ title: title({ availableFrom: NOW, availableUntil: day(1) }) })).toBe(
      "ALLOWED",
    );
  });
});

describe("kids and age", () => {
  const kids = (maxAgeRating: "all" | "7" | "10" = "10") =>
    viewer({ profile: { isKids: true, maxAgeRating } });

  it("kids profiles only see kids-safe titles with an approved kids review", () => {
    expect(reason({ viewer: kids(), title: title({ isKidsSafe: false }) })).toBe(
      "KIDS_PROFILE_BLOCKED",
    );
    expect(reason({ viewer: kids(), title: title({ kidsReviewApproved: false }) })).toBe(
      "KIDS_PROFILE_BLOCKED",
    );
    expect(reason({ viewer: kids() })).toBe("ALLOWED");
  });

  it("applies the kids check to metadata too", () => {
    expect(
      reason({ action: "view_metadata", viewer: kids(), title: title({ isKidsSafe: false }) }),
    ).toBe("KIDS_PROFILE_BLOCKED");
  });

  it("restricts by age rating", () => {
    expect(
      reason({
        title: title({ ageRating: "16" }),
        viewer: viewer({ profile: { isKids: false, maxAgeRating: "13" } }),
      }),
    ).toBe("AGE_RESTRICTED");
    expect(reason({ viewer: kids("7"), title: title({ ageRating: "10" }) })).toBe("AGE_RESTRICTED");
    expect(
      reason({
        title: title({ ageRating: "13" }),
        viewer: viewer({ profile: { isKids: false, maxAgeRating: "13" } }),
      }),
    ).toBe("ALLOWED");
  });

  it("requires kids permission in the rights record for kids profiles", () => {
    expect(
      reason({ viewer: kids(), title: title({ rights: [rights({ allowKids: false })] }) }),
    ).toBe("RIGHTS_FORBID_ACTION");
    // adults are not affected by allowKids
    expect(reason({ title: title({ rights: [rights({ allowKids: false })] }) })).toBe("ALLOWED");
  });
});

describe("metadata and trailers", () => {
  it("anonymous visitors can read metadata of published titles, even without rights", () => {
    expect(reason({ action: "view_metadata", viewer: null, title: title({ rights: [] }) })).toBe(
      "ALLOWED",
    );
  });

  it("trailers need trailer rights and territory, but no account or plan", () => {
    expect(reason({ action: "trailer", viewer: null })).toBe("ALLOWED");
    expect(
      reason({
        action: "trailer",
        viewer: null,
        title: title({ rights: [rights({ allowTrailer: false })] }),
      }),
    ).toBe("RIGHTS_FORBID_ACTION");
    expect(
      reason({
        action: "trailer",
        viewer: null,
        country: "FR",
        title: title({ rights: [rights({ territories: ["FR"] })] }),
      }),
    ).toBe("TERRITORY_BLOCKED");
  });

  it("trailers are not watermarked unless the title is premium, and never need a plan", () => {
    const d = decideAccess(input({ action: "trailer", viewer: viewer({ subscription: null }) }));
    expect(d).toMatchObject({ allowed: true, watermark: true });
  });
});

describe("rights and territory", () => {
  it("denies when no rights record is current", () => {
    expect(reason({ title: title({ rights: [] }) })).toBe("RIGHTS_FORBID_ACTION");
    for (const status of ["pending", "blocked", "expired"] as const) {
      expect(reason({ title: title({ rights: [rights({ status })] }) })).toBe(
        "RIGHTS_FORBID_ACTION",
      );
    }
    expect(reason({ title: title({ rights: [rights({ startsAt: day(1) })] }) })).toBe(
      "RIGHTS_FORBID_ACTION",
    );
    expect(reason({ title: title({ rights: [rights({ endsAt: day(-1) })] }) })).toBe(
      "RIGHTS_FORBID_ACTION",
    );
    expect(reason({ title: title({ rights: [rights({ endsAt: day(1) })] }) })).toBe("ALLOWED");
  });

  it("denies actions the rights do not grant", () => {
    expect(reason({ title: title({ rights: [rights({ allowStream: false })] }) })).toBe(
      "RIGHTS_FORBID_ACTION",
    );
    expect(
      reason({ action: "download", title: title({ rights: [rights({ allowDownload: false })] }) }),
    ).toBe("RIGHTS_FORBID_ACTION");
    expect(
      reason({
        action: "audio_only",
        title: title({ rights: [rights({ allowAudioOnly: false })] }),
      }),
    ).toBe("RIGHTS_FORBID_ACTION");
  });

  it("applies worldwide_except and allow_list rules (case-insensitive)", () => {
    expect(
      reason({ country: "NG", title: title({ rights: [rights({ territories: ["ng"] })] }) }),
    ).toBe("TERRITORY_BLOCKED");
    expect(
      reason({
        country: "cm",
        title: title({
          rights: [rights({ territoriesMode: "allow_list", territories: ["CM", "NG"] })],
        }),
      }),
    ).toBe("ALLOWED");
    expect(
      reason({
        country: "FR",
        title: title({ rights: [rights({ territoriesMode: "allow_list", territories: ["CM"] })] }),
      }),
    ).toBe("TERRITORY_BLOCKED");
  });

  it("any current record that permits the action in this country is enough", () => {
    const blockedHere = rights({ territories: ["CM"] });
    const openHere = rights({ territoriesMode: "allow_list", territories: ["CM"] });
    expect(reason({ title: title({ rights: [blockedHere, openHere] }) })).toBe("ALLOWED");
  });
});

describe("entitlements", () => {
  it("free titles need an account but no plan", () => {
    const free = title({ requirement: "free" });
    expect(reason({ title: free, viewer: viewer({ subscription: null }) })).toBe("ALLOWED");
    expect(reason({ title: free, viewer: null })).toBe("REQUIRES_PLAN");
    expect(decideAccess(input({ title: free }))).toMatchObject({ allowed: true, watermark: false });
  });

  it("plan titles need an active or grace subscription", () => {
    expect(reason({ viewer: viewer({ subscription: null }) })).toBe("REQUIRES_PLAN");
    expect(
      reason({ viewer: viewer({ subscription: { planId: "standard", status: "expired" } }) }),
    ).toBe("REQUIRES_PLAN");
    expect(
      reason({ viewer: viewer({ subscription: { planId: "standard", status: "cancelled" } }) }),
    ).toBe("REQUIRES_PLAN");
    expect(
      reason({ viewer: viewer({ subscription: { planId: "standard", status: "grace" } }) }),
    ).toBe("ALLOWED");
    expect(reason({ viewer: null })).toBe("REQUIRES_PLAN");
  });

  it("restricts plan titles to the listed plans when a list exists", () => {
    const t = title({ planIds: ["family"] });
    expect(reason({ title: t })).toBe("REQUIRES_PLAN");
    expect(
      reason({
        title: t,
        viewer: viewer({ subscription: { planId: "family", status: "active" } }),
      }),
    ).toBe("ALLOWED");
  });

  it("rentals and purchases", () => {
    const rental = title({ requirement: "rental" });
    expect(reason({ title: rental })).toBe("REQUIRES_RENTAL");
    expect(reason({ title: rental, viewer: viewer({ hasActiveRental: true }) })).toBe("ALLOWED");
    expect(reason({ title: rental, viewer: viewer({ hasPurchase: true }) })).toBe("ALLOWED");
    const purchase = title({ requirement: "purchase" });
    expect(reason({ title: purchase, viewer: viewer({ hasActiveRental: true }) })).toBe(
      "REQUIRES_PURCHASE",
    );
    expect(reason({ title: purchase, viewer: viewer({ hasPurchase: true }) })).toBe("ALLOWED");
  });

  it("store builds hide purchase UI for any unmet paid requirement", () => {
    expect(reason({ storeBuild: true, viewer: viewer({ subscription: null }) })).toBe(
      "STORE_BUILD_PURCHASE_HIDDEN",
    );
    expect(reason({ storeBuild: true, title: title({ requirement: "rental" }) })).toBe(
      "STORE_BUILD_PURCHASE_HIDDEN",
    );
    expect(reason({ storeBuild: true })).toBe("ALLOWED");
  });
});

describe("streaming limits and quality", () => {
  it("enforces concurrent streams for stream and audio_only", () => {
    const usage = { activeStreams: 2, downloadsOnAccount: 0, downloadsOnDevice: 0 };
    expect(reason({ usage })).toBe("STREAM_LIMIT_REACHED");
    expect(reason({ usage, action: "audio_only" })).toBe("STREAM_LIMIT_REACHED");
    expect(reason({ usage: { ...usage, activeStreams: 1 } })).toBe("ALLOWED");
  });

  it("returns the plan's max quality and a watermark for premium titles", () => {
    expect(decideAccess(input())).toEqual({ allowed: true, maxQuality: "720p", watermark: true });
  });
});

describe("downloads", () => {
  const dl = (o: Partial<DecideAccessInput> = {}) => input({ action: "download", ...o });

  it("allows a download with the default 30-day licence", () => {
    expect(decideAccess(dl())).toEqual({
      allowed: true,
      maxQuality: "720p",
      watermark: true,
      licenceTtlHours: 720,
    });
  });

  it("uses the plan's licence TTL when provided", () => {
    const d = decideAccess(
      dl({
        planLimits: {
          maxStreams: 1,
          maxDownloads: 5,
          maxDownloadsPerDevice: 3,
          maxQuality: "480p",
          licenceTtlHours: 48,
        },
      }),
    );
    expect(d).toMatchObject({ allowed: true, licenceTtlHours: 48 });
  });

  it("requires a plan that includes downloads", () => {
    expect(
      reason(
        dl({
          planLimits: {
            maxStreams: 1,
            maxDownloads: 0,
            maxDownloadsPerDevice: 0,
            maxQuality: "480p",
          },
        }),
      ),
    ).toBe("REQUIRES_PLAN");
  });

  it("requires a registered device", () => {
    expect(reason(dl({ viewer: viewer({ deviceRegistered: false }) }))).toBe(
      "DEVICE_NOT_REGISTERED",
    );
  });

  it("enforces per-account and per-device limits", () => {
    expect(
      reason(dl({ usage: { activeStreams: 0, downloadsOnAccount: 5, downloadsOnDevice: 0 } })),
    ).toBe("DOWNLOAD_LIMIT_REACHED");
    expect(
      reason(dl({ usage: { activeStreams: 0, downloadsOnAccount: 0, downloadsOnDevice: 3 } })),
    ).toBe("DOWNLOAD_LIMIT_REACHED");
  });

  it("does not apply the stream limit to downloads", () => {
    expect(
      reason(dl({ usage: { activeStreams: 99, downloadsOnAccount: 0, downloadsOnDevice: 0 } })),
    ).toBe("ALLOWED");
  });
});
