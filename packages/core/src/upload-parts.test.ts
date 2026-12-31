import { describe, expect, it } from "vitest";
import { missingParts, partCount, partRange, UPLOAD_PART_BYTES } from "./upload-parts";

describe("upload parts", () => {
  it("covers the whole file without gaps or overlap", () => {
    const size = 25;
    const ranges = Array.from({ length: partCount(size, 10) }, (_, i) =>
      partRange(size, i + 1, 10),
    );
    expect(ranges).toEqual([
      { start: 0, end: 10 },
      { start: 10, end: 20 },
      { start: 20, end: 25 },
    ]);
    expect(partCount(20, 10)).toBe(2);
    expect(partCount(0, 10)).toBe(0);
  });
  it("lists only what is absent or has the wrong length", () => {
    expect(missingParts(25, [], 10)).toEqual([1, 2, 3]);
    expect(
      missingParts(
        25,
        [
          { n: 1, size: 10 },
          { n: 2, size: 4 },
          { n: 3, size: 5 },
        ],
        10,
      ),
    ).toEqual([2]);
  });
  it("a 5 GB file stays under storage's 10,000 part limit", () => {
    expect(partCount(5 * 1024 ** 3)).toBeLessThan(10_000);
    expect(UPLOAD_PART_BYTES).toBeGreaterThanOrEqual(5 * 1024 ** 2);
  });
});
