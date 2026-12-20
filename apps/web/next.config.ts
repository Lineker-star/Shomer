import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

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
  outputFileTracingIncludes: { "/api/playback/media/[...path]": ["./mock-media/**"] },
};

export default withNextIntl(nextConfig);
