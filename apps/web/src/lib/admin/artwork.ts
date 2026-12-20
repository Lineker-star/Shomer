import "server-only";
import sharp from "sharp";
import { encode } from "blurhash";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@shomer/db";

export const ARTWORK_WIDTHS = [160, 320, 640, 1280] as const;
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Storage abstraction: Supabase Storage today, Cloudflare R2 in production (same interface, Phase 6/8).
 * Uploaded bytes are NEVER stored as received: they are decoded and re-encoded to WebP at fixed widths, which strips
 * EXIF/metadata and any non-image payload (SPEC 16).
 */
export interface ProcessedArtwork {
  variants: Record<string, string>;
  blurhash: string;
  keys: string[];
}

export async function processArtwork(
  db: SupabaseClient<Database>,
  buffer: Buffer,
  keyPrefix: string,
): Promise<ProcessedArtwork> {
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_BYTES) throw new Error("UPLOAD_SIZE");
  const meta = await sharp(buffer, { limitInputPixels: 50_000_000 }).metadata();
  if (
    !meta.format ||
    !["jpeg", "png", "webp"].includes(meta.format) ||
    !meta.width ||
    !meta.height
  ) {
    throw new Error("UPLOAD_TYPE");
  }
  const variants: Record<string, string> = {};
  const keys: string[] = [];
  for (const width of ARTWORK_WIDTHS) {
    if (width > meta.width && width !== ARTWORK_WIDTHS[0]) continue; // never upscale (keep the smallest always)
    const out = await sharp(buffer, { limitInputPixels: 50_000_000 })
      .rotate() // honour EXIF orientation before the metadata is dropped
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    const key = `${keyPrefix}/${width}.webp`;
    const { error } = await db.storage.from("artwork").upload(key, out, {
      contentType: "image/webp",
      upsert: true,
      cacheControl: "31536000",
    });
    if (error) throw new Error("UPLOAD_STORE");
    variants[String(width)] = key;
    keys.push(key);
  }
  const { data, info } = await sharp(buffer)
    .rotate()
    .resize(32, 32, { fit: "inside" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const blurhash = encode(new Uint8ClampedArray(data), info.width, info.height, 4, 3);
  return { variants, blurhash, keys };
}

export { publicArtworkUrl } from "../artwork-url";
