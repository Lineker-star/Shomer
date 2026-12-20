import { useLocalSearchParams, useRouter } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect } from "react";
import { View } from "react-native";
import { Button, Message } from "../../src/components/ui";
import { markPlayed, stateOf, useDownloads } from "../../src/lib/downloads";
import { t } from "../../src/lib/i18n";

/** Plays a downloaded file only while its licence is playable (not expired, revoked, or overdue for a sync). */
export default function OfflinePlayer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items } = useDownloads();
  const router = useRouter();
  const item = items.find((i) => i.licenceId === id);
  const playable = item?.status === "done" && stateOf(item) === "playable";
  const player = useVideoPlayer(playable && item ? { uri: item.fileUri } : null, (p) => {
    p.play();
  });
  useEffect(() => {
    if (playable) void markPlayed(String(id));
  }, [playable, id]);
  if (!item || !playable)
    return (
      <Message
        title={t("licenceExpired")}
        body={t("licenceExpiredBody")}
        action={t("back")}
        onAction={() => router.back()}
      />
    );
  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <VideoView
        player={player}
        style={{ flex: 1 }}
        nativeControls
        allowsPictureInPicture
        contentFit="contain"
      />
      <Button
        label={t("back")}
        kind="ghost"
        onPress={() => router.back()}
        style={{ position: "absolute", insetBlockStart: 8, insetInlineEnd: 8 }}
      />
    </View>
  );
}
