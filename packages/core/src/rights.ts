import type { AccessAction, RightsFacts } from "./entitlements/types";

/** Approved and inside its validity window. */
export function isRightsCurrent(r: RightsFacts, now: Date): boolean {
  return r.status === "approved" && r.startsAt <= now && (r.endsAt === null || r.endsAt > now);
}

export function normalizeCountry(code: string): string {
  return code.trim().toUpperCase();
}

/** Does the record's territory rule allow this country? */
export function territoryAllows(
  r: Pick<RightsFacts, "territoriesMode" | "territories">,
  country: string,
): boolean {
  const c = normalizeCountry(country);
  const listed = r.territories.some((t) => normalizeCountry(t) === c);
  return r.territoriesMode === "allow_list" ? listed : !listed;
}

/** Does the record grant the requested action? (`view_metadata` needs no rights.) */
export function rightsAllowAction(r: RightsFacts, action: AccessAction): boolean {
  switch (action) {
    case "stream":
      return r.allowStream;
    case "download":
      return r.allowDownload;
    case "trailer":
      return r.allowTrailer;
    case "audio_only":
      return r.allowAudioOnly;
    case "view_metadata":
      return true;
  }
}

/** Days until the rights expire (null = no end date). Used for the 30/7/1-day expiry warnings. */
export function daysUntilRightsExpire(r: RightsFacts, now: Date): number | null {
  if (r.endsAt === null) return null;
  return Math.ceil((r.endsAt.getTime() - now.getTime()) / 86_400_000);
}
