import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Image, Pressable, ScrollView, Share, Text, View } from "react-native";
import { Button, Loading, Message, s } from "../../src/components/ui";
import { useCatalog } from "../../src/components/useCatalog";
import { API_URL } from "../../src/lib/config";
import { getDetail } from "../../src/lib/catalog";
import { locale, t } from "../../src/lib/i18n";
import { c } from "../../src/lib/theme";

export default function TitleScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const { state, retry } = useCatalog((v) => getDetail(String(slug), v), [slug]);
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
  if (!state.data) return <Message title={t("notFound")} body={t("notFoundBody")} />;
  const { card, synopsis, episodes } = state.data;
  const play = (episodeId?: string) =>
    router.push({
      pathname: "/watch/[slug]",
      params: {
        slug: card.slug,
        ...(episodeId ? { episodeId } : {}),
        ...(card.type === "music_video" ? { music: "1" } : {}),
      },
    });
  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.pad, { gap: 12 }]}>
      <Stack.Screen options={{ title: card.title }} />
      {card.imageUrl ? (
        <Image
          source={{ uri: card.imageUrl }}
          style={{ width: "100%", height: 220, borderRadius: 12 }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : null}
      <Text style={s.h1}>{card.title}</Text>
      <Text style={s.muted}>
        {[
          card.year,
          card.ageRating === "all" ? t("allAges") : `${card.ageRating}+`,
          card.isFree ? t("free") : t("premium"),
        ]
          .filter(Boolean)
          .join(" · ")}
      </Text>
      {synopsis ? <Text style={s.text}>{synopsis}</Text> : null}
      {episodes.length === 0 ? <Button label={t("play")} onPress={() => play()} /> : null}
      <Button
        label={t("share")}
        kind="ghost"
        onPress={() =>
          void Share.share({ message: `${card.title} — ${API_URL}/${locale}/title/${card.slug}` })
        }
      />
      {episodes.map((e) => (
        <Pressable
          key={e.id}
          accessibilityRole="button"
          onPress={() => play(e.id)}
          style={{
            minHeight: 56,
            padding: 12,
            borderRadius: 10,
            backgroundColor: c.surface,
            justifyContent: "center",
          }}
        >
          <View>
            <Text style={s.text}>{t("episodeLabel", { season: e.season, number: e.number })}</Text>
            <Text style={s.muted}>{e.title}</Text>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}
