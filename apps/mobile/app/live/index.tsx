import { useRouter } from "expo-router";
import { FlatList, Pressable, Text, View } from "react-native";
import { Loading, Message, s } from "../../src/components/ui";
import { useCatalog } from "../../src/components/useCatalog";
import { useAuth } from "../../src/lib/auth";
import { locale, t } from "../../src/lib/i18n";
import { supabase } from "../../src/lib/supabase";
import { c } from "../../src/lib/theme";

interface LiveRow {
  slug: string;
  title: string;
  status: "scheduled" | "live" | "ended";
  starts_at: string;
}

/** Live events: a list of what is on now and coming up. Kids profiles never see this screen's content. */
export default function LiveList() {
  const router = useRouter();
  const { profile } = useAuth();
  const { state, retry } = useCatalog(async () => {
    const flag = await supabase
      .from("app_config")
      .select("value")
      .eq("key", "features.live_events")
      .maybeSingle();
    if (flag.error) throw new Error("network");
    if (flag.data?.value !== true) return { enabled: false as const, rows: [] as LiveRow[] };
    const { data, error } = await supabase
      .from("live_events")
      .select("slug,title,status,starts_at")
      .in("status", ["scheduled", "live"])
      .order("starts_at");
    if (error) throw new Error("network");
    return { enabled: true as const, rows: (data ?? []) as LiveRow[] };
  }, []);
  if (profile?.isKids) return <Message title={t("liveKids")} />;
  if (state.status === "loading") return <Loading />;
  if (state.status === "error")
    return (
      <Message
        title={state.offline ? t("offlineTitle") : t("errorTitle")}
        body={state.offline ? t("offlineBody") : t("errorBody")}
        action={t("retry")}
        onAction={retry}
      />
    );
  if (!state.data.enabled || state.data.rows.length === 0)
    return <Message title={t("liveEmpty")} body={t("liveEmptyBody")} />;
  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={[s.pad, { gap: 8 }]}
      data={state.data.rows}
      keyExtractor={(r) => r.slug}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: "/live/[slug]", params: { slug: item.slug } })}
          style={{
            minHeight: 56,
            padding: 12,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: c.border,
            backgroundColor: c.surface,
            justifyContent: "center",
          }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <Text style={{ color: c.text, flex: 1 }}>{item.title}</Text>
            <Text style={{ color: item.status === "live" ? c.primary : c.text2 }}>
              {item.status === "live"
                ? t("liveNow")
                : new Date(item.starts_at).toLocaleString(locale, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
            </Text>
          </View>
        </Pressable>
      )}
    />
  );
}
