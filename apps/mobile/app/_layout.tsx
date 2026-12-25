import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { I18nManager } from "react-native";
import { AuthProvider } from "../src/lib/auth";
import { MusicProvider } from "../src/lib/music";
import { isRtl, t } from "../src/lib/i18n";
import { c, mode } from "../src/lib/theme";

// Right-to-left languages mirror the layout (the first launch after a language change may need one restart).
if (I18nManager.isRTL !== isRtl) {
  I18nManager.allowRTL(isRtl);
  I18nManager.forceRTL(isRtl);
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <MusicProvider>
        <StatusBar style={mode === "dark" ? "light" : "dark"} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: c.bg },
            headerTintColor: c.text,
            contentStyle: { backgroundColor: c.bg },
            animation: "slide_from_right",
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="sign-in" options={{ title: t("signIn") }} />
          <Stack.Screen name="profiles" options={{ title: t("whoIsWatching") }} />
          <Stack.Screen name="live/index" options={{ title: t("liveEvents") }} />
          <Stack.Screen name="live/[slug]" options={{ headerShown: false, orientation: "all" }} />
          <Stack.Screen name="notifications" options={{ title: t("notifications") }} />
          <Stack.Screen name="downloads" options={{ title: t("downloads") }} />
          <Stack.Screen name="offline/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="title/[slug]" options={{ title: "" }} />
          <Stack.Screen name="watch/[slug]" options={{ headerShown: false, orientation: "all" }} />
        </Stack>
      </MusicProvider>
    </AuthProvider>
  );
}
