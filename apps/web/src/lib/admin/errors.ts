const KNOWN = [
  "RIGHTS_NOT_APPROVED",
  "VIDEO_NOT_READY",
  "KIDS_REVIEW_REQUIRED",
  "RIGHTS_FORBID_KIDS",
  "DUAL_CONTROL_VIOLATION",
  "NOT_AUTHORISED",
  "EVIDENCE_REQUIRED",
  "REASON_REQUIRED",
  "SELF_ROLE_CHANGE_FORBIDDEN",
  "RIGHTS_NOT_CONFIRMED",
  "NO_STREAM",
  "PUBLISHED_NEEDS_VIDEO",
  "PUBLISH_DATE_REQUIRED",
] as const;

/** Turns a database error into a code that has a friendly translation under Admin.errors.* */
export function errorCode(message: string | undefined, code?: string): string {
  if (!message) return "generic";
  const hit = KNOWN.find((k) => message.includes(k));
  if (hit) return hit;
  if (code === "23505" || /duplicate key/.test(message)) return "slugTaken";
  if (code === "42501" || /row-level security|permission denied/i.test(message))
    return "NOT_AUTHORISED";
  if (code === "23514" || code === "22P02") return "invalid";
  return "generic";
}
