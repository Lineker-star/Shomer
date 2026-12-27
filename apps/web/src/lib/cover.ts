import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { processArtwork } from "./admin/artwork";
import { adminClient } from "./supabase-server";

/** A text-free brand placeholder (gradient and play mark): shown only when no frame could be taken from the video. */
async function placeholder(kind: "poster" | "backdrop"): Promise<Buffer> {
  const [w, h] = kind === "poster" ? [800, 1200] : [1280, 720];
  const r = Math.round(Math.min(w, h) * 0.16);
  const cx = w / 2;
  const cy = h / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#17123a"/><stop offset="0.55" stop-color="#3b2a9c"/><stop offset="1" stop-color="#7a4bff"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" fill-opacity="0.16"/><path d="M${cx - r * 0.3} ${cy - r * 0.5} L${cx + r * 0.55} ${cy} L${cx - r * 0.3} ${cy + r * 0.5} Z" fill="#ffffff" fill-opacity="0.92"/></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
}

/**
 * Gives a title its poster (2:3, smart crop) and backdrop (16:9) from a video frame, or a brand placeholder when there
 * is no frame. Only kinds the title does not have yet are created, so an image chosen by an admin is never replaced.
 * Returns the kinds created.
 */
export async function ensureCover(titleId: string, frame?: Buffer | null): Promise<string[]> {
  const db = adminClient();
  if (!db) return [];
  const { data: existing } = await db.from("artwork").select("kind").eq("title_id", titleId);
  const have = new Set((existing ?? []).map((a) => a.kind));
  const created: string[] = [];
  for (const kind of ["poster", "backdrop"] as const) {
    if (have.has(kind)) continue;
    let buf: Buffer;
    try {
      buf = frame
        ? kind === "poster"
          ? await sharp(frame, { limitInputPixels: 50_000_000 })
              .rotate()
              .resize(800, 1200, { fit: "cover", position: sharp.strategy.attention })
              .jpeg({ quality: 88 })
              .toBuffer()
          : frame
        : await placeholder(kind);
      const art = await processArtwork(db, buf, `${titleId}/${kind}-${randomUUID().slice(0, 8)}`);
      const { error } = await db.from("artwork").insert({
        title_id: titleId,
        kind,
        r2_key: art.keys[art.keys.length - 1] ?? null,
        variants: art.variants,
        blurhash: art.blurhash,
      });
      if (!error) created.push(kind);
    } catch {
      // A bad frame must not block the title: fall back to the placeholder for this kind.
      if (frame) return [...created, ...(await ensureCover(titleId, null))];
    }
  }
  return created;
}
