import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useAuth } from "../../src/lib/auth";
import { c } from "../../src/lib/theme";
import { CatalogRails } from "../../src/components/CatalogRails";
import { ContinueRail } from "../../src/components/ContinueRail";
import { s } from "../../src/components/ui";
import { t } from "../../src/lib/i18n";

const RAILS = [
  { key: "new", title: t("railNew") },
  {
    key: "films",
    title: t("railFilms"),
    types: ["film", "documentary", "short", "teaching"] as const,
  },
  { key: "series", title: t("railSeries"), types: ["series"] as const },
  { key: "kids", title: t("kids"), types: ["kids_film", "kids_series"] as const },
  { key: "music", title: t("music"), types: ["music_video"] as const },
].map((r) => ({ ...r, types: r.types ? [...r.types] : undefined }));

export default function Home() {
  const router = useRouter();
  const { profile } = useAuth();
  const shortcuts = [
    { label: t("quickKids"), path: "/kids", icon: "🧒" },
    ...(profile?.isKids ? [] : [{ label: t("quickMusic"), path: "/music", icon: "🎵" }]),
    ...(profile?.isKids ? [] : [{ label: t("quickLive"), path: "/live", icon: "🔴" }]),
  ];
  return (
    <View style={s.screen}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 12 }}
      >
        {shortcuts.map((x) => (
          <Pressable
            key={x.path}
            accessibilityRole="button"
            onPress={() => {
              void Haptics.selectionAsync();
              router.push(x.path as "/kids");
            }}
            style={{
              minHeight: 44,
              paddingHorizontal: 18,
              borderRadius: 22,
              backgroundColor: c.surface2,
              justifyContent: "center",
            }}
          >
            <Text style={{ color: c.text, fontWeight: "600" }}>
              {x.icon} {x.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <ContinueRail />
      <View style={{ flex: 1 }}>
        <CatalogRails rails={RAILS} />
      </View>
    </View>
  );
}
