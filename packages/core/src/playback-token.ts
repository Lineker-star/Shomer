/**
 * Short-lived, signed playback tokens (HMAC-SHA256). The token is part of the media URL path, so relative
 * segment URLs inherit it. It authorises ONE playback session for ONE asset; it carries no personal data.
 * Uses Web Crypto so the same code runs in Node, the Cloudflare media worker and tests.
 */
export interface PlaybackClaims {
  /** playback_sessions.id */
  sid: string;
  /** video asset id */
  aid: string;
  /** expiry, unix seconds */
  exp: number;
  /** highest rendition height the plan/Data Saver allows (e.g. 360) */
  maxh: number;
}

export type TokenError = "MALFORMED" | "BAD_SIGNATURE" | "EXPIRED";
export type TokenResult = { ok: true; claims: PlaybackClaims } | { ok: false; error: TokenError };

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  const pad = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  try {
    const bin = atob(pad);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

/** Constant-time comparison. */
function equal(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

export async function signPlaybackToken(claims: PlaybackClaims, secret: string): Promise<string> {
  if (secret.length < 16) throw new Error("playback secret too short");
  const body = b64url(enc.encode(JSON.stringify(claims)));
  return `${body}.${b64url(await hmac(secret, body))}`;
}

export async function verifyPlaybackToken(
  token: string,
  secret: string,
  now: Date,
): Promise<TokenResult> {
  const parts = token.split(".");
  if (parts.length !== 2 || token.length > 1024) return { ok: false, error: "MALFORMED" };
  const [body, sig] = parts as [string, string];
  const given = fromB64url(sig);
  if (!given) return { ok: false, error: "MALFORMED" };
  if (!equal(given, await hmac(secret, body))) return { ok: false, error: "BAD_SIGNATURE" };
  const raw = fromB64url(body);
  if (!raw) return { ok: false, error: "MALFORMED" };
  let claims: PlaybackClaims;
  try {
    claims = JSON.parse(new TextDecoder().decode(raw)) as PlaybackClaims;
  } catch {
    return { ok: false, error: "MALFORMED" };
  }
  if (
    typeof claims.sid !== "string" ||
    typeof claims.aid !== "string" ||
    !Number.isFinite(claims.exp) ||
    !Number.isFinite(claims.maxh)
  ) {
    return { ok: false, error: "MALFORMED" };
  }
  if (now.getTime() / 1000 >= claims.exp) return { ok: false, error: "EXPIRED" };
  return { ok: true, claims };
}

/** Rendition heights allowed by a quality cap such as "360p". */
export function maxHeight(quality: string): number {
  const n = Number.parseInt(quality, 10);
  return Number.isFinite(n) ? n : 360;
}
