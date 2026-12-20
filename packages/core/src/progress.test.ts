import { describe, expect, it } from "vitest";
import { isCompleted, progressPercent, resumePosition } from "./progress";

describe("progress", () => {
  it("completes at 92 % or at the credits marker", () => {
    expect(isCompleted({ positionS: 91, durationS: 100 })).toBe(false);
    expect(isCompleted({ positionS: 92, durationS: 100 })).toBe(true);
    expect(isCompleted({ positionS: 50, durationS: 100, creditsStartS: 50 })).toBe(true);
    expect(isCompleted({ positionS: 49, durationS: 100, creditsStartS: 50 })).toBe(false);
    expect(isCompleted({ positionS: 49, durationS: 100, creditsStartS: null })).toBe(false);
  });

  it("never completes without a duration", () => {
    expect(isCompleted({ positionS: 10, durationS: null })).toBe(false);
    expect(isCompleted({ positionS: 10, durationS: 0 })).toBe(false);
  });

  it("computes a clamped percentage", () => {
    expect(progressPercent({ positionS: 25, durationS: 100 })).toBe(25);
    expect(progressPercent({ positionS: 500, durationS: 100 })).toBe(100);
    expect(progressPercent({ positionS: -5, durationS: 100 })).toBe(0);
    expect(progressPercent({ positionS: 5, durationS: null })).toBe(0);
  });

  it("resumes sensibly", () => {
    expect(resumePosition({ positionS: 3, durationS: 100 })).toBe(0);
    expect(resumePosition({ positionS: 95, durationS: 100 })).toBe(0);
    expect(resumePosition({ positionS: 40.7, durationS: 100 })).toBe(40);
  });
});
