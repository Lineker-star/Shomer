import type { NextConfig } from "next";
import path from "node:path";
import createNextIntlPlugin from "next-intl/plugin";
import { securityHeaders } from "./src/lib/security-headers";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  transpilePackages: [
    "@shomer/core",
    "@shomer/providers",
    "@shomer/i18n",
    "@shomer/ui",
    "@shomer/config",
  ],
  poweredByHeader: false,
  // Monorepo: trace files from the repository root so Vercel bundles the workspace packages.
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  async headers() {
    const hdrs = securityHeaders({
      isDev: process.env.NODE_ENV !== "production",
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
      mediaOrigin: process.env.MEDIA_WORKER_URL,
      // Browser uploads go straight to the private R2 masters bucket with a signed URL.
      extraConnect: [
        process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "",
        process.env.R2_ACCOUNT_ID ? "https://*.r2.cloudflarestorage.com" : "",
      ].filter(Boolean),
    });
    return [
      { source: "/:path*", headers: hdrs },
      // The admin console is never cached and never indexed, even if its address leaks.
      {
        source: "/:locale/admin/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      // Private responses must never be cached by shared caches (SPEC 16).
      {
        source:
          "/api/:group(billing|me|admin|health|webhooks|playback/session|playback/heartbeat|playback/end)/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
    ];
  },
  outputFileTracingIncludes: {
    "/api/playback/media/[...path]": ["./mock-media/**"],
    "/api/downloads/file/[id]": ["./mock-media/offline.mp4"],
  },
};

export default withNextIntl(nextConfig);
