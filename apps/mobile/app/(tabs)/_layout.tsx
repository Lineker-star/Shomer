import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Redirect, Tabs } from "expo-router";
import { useEffect } from "react";
import { Alert } from "react-native";
import { AppState } from "react-native";
import { processScheduled, syncDownloads } from "../../src/lib/downloads";
import { Loading } from "../../src/components/ui";
import { useAuth } from "../../src/lib/auth";
import { t } from "../../src/lib/i18n";
import { useNotificationTaps, useUnread } from "../../src/lib/notify";
import { c } from "../../src/lib/theme";

export default function TabsLayout() {
  const { ready, session, profile } = useAuth();
  // On entering the app online, renew or revoke downloaded licences and tell the user about anything removed.
  const profileId = profile?.id;
  useEffect(() => {
    if (!profileId) return;
    void syncDownloads().then((notices) => {
      if (notices.length > 0)
        Alert.alert(
          t("downloadsRemoved"),
          notices.map((n) => `${n.title} — ${t("reason_" + n.reason)}`).join("\n"),
        );
    });
    void processScheduled();
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active") void processScheduled();
    });
    return () => sub.remove();
  }, [profileId]);
  useNotificationTaps();
  const { unread } = useUnread(Boolean(session));
  if (!ready) return <Loading />;
  // Guests land straight on the catalogue; only a signed-in account without a chosen profile is sent to pick one.
  if (session && !profile) return <Redirect href="/profiles" />;
  const kids = profile?.isKids ?? false;
  return (
    <Tabs
      screenListeners={{ tabPress: () => void Haptics.selectionAsync() }}
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.text,
        tabBarStyle: {
          backgroundColor: c.surface,
          borderTopColor: c.border,
          height: 64,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        tabBarBadgeStyle: { backgroundColor: c.primary, color: "#fff" },
        sceneStyle: { backgroundColor: c.bg },
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.muted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("home"),
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons name={focused ? "home" : "home-outline"} size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: t("explore"),
          href: kids ? null : undefined,
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons
              name={focused ? "compass" : "compass-outline"}
              size={size}
              color={String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="community"
        options={{
          title: t("community"),
          href: kids ? null : undefined,
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons
              name={focused ? "people" : "people-outline"}
              size={size}
              color={String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="downloads"
        options={{
          title: t("tabDownloads"),
          href: kids ? null : undefined,
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons
              name={focused ? "download" : "download-outline"}
              size={size}
              color={String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="kids"
        options={{
          title: t("kids"),
          href: kids ? undefined : null,
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons
              name={focused ? "happy" : "happy-outline"}
              size={size}
              color={String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="music"
        options={{
          title: t("music"),
          href: null,
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons
              name={focused ? "musical-notes" : "musical-notes-outline"}
              size={size}
              color={String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="me"
        options={{
          title: t("me"),
          tabBarBadge: unread > 0 ? (unread > 99 ? "99+" : unread) : undefined,
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons
              name={focused ? "person" : "person-outline"}
              size={size}
              color={String(color)}
            />
          ),
        }}
      />
    </Tabs>
  );
}
