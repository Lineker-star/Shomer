import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { Button, Loading, Message, s } from "../src/components/ui";
import { useAuth } from "../src/lib/auth";
import { locale, t } from "../src/lib/i18n";
import { supabase } from "../src/lib/supabase";
import { c, space } from "../src/lib/theme";

interface Row {
  id: string;
  payload: { key?: string; slug?: string; name?: string } | null;
  read_at: string | null;
  created_at: string;
}

const KNOWN = ["welcome", "renewal3d", "renewal1d", "liveSoon", "newTitle"];

export default function Notifications() {
  const router = useRouter();
  const { session } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    const { data, error } = await supabase
      .from("notifications")
      .select("id,payload,read_at,created_at")
      .order("created_at", { ascending: false })
      .limit(50);
    setFailed(Boolean(error));
    if (!error) setRows((data ?? []) as unknown as Row[]);
    setBusy(false);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const text = (r: Row) => {
    const key = r.payload?.key ?? "";
    return KNOWN.includes(key)
      ? t(`notif_${key}`, { title: r.payload?.name ?? "" })
      : t("notif_unknown");
  };

  async function markAll() {
    if (!session) return;
    void Haptics.selectionAsync();
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("account_id", session.user.id)
      .is("read_at", null);
    await load();
  }

  async function open(r: Row) {
    void Haptics.selectionAsync();
    if (!r.read_at) {
      setRows((cur) =>
        cur
          ? cur.map((x) => (x.id === r.id ? { ...x, read_at: new Date().toISOString() } : x))
          : cur,
      );
      void supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", r.id);
    }
    if (r.payload?.slug)
      router.push({ pathname: "/title/[slug]", params: { slug: r.payload.slug } });
    else if (r.payload?.key === "liveSoon") router.push("/live");
  }

  if (rows === null && !failed) return <Loading />;
  if (rows === null)
    return (
      <Message
        title={t("errorTitle")}
        body={t("errorBody")}
        action={t("retry")}
        onAction={() => void load()}
      />
    );
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  return (
    <FlatList
      style={s.screen}
      data={rows}
      keyExtractor={(r) => r.id}
      refreshControl={
        <RefreshControl refreshing={busy} onRefresh={() => void load()} tintColor={c.primary} />
      }
      contentContainerStyle={{ padding: space.lg, gap: space.sm, flexGrow: 1 }}
      ListHeaderComponent={
        rows.some((r) => !r.read_at) ? (
          <Button
            label={t("markAllRead")}
            kind="ghost"
            onPress={() => void markAll()}
            style={{ marginBlockEnd: space.sm }}
          />
        ) : undefined
      }
      ListEmptyComponent={<Message title={t("noNotifications")} body={t("noNotificationsBody")} />}
      renderItem={({ item }) => (
        <Pressable
          onPress={() => void open(item)}
          accessibilityRole="button"
          style={{
            flexDirection: "row",
            gap: space.md,
            padding: space.lg,
            minHeight: 64,
            borderRadius: 14,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            alignItems: "center",
          }}
        >
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: item.read_at ? "transparent" : c.primary,
            }}
          />
          <View style={{ flex: 1 }}>
            <Text style={[s.text, !item.read_at && { fontWeight: "700" }]}>{text(item)}</Text>
            <Text style={[s.muted, { textAlign: "left" }]}>
              {fmt.format(new Date(item.created_at))}
            </Text>
          </View>
          {item.payload?.slug ? (
            <Ionicons name="chevron-forward" size={18} color={c.muted} />
          ) : null}
        </Pressable>
      )}
    />
  );
}
