import { describe, expect, it } from "vitest";
import {
  generateVoucherCode,
  hashVoucherCode,
  isValidVoucherFormat,
  normalizeVoucherCode,
  VOUCHER_ALPHABET,
} from "./vouchers";

describe("vouchers", () => {
  it("generates well-formed, unambiguous, unique codes", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const code = generateVoucherCode();
      expect(isValidVoucherFormat(code)).toBe(true);
      expect(code).not.toMatch(/[01OI]/);
      seen.add(code);
    }
    expect(seen.size).toBe(500);
  });

  it("is deterministic given the random source and uses the whole alphabet", () => {
    const fixed = generateVoucherCode(() => Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7]));
    expect(fixed).toBe("SHMR-ABCD-EFGH");
    expect(VOUCHER_ALPHABET).toHaveLength(32);
  });

  it("normalises sloppy input", () => {
    expect(normalizeVoucherCode(" shmr-abcd-efgh ")).toBe("SHMR-ABCD-EFGH");
    expect(normalizeVoucherCode("shmr abcd efgh")).toBe("SHMR-ABCD-EFGH");
    expect(normalizeVoucherCode("SHMRABCDEFGH")).toBe("SHMR-ABCD-EFGH");
    expect(normalizeVoucherCode("SHMR\u2013ABCD\u2013EFGH")).toBe("SHMR-ABCD-EFGH");
    expect(normalizeVoucherCode(" nonsense ")).toBe("NONSENSE");
  });

  it("validates format", () => {
    expect(isValidVoucherFormat("SHMR-ABCD-EFGH")).toBe(true);
    expect(isValidVoucherFormat("SHMR-ABCO-EFGH")).toBe(false);
    expect(isValidVoucherFormat("SHMR-ABC-EFGH")).toBe(false);
    expect(isValidVoucherFormat("XXXX-ABCD-EFGH")).toBe(false);
  });

  it("hashes the normalised code with SHA-256 (hex, 64 chars)", async () => {
    const a = await hashVoucherCode("shmr-abcd-efgh");
    const b = await hashVoucherCode("SHMR-ABCD-EFGH");
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(await hashVoucherCode("SHMR-ABCD-EFGJ"));
  });
});
