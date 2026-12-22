import { useVideoPlayer } from "expo-video";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { absolute, api } from "./api";
import { useAuth } from "./auth";
import { t } from "./i18n";
import { c } from "./theme";

export interface Track {
  slug: string;
  title: string;
}
type Repeat = "off" | "all" | "one";
type Status = "idle" | "loading" | "ready" | "error";

interface Started {
  sessionId: string;
  manifestUrl: string;
}

interface Ctx {
  play: (tracks: Track[], opts?: { shuffle?: boolean }) => void;
  enqueue: (tracks: Track[]) => void;
  pause: () => void;
}
const MusicContext = createContext<Ctx | null>(null);
export const useMusic = () => useContext(MusicContext);

const MAX = 200;

/**
 * Audio-only queue that keeps playing in the background (lock-screen controls come from expo-video's now-playing
 * notification). Every track starts its own playback session, so rights, plan and stream limits are decided by the server.
 * The queue lives in memory only and is cleared when the profile changes.
 */
export function MusicProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const player = useVideoPlayer(null, (p) => {
    p.staysActiveInBackground = true;
    p.showNowPlayingNotification = true;
    p.timeUpdateEventInterval = 1;
  });
  const [queue, setQueue] = useState<Track[]>([]);
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<Repeat>("off");
  const [attempt, setAttempt] = useState(0);
  const session = useRef<string | null>(null);
  const live = useRef({ queue, index, shuffle, repeat });
  live.current = { queue, index, shuffle, repeat };

  const beat = useCallback(
    (end: boolean) => {
      const id = session.current;
      if (!id) return;
      void api("/api/playback/heartbeat", {
        sessionId: id,
        positionS: Math.max(0, Math.floor(player.currentTime)),
        durationS: player.duration > 0 ? Math.floor(player.duration) : null,
        end,
      }).catch(() => undefined);
    },
    [player],
  );

  const step = useCallback((dir: 1 | -1, auto: boolean) => {
    const { queue: q, index: i, shuffle: sh, repeat: rp } = live.current;
    if (q.length === 0) return;
    if (auto && rp === "one") {
      setAttempt((n) => n + 1);
      return;
    }
    let n = i + dir;
    if (sh && q.length > 1) {
      do n = Math.floor(Math.random() * q.length);
      while (n === i);
    }
    if (n >= q.length) {
      if (rp === "all" || !auto) n = 0;
      else {
        setPlaying(false);
        return;
      }
    }
    if (n < 0) n = q.length - 1;
    setIndex(n);
  }, []);

  const slug = index >= 0 ? queue[index]?.slug : undefined;
  useEffect(() => {
    if (!slug) return;
    let alive = true;
    setStatus("loading");
    api<Started>("/api/playback/session", { slug, audioOnly: true }).then(
      async (s) => {
        if (!alive) {
          void api("/api/playback/heartbeat", {
            sessionId: s.sessionId,
            positionS: 0,
            end: true,
          }).catch(() => undefined);
          return;
        }
        session.current = s.sessionId;
        await player.replaceAsync({
          uri: absolute(s.manifestUrl),
          metadata: {
            title: live.current.queue[live.current.index]?.title ?? "Shomerr",
            artist: "Shomerr",
          },
        });
        if (!alive) return;
        setStatus("ready");
        player.play();
      },
      () => alive && setStatus("error"),
    );
    return () => {
      alive = false;
      beat(true);
      session.current = null;
    };
  }, [slug, attempt, player, beat]);

  useEffect(() => {
    const subs = [
      player.addListener("playToEnd", () => step(1, true)),
      player.addListener("playingChange", ({ isPlaying }) => setPlaying(isPlaying)),
      player.addListener("statusChange", ({ status: st }) => st === "error" && setStatus("error")),
    ];
    const id = setInterval(() => {
      if (player.playing) beat(false);
    }, 20_000);
    return () => {
      subs.forEach((s) => s.remove());
      clearInterval(id);
    };
  }, [player, step, beat]);

  // A different profile must never inherit someone else's queue.
  useEffect(() => {
    setQueue([]);
    setIndex(-1);
    setStatus("idle");
    player.pause();
  }, [profile?.id, player]);

  const ctx = useMemo<Ctx>(
    () => ({
      play: (tracks, opts) => {
        if (tracks.length === 0) return;
        const list = tracks.slice(0, MAX);
        setQueue(list);
        setShuffle(Boolean(opts?.shuffle));
        setIndex(opts?.shuffle ? Math.floor(Math.random() * list.length) : 0);
        setAttempt((n) => n + 1);
      },
      enqueue: (tracks) => {
        setQueue((q) => {
          if (q.length === 0) setIndex(0);
          return [...q, ...tracks.filter((x) => !q.some((y) => y.slug === x.slug))].slice(0, MAX);
        });
      },
      pause: () => player.pause(),
    }),
    [player],
  );

  const track = index >= 0 ? queue[index] : undefined;
  return (
    <MusicContext.Provider value={ctx}>
      {children}
      {track ? (
        <MiniPlayer
          title={track.title}
          queue={queue}
          index={index}
          playing={playing}
          status={status}
          shuffle={shuffle}
          repeat={repeat}
          onToggle={() => {
            if (status === "error") return setAttempt((n) => n + 1);
            if (player.playing) player.pause();
            else player.play();
          }}
          onPrev={() => step(-1, false)}
          onNext={() => step(1, false)}
          onShuffle={() => setShuffle((x) => !x)}
          onRepeat={() => setRepeat((r) => (r === "off" ? "all" : r === "all" ? "one" : "off"))}
          onJump={setIndex}
          onRemove={(i) => {
            setQueue((q) => q.filter((_, j) => j !== i));
            setIndex((cur) =>
              i < cur ? cur - 1 : i === cur ? Math.min(cur, queue.length - 2) : cur,
            );
          }}
          onClear={() => {
            player.pause();
            setQueue([]);
            setIndex(-1);
            setStatus("idle");
          }}
        />
      ) : null}
    </MusicContext.Provider>
  );
}

function Ctl({
  label,
  text,
  onPress,
  active,
}: {
  label: string;
  text: string;
  onPress: () => void;
  active?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={{
        minWidth: 44,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 8,
        backgroundColor: active ? c.surface2 : "transparent",
      }}
    >
      <Text style={{ color: active ? c.primary : c.text, fontSize: 18 }}>{text}</Text>
    </Pressable>
  );
}

function MiniPlayer(p: {
  title: string;
  queue: Track[];
  index: number;
  playing: boolean;
  status: Status;
  shuffle: boolean;
  repeat: Repeat;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onShuffle: () => void;
  onRepeat: () => void;
  onJump: (i: number) => void;
  onRemove: (i: number) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const sub =
    p.status === "loading"
      ? t("musicLoading")
      : p.status === "error"
        ? t("musicError")
        : t("musicNowPlaying");
  return (
    <View
      accessibilityLabel={t("musicPlayer")}
      style={{
        backgroundColor: c.surface,
        borderTopWidth: 1,
        borderTopColor: c.border,
        padding: 8,
      }}
    >
      {open ? (
        <ScrollView style={{ maxHeight: 220 }} accessibilityLabel={t("musicQueue")}>
          {p.queue.map((q, i) => (
            <View key={q.slug} style={{ flexDirection: "row", alignItems: "center" }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => p.onJump(i)}
                style={{ flex: 1, minHeight: 44, justifyContent: "center" }}
              >
                <Text style={{ color: i === p.index ? c.primary : c.text }} numberOfLines={1}>
                  {i === p.index ? "▶ " : ""}
                  {q.title}
                </Text>
              </Pressable>
              <Ctl
                label={`${t("musicRemove")}: ${q.title}`}
                text="✕"
                onPress={() => p.onRemove(i)}
              />
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={p.onClear}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={{ color: c.text2 }}>{t("musicClear")}</Text>
          </Pressable>
        </ScrollView>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
          <Text style={{ color: c.text, fontWeight: "600" }} numberOfLines={1}>
            {p.title}
          </Text>
          <Text style={{ color: c.text2, fontSize: 12 }} numberOfLines={1}>
            {sub}
          </Text>
        </View>
        <Ctl label={t("musicPrev")} text="⏮" onPress={p.onPrev} />
        <Ctl
          label={p.playing ? t("musicPause") : t("musicPlay")}
          text={p.playing ? "⏸" : "▶"}
          onPress={p.onToggle}
        />
        <Ctl label={t("musicNext")} text="⏭" onPress={p.onNext} />
        <Ctl label={t("musicShuffle")} text="🔀" onPress={p.onShuffle} active={p.shuffle} />
        <Ctl
          label={t(
            p.repeat === "off"
              ? "musicRepeatOff"
              : p.repeat === "all"
                ? "musicRepeatAll"
                : "musicRepeatOne",
          )}
          text={p.repeat === "one" ? "🔂" : "🔁"}
          onPress={p.onRepeat}
          active={p.repeat !== "off"}
        />
        <Ctl
          label={t("musicQueue")}
          text={`☰ ${p.queue.length}`}
          onPress={() => setOpen((o) => !o)}
          active={open}
        />
      </View>
    </View>
  );
}
