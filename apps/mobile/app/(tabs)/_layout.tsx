import { Redirect, Tabs } from "expo-router";
import { Loading } from "../../src/components/ui";
import { useAuth } from "../../src/lib/auth";
import { t } from "../../src/lib/i18n";
import { c } from "../../src/lib/theme";

export default function TabsLayout() {
  const { ready, session, profile } = useAuth();
  if (!ready) return <Loading />;
  if (!session) return <Redirect href="/sign-in" />;
  if (!profile) return <Redirect href="/profiles" />;
  const kids = profile.isKids;
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.text,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.muted,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("home") }} />
      <Tabs.Screen
        name="explore"
        options={{ title: t("explore"), href: kids ? null : undefined }}
      />
      <Tabs.Screen name="kids" options={{ title: t("kids") }} />
      <Tabs.Screen name="music" options={{ title: t("music"), href: kids ? null : undefined }} />
      <Tabs.Screen name="me" options={{ title: t("me") }} />
    </Tabs>
  );
}
