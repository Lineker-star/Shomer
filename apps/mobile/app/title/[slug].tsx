import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Image, Pressable, ScrollView, Share, Text, View } from "react-native";
import { scheduleDownload, startDownload } from "../../src/lib/downloads";
import { Button, Loading, Message, s } from "../../src/components/ui";
import { useCatalog } from "../../src/components/useCatalog";
import { API_URL } from "../../src/lib/config";
import { useAuth } from "../../src/lib/auth";
import { useSignInGate } from "../../src/lib/gate";
import { getDetail, isInMyList, setInMyList } from "../../src/lib/catalog";
import { locale, t } from "../../src/lib/i18n";
import { useMusic } from "../../src/lib/music";
import { c } from "../../src/lib/theme";

export default function TitleScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const music = useMusic();
  const { state, retry } = useCatalog((v) => getDetail(String(slug), v), [slug]);
  const { profile } = useAuth();
  const gate = useSignInGate();
  const [inList, setInList] = useState<boolean | null>(null);
  useEffect(() => {
    if (!profile) return;
    isInMyList(profile.id, String(slug)).then(setInList, () => setInList(null));
  }, [profile?.id, slug]);
  const toggleList = async () => {
    if (!gate(t("signInToSave"))) return;
    if (!profile || inList === null) return;
    try {
      await setInMyList(profile.id, String(slug), !inList);
      setInList(!inList);
    } catch {
      Alert.alert(t("myListError"));
    }
  };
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
  const play = (episodeId?: string, audioOnly = false) =>
    gate(t("signInToWatch")) &&
    router.push({
      pathname: "/watch/[slug]",
      params: {
        slug: card.slug,
        ...(episodeId ? { episodeId } : {}),
        ...(card.type === "music_video" ? { music: "1" } : {}),
        ...(audioOnly ? { audio: "1" } : {}),
      },
    });
  const download = async (episodeId?: string, subtitle?: string) => {
    if (!gate(t("signInToDownload"))) return;
    const r = await startDownload({ slug: card.slug, episodeId, title: card.title, subtitle });
    if (r.ok)
      Alert.alert(t("downloadStarted"), t("downloadStartedBody"), [
        { text: t("viewDownloads"), onPress: () => router.push("/downloads") },
        { text: t("ok") },
      ]);
    else
      Alert.alert(
        t("downloadNotPossible"),
        t(`dlErr_${r.error === "DENIED" ? (r.code ?? "DENIED") : r.error}`),
      );
  };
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
      {card.type === "music_video" ? (
        <>
          <Button label={t("audioOnly")} kind="ghost" onPress={() => play(undefined, true)} />
          <Button
            label={t("musicPlayQueue")}
            kind="ghost"
            onPress={() => music?.play([{ slug: card.slug, title: card.title }])}
          />
          <Button
            label={t("musicAddQueue")}
            kind="ghost"
            onPress={() => {
              music?.enqueue([{ slug: card.slug, title: card.title }]);
              Alert.alert(t("musicAdded"));
            }}
          />
        </>
      ) : null}
      {episodes.length === 0 ? (
        <Button label={t("download")} kind="ghost" onPress={() => void download()} />
      ) : null}
      {episodes.length === 0 ? (
        <Button
          label={t("downloadTonight")}
          kind="ghost"
          onPress={() => {
            void scheduleDownload({ slug: card.slug, title: card.title });
            Alert.alert(t("scheduledTonight"), t("scheduledBody"));
          }}
        />
      ) : null}
      {inList !== null || !profile ? (
        <Button
          label={inList && profile ? t("removeFromMyList") : t("addToMyList")}
          kind="ghost"
          onPress={() => void toggleList()}
        />
      ) : null}
      <Button
        label={t("share")}
        kind="ghost"
        onPress={() =>
          void Share.share({ message: `${card.title} — ${API_URL}/${locale}/title/${card.slug}` })
        }
      />
      {episodes.map((e) => (
        <View
          key={e.id}
          style={{
            flexDirection: "row",
            alignItems: "center",
            borderRadius: 10,
            backgroundColor: c.surface,
          }}
        >
          <Pressable
            accessibilityRole="button"
            onPress={() => play(e.id)}
            style={{ flex: 1, minHeight: 56, padding: 12, justifyContent: "center" }}
          >
            <Text style={s.text}>{t("episodeLabel", { season: e.season, number: e.number })}</Text>
            <Text style={s.muted}>{e.title}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("download")}
            onPress={() =>
              void download(e.id, t("episodeLabel", { season: e.season, number: e.number }))
            }
            style={{
              minHeight: 48,
              minWidth: 48,
              padding: 12,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: c.primary }}>{t("download")}</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}
