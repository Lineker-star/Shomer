/** Size of each piece of a large upload. Small enough that a dropped connection costs little, and 5 GB stays under 10,000 parts. */
export const UPLOAD_PART_BYTES = 8 * 1024 ** 2;

export const partCount = (size: number, partBytes = UPLOAD_PART_BYTES): number =>
  size > 0 ? Math.ceil(size / partBytes) : 0;

/** Byte range [start, end) of part n (1-based). */
export function partRange(
  size: number,
  n: number,
  partBytes = UPLOAD_PART_BYTES,
): { start: number; end: number } {
  const start = (n - 1) * partBytes;
  return { start, end: Math.min(size, start + partBytes) };
}

/** Part numbers still to be sent: absent from storage, or stored with the wrong length. */
export function missingParts(
  size: number,
  have: { n: number; size: number }[],
  partBytes = UPLOAD_PART_BYTES,
): number[] {
  const got = new Map(have.map((p) => [p.n, p.size]));
  const out: number[] = [];
  for (let n = 1; n <= partCount(size, partBytes); n++) {
    const { start, end } = partRange(size, n, partBytes);
    if (got.get(n) !== end - start) out.push(n);
  }
  return out;
}
