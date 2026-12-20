export const COMPLETION_THRESHOLD = 0.92;

export interface ProgressInput {
  positionS: number;
  durationS: number | null;
  /** Start of the credits marker, when known. */
  creditsStartS?: number | null;
}

/** Completed at >= 92 % or when the credits marker is reached. */
export function isCompleted({ positionS, durationS, creditsStartS }: ProgressInput): boolean {
  if (durationS === null || durationS <= 0) return false;
  if (creditsStartS != null && positionS >= creditsStartS) return true;
  return positionS / durationS >= COMPLETION_THRESHOLD;
}

export function progressPercent({ positionS, durationS }: ProgressInput): number {
  if (durationS === null || durationS <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((positionS / durationS) * 100)));
}

/** Where playback should resume: from the start when finished or barely started. */
export function resumePosition(input: ProgressInput): number {
  if (isCompleted(input) || input.positionS < 10) return 0;
  return Math.floor(input.positionS);
}
