/**
 * Security headers (SPEC 16). Pure function so it can be unit-tested and reused by next.config.
 * Script policy: 'self' + 'unsafe-inline' (Next.js inlines its bootstrap/flight data; a per-request nonce would force
 * every page dynamic and defeat the static legal/PWA pages — see ADR-0032). 'unsafe-eval' is development only.
 */
export interface HeaderInput {
  isDev: boolean;
  supabaseUrl?: string;
  mediaOrigin?: string;
  extraConnect?: string[];
}

function origin(u?: string): string | null {
  if (!u) return null;
  try {
    return new URL(u).origin;
  } catch {
    return null;
  }
}

export function buildCsp(i: HeaderInput): string {
  const supa = origin(i.supabaseUrl);
  const media = origin(i.mediaOrigin);
  const connect = [
    "'self'",
    supa,
    supa?.replace(/^http/, "ws"),
    media,
    ...(i.extraConnect ?? []),
  ].filter(Boolean);
  const d: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...(i.isDev ? ["'unsafe-eval'"] : []),
      "https://challenges.cloudflare.com",
      // Google Cast sender SDK, loaded only when a viewer presses Cast.
      "https://www.gstatic.com",
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", ...(supa ? [supa] : []), ...(media ? [media] : [])],
    "media-src": [
      "'self'",
      "blob:",
      ...(media ? [media] : []),
      // Uploaded originals play straight from private R2 through a short-lived signed link.
      ...(i.extraConnect ?? []).filter((o) => o.includes("r2.cloudflarestorage.com")),
    ],
    "font-src": ["'self'", "data:"],
    "connect-src": connect as string[],
    "worker-src": ["'self'", "blob:"],
    "frame-src": ["https://challenges.cloudflare.com"],
    "frame-ancestors": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "object-src": ["'none'"],
  };
  if (!i.isDev) d["upgrade-insecure-requests"] = [];
  return Object.entries(d)
    .map(([k, v]) => (v.length ? `${k} ${v.join(" ")}` : k))
    .join("; ");
}

export function securityHeaders(i: HeaderInput): { key: string; value: string }[] {
  const h = [
    { key: "Content-Security-Policy", value: buildCsp(i) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    },
  ];
  if (!i.isDev)
    h.push({
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    });
  return h;
}
