import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { VideoPlayer } from "expo-video";
import { absolute } from "../lib/api";
import { locale, t } from "../lib/i18n";
import { c } from "../lib/theme";
import { cueAt, parseVtt, type Cue } from "../lib/vtt";

export interface SubtitleSource {
  locale: string;
  url: string;
}

/** Captions button + overlay. Sidecar WebVTT files are fetched and drawn over the video (expo-video only exposes in-manifest tracks). */
export function SubtitlePicker({
  player,
  subtitles,
}: {
  player: VideoPlayer;
  subtitles: SubtitleSource[];
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | null>(
    () => subtitles.find((s) => s.locale === locale)?.locale ?? null,
  );
  const [cues, setCues] = useState<Cue[]>([]);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    setFailed(false);
    setCues([]);
    const src = subtitles.find((s) => s.locale === active);
    if (!src) return;
    let alive = true;
    fetch(absolute(src.url))
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error("HTTP"))))
      .then((txt) => alive && setCues(parseVtt(txt)))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [active, subtitles]);

  useEffect(() => {
    if (!active) return;
    const sub = player.addListener("timeUpdate", ({ currentTime }) => setNow(currentTime));
    return () => sub.remove();
  }, [player, active]);

  if (subtitles.length === 0) return null;
  const cue = active ? cueAt(cues, now) : null;
  const choose = (l: string | null) => {
    setActive(l);
    setOpen(false);
  };
  return (
    <>
      {cue ? (
        <View
          pointerEvents="none"
          style={{ position: "absolute", insetInline: 16, insetBlockEnd: 64, alignItems: "center" }}
        >
          <Text
            accessibilityLiveRegion="polite"
            style={{
              color: "#fff",
              backgroundColor: "#000B",
              paddingHorizontal: 8,
              paddingVertical: 2,
              fontSize: 16,
              textAlign: "center",
            }}
          >
            {cue.text}
          </Text>
        </View>
      ) : null}
      <View style={{ position: "absolute", insetBlockStart: 60, insetInlineEnd: 8, gap: 6 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("captions")}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((o) => !o)}
          style={{ backgroundColor: "#000A", padding: 10, borderRadius: 8, minHeight: 44 }}
        >
          <Text style={{ color: c.text }}>
            {t("captions")}: {active ? active.toUpperCase() : t("captionsOff")}
          </Text>
        </Pressable>
        {open ? (
          <View style={{ backgroundColor: c.surface, borderRadius: 8, padding: 4 }}>
            {[{ locale: "", url: "" }, ...subtitles].map((s) => (
              <Pressable
                key={s.locale || "off"}
                accessibilityRole="radio"
                accessibilityState={{ selected: (active ?? "") === s.locale }}
                onPress={() => choose(s.locale || null)}
                style={{ padding: 12, minHeight: 44 }}
              >
                <Text style={{ color: (active ?? "") === s.locale ? c.primary : c.text }}>
                  {s.locale ? s.locale.toUpperCase() : t("captionsOff")}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {failed ? <Text style={{ color: c.danger }}>{t("captionsError")}</Text> : null}
      </View>
    </>
  );
}
