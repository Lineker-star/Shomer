import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as Linking from "expo-linking";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState, type ComponentProps } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { MyListRail } from "../../src/components/MyListRail";
import { Button, s } from "../../src/components/ui";
import { API_URL, STORE_BUILD } from "../../src/lib/config";
import { useAuth } from "../../src/lib/auth";
import { locale, t } from "../../src/lib/i18n";
import { useUnread } from "../../src/lib/notify";
import { c, mode, saveMode, space } from "../../src/lib/theme";

type Icon = ComponentProps<typeof Ionicons>["name"];

/** One tappable row of a settings group, like the system Settings app. */
function Row({
  icon,
  label,
  onPress,
  badge,
  detail,
  danger,
}: {
  icon: Icon;
  label: string;
  onPress: () => void;
  badge?: number;
  detail?: string;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      android_ripple={{ color: c.surface2 }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        minHeight: 56,
        paddingHorizontal: space.lg,
        backgroundColor: pressed ? c.surface2 : "transparent",
      })}
    >
      <Ionicons name={icon} size={22} color={danger ? c.danger : c.primary} />
      <Text style={[s.text, { flex: 1 }, danger && { color: c.danger }]}>{label}</Text>
      {detail ? <Text style={{ color: c.muted, fontSize: 14 }}>{detail}</Text> : null}
      {badge && badge > 0 ? (
        <View
          style={{
            minWidth: 22,
            height: 22,
            borderRadius: 11,
            paddingHorizontal: 6,
            backgroundColor: c.primary,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "#fff", fontSize: 12, fontWeight: "700" }}>
            {badge > 99 ? "99+" : badge}
          </Text>
        </View>
      ) : null}
      <Ionicons
        name="chevron-forward"
        size={18}
        color={c.muted}
        style={{ transform: [{ scaleX: locale === "ar" ? -1 : 1 }] }}
      />
    </Pressable>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const items = Array.isArray(children) ? children : [children];
  return (
    <View style={{ gap: space.sm }}>
      <Text
        style={{
          color: c.muted,
          fontSize: 13,
          fontWeight: "600",
          textTransform: "uppercase",
          paddingHorizontal: space.xs,
        }}
      >
        {title}
      </Text>
      <View
        style={{
          backgroundColor: c.surface,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: c.border,
          overflow: "hidden",
        }}
      >
        {items.filter(Boolean).map((child, i) => (
          <View key={i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: c.border } : undefined}>
            {child}
          </View>
        ))}
      </View>
    </View>
  );
}

export default function Me() {
  const { session, profile, signOut } = useAuth();
  const router = useRouter();
  const [chosen, setChosen] = useState(mode);
  const { unread, refresh } = useUnread(Boolean(session));
  useFocusEffect(useCallback(() => refresh(), [refresh]));
  if (!session)
    return (
      <ScrollView style={s.screen} contentContainerStyle={{ padding: space.lg, gap: space.xl }}>
        <View style={{ alignItems: "center", gap: space.md, paddingBlock: space.xl }}>
          <Ionicons name="person-circle-outline" size={84} color={c.primary} />
          <Text style={s.h1}>{t("guestTitle")}</Text>
          <Text style={s.muted}>{t("guestBody")}</Text>
          <Button
            label={t("signIn")}
            onPress={() => router.push("/sign-in")}
            style={{ alignSelf: "stretch" }}
          />
          <Button
            label={t("createAccount")}
            kind="ghost"
            onPress={() => void Linking.openURL(`${API_URL}/${locale}/sign-up`)}
            style={{ alignSelf: "stretch" }}
          />
        </View>
        <Group title={t("appSection")}>
          <Row
            icon={chosen === "dark" ? "sunny-outline" : "moon-outline"}
            label={chosen === "dark" ? t("useLightMode") : t("useDarkMode")}
            onPress={() => {
              const next = chosen === "dark" ? "light" : "dark";
              saveMode(next);
              setChosen(next);
            }}
          />
        </Group>
      </ScrollView>
    );
  return (
    <ScrollView style={s.screen} contentContainerStyle={{ padding: space.lg, gap: space.xl }}>
      <View style={{ alignItems: "center", gap: 4, paddingBlock: space.sm }}>
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            backgroundColor: c.primary,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "#fff", fontSize: 30, fontWeight: "700" }}>
            {[...(profile?.name ?? "?")][0]?.toUpperCase()}
          </Text>
        </View>
        <Text style={s.h1}>{profile?.name}</Text>
        <Text style={s.muted}>{session?.user.email}</Text>
      </View>
      <Group title={t("library")}>
        <Row
          icon="download-outline"
          label={t("downloads")}
          onPress={() => router.push("/downloads")}
        />
        <Row icon="radio-outline" label={t("liveEvents")} onPress={() => router.push("/live")} />
      </Group>
      <MyListRail />
      <Group title={t("accountSection")}>
        <Row
          icon="notifications-outline"
          label={t("notifications")}
          badge={unread}
          onPress={() => router.push("/notifications")}
        />
        <Row
          icon="people-outline"
          label={t("switchProfile")}
          onPress={() => router.push("/profiles")}
        />
        <Row
          icon="card-outline"
          label={STORE_BUILD ? t("manageOnWebsite") : t("manageBilling")}
          onPress={() => void Linking.openURL(`${API_URL}/${locale}/account/billing`)}
        />
      </Group>
      <Group title={t("appSection")}>
        <Row
          icon={chosen === "dark" ? "sunny-outline" : "moon-outline"}
          label={chosen === "dark" ? t("useLightMode") : t("useDarkMode")}
          onPress={() => {
            const next = chosen === "dark" ? "light" : "dark";
            saveMode(next);
            setChosen(next);
          }}
        />
        <Row icon="log-out-outline" label={t("signOut")} danger onPress={() => void signOut()} />
      </Group>
      {chosen !== mode ? <Text style={s.muted}>{t("themeRestart")}</Text> : null}
    </ScrollView>
  );
}
