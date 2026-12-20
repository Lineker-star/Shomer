/** Voucher codes look like SHMR-7KQ4-X9TD. Alphabet excludes 0/O/1/I to avoid misreads on printed cards. */
export const VOUCHER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars => no modulo bias with bytes
export const VOUCHER_PREFIX = "SHMR";
const FORMAT = new RegExp(`^${VOUCHER_PREFIX}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$`);

export type RandomBytes = (length: number) => Uint8Array;
const defaultRandom: RandomBytes = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

export function generateVoucherCode(random: RandomBytes = defaultRandom): string {
  const bytes = random(8);
  const chars = Array.from(bytes, (b) => VOUCHER_ALPHABET[b % VOUCHER_ALPHABET.length]).join("");
  return `${VOUCHER_PREFIX}-${chars.slice(0, 4)}-${chars.slice(4)}`;
}

/** Tolerant input cleanup: case, spaces, unicode dashes, missing dashes. */
export function normalizeVoucherCode(input: string): string {
  const compact = input
    .toUpperCase()
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\s-]+/g, "");
  if (compact.length === 12 && compact.startsWith(VOUCHER_PREFIX)) {
    return `${VOUCHER_PREFIX}-${compact.slice(4, 8)}-${compact.slice(8)}`;
  }
  return input.trim().toUpperCase();
}

export function isValidVoucherFormat(code: string): boolean {
  return FORMAT.test(code);
}

/** SHA-256 hex of the normalised code. Only the hash is stored in the database. */
export async function hashVoucherCode(code: string): Promise<string> {
  const data = new TextEncoder().encode(normalizeVoucherCode(code));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
