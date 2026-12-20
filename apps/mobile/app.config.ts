import type { ExpoConfig } from "expo/config";

/**
 * Two flavours of the same app (SPEC 9.12 / 7.x):
 *  - direct APK (website download): may include Mobile Money checkout;
 *  - store build (`EXPO_PUBLIC_STORE_BUILD=true`): no purchase UI at all (reader-app pattern), manage plans on the website.
 * Deep links: `shomer://` plus Android App Links for https://$APP_LINK_HOST (needs /.well-known/assetlinks.json on that host).
 */
const host = process.env.APP_LINK_HOST ?? "shomer.example.com";

const config: ExpoConfig = {
  name: "Shomer",
  slug: "shomer",
  version: "0.1.0",
  scheme: "shomer",
  orientation: "default",
  userInterfaceStyle: "dark",
  icon: "./assets/icon.png",
  backgroundColor: "#0B1020",
  android: {
    package: "app.shomer.mobile",
    versionCode: 1,
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundColor: "#0B1020" },
    permissions: ["POST_NOTIFICATIONS"],
    // Release builds must never allow cleartext traffic; the dev client does.
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [{ scheme: "https", host, pathPrefix: "/title" }],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-localization",
    ["expo-video", { supportsBackgroundPlayback: true, supportsPictureInPicture: true }],
    ["expo-notifications", { color: "#F2A93B" }],
  ],
  experiments: { typedRoutes: true },
  extra: { storeBuild: process.env.EXPO_PUBLIC_STORE_BUILD === "true" },
};

export default config;
