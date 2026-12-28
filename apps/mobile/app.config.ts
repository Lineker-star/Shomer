import type { ExpoConfig } from "expo/config";

/**
 * Two flavours of the same app (SPEC 9.12 / 7.x):
 *  - direct APK (website download): may include Mobile Money checkout;
 *  - store build (`EXPO_PUBLIC_STORE_BUILD=true`): no purchase UI at all (reader-app pattern), manage plans on the website.
 * Deep links: `shomer://` plus Android App Links and iOS universal links for https://$APP_LINK_HOST (the web app serves
 * /.well-known/assetlinks.json and /.well-known/apple-app-site-association once ANDROID_CERT_SHA256 / APPLE_TEAM_ID are set).
 */
const host = process.env.APP_LINK_HOST ?? "shomerr.site";

const config: ExpoConfig = {
  name: "Shomerr",
  slug: "shomer",
  version: "0.1.0",
  scheme: "shomer",
  orientation: "default",
  userInterfaceStyle: "light",
  icon: "./assets/icon.png",
  backgroundColor: "#FFFFFF",
  ios: {
    bundleIdentifier: "app.shomer.mobile",
    buildNumber: "1",
    supportsTablet: true,
    // Background audio for music and AirPlay; no other background modes.
    infoPlist: {
      UIBackgroundModes: ["audio"],
      ITSAppUsesNonExemptEncryption: false,
    },
    associatedDomains: [`applinks:${host}`],
  },
  android: {
    package: "app.shomer.mobile",
    versionCode: 1,
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundColor: "#FFFFFF" },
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
    ["expo-notifications", { color: "#7C3AED" }],
    // Chromecast via the default media receiver; discovery starts only after the first tap on the Cast button.
    [
      "react-native-google-cast",
      {
        receiverAppId: "CC1AD845",
        startDiscoveryAfterFirstTapOnCastButton: true,
        // 23.x is built with Kotlin 2.4 metadata, which this SDK's Kotlin 2.2 compiler cannot read (release build fails).
        androidPlayServicesCastFrameworkVersion: "22.1.0",
      },
    ],
  ],
  experiments: { typedRoutes: true },
  extra: {
    storeBuild: process.env.EXPO_PUBLIC_STORE_BUILD === "true",
    eas: { projectId: "5c3de8dc-2987-4962-9820-c37de853f5e5" },
  },
};

export default config;
