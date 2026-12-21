import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { AudioTrack, VideoPlayer } from "expo-video";
import { t } from "../lib/i18n";
import { c } from "../lib/theme";

/** Audio-language picker, shown only when the stream really carries more than one audio track. */
export function AudioPicker({ player }: { player: VideoPlayer }) {
  const [tracks, setTracks] = useState<AudioTrack[]>(player.availableAudioTracks);
  const [current, setCurrent] = useState<AudioTrack | null>(player.audioTrack);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const a = player.addListener("availableAudioTracksChange", (p) =>
      setTracks(p.availableAudioTracks),
    );
    const b = player.addListener("audioTrackChange", (p) => setCurrent(p.audioTrack));
    return () => {
      a.remove();
      b.remove();
    };
  }, [player]);
  if (tracks.length < 2) return null;
  const name = (x: AudioTrack) => x.label || x.language || x.id;
  return (
    <View style={{ position: "absolute", insetBlockStart: 120, insetInlineEnd: 8, gap: 6 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("audioLanguage")}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={{ backgroundColor: "#000A", padding: 10, borderRadius: 8, minHeight: 44 }}
      >
        <Text style={{ color: "#fff" }}>
          {t("audioLanguage")}: {current ? name(current) : "—"}
        </Text>
      </Pressable>
      {open ? (
        <View style={{ backgroundColor: c.surface, borderRadius: 8, padding: 4 }}>
          {tracks.map((x) => (
            <Pressable
              key={x.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: current?.id === x.id }}
              onPress={() => {
                player.audioTrack = x;
                setOpen(false);
              }}
              style={{ padding: 12, minHeight: 44 }}
            >
              <Text style={{ color: current?.id === x.id ? c.primary : c.text }}>{name(x)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
