import { useRouter } from "expo-router";
import { FlatList, View } from "react-native";
import { listContinue } from "../lib/catalog";
import { useAuth } from "../lib/auth";
import { t } from "../lib/i18n";
import { c } from "../lib/theme";
import { Poster, Section } from "./ui";
import { useCatalog } from "./useCatalog";

/** "Continue watching": hidden while loading, on error (the rails below carry the error state) or when empty. */
export function ContinueRail() {
  const { profile } = useAuth();
  const router = useRouter();
  const { state } = useCatalog(
    (v) => (profile ? listContinue(profile.id, v) : Promise.resolve([])),
    [],
  );
  if (state.status !== "ready" || state.data.length === 0) return null;
  return (
    <Section title={t("continueWatching")}>
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={state.data}
        keyExtractor={(i) => `${i.card.slug}:${i.episodeId ?? ""}`}
        renderItem={({ item }) => (
          <View>
            <Poster
              card={item.card}
              onPress={() =>
                router.push({
                  pathname: "/watch/[slug]",
                  params: {
                    slug: item.card.slug,
                    ...(item.episodeId ? { episodeId: item.episodeId } : {}),
                  },
                })
              }
            />
            <View
              accessibilityLabel={t("progressPercent", { n: item.percent })}
              style={{ height: 4, borderRadius: 2, backgroundColor: c.surface, marginTop: 4 }}
            >
              <View
                style={{
                  width: `${item.percent}%`,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: c.primary,
                }}
              />
            </View>
          </View>
        )}
      />
    </Section>
  );
}
