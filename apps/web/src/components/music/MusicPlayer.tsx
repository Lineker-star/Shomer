"use client";

import type Hls from "hls.js";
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

export interface Track {
  slug: string;
  title: string;
}
export type Repeat = "off" | "all" | "one";

export interface MusicLabels {
  region: string;
  play: string;
  pause: string;
  next: string;
  prev: string;
  shuffle: string;
  repeat: Record<Repeat, string>;
  queue: string;
  closeQueue: string;
  clear: string;
  remove: string;
  empty: string;
  loading: string;
  error: string;
  nowPlaying: string;
}

interface Ctx {
  play: (tracks: Track[], opts?: { shuffle?: boolean }) => void;
  enqueue: (tracks: Track[]) => void;
}
const MusicContext = createContext<Ctx | null>(null);
export const useMusic = () => useContext(MusicContext);

const KEY = "shomer.music.queue.v1";
const HEARTBEAT_MS = 20_000;
const btn =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-border bg-surface-2 px-3 text-sm hover:border-primary disabled:opacity-60";

/** Audio-only queue player that survives navigation (mounted once in the site layout). Access is decided by the server per track. */
export function MusicProvider({ labels, children }: { labels: MusicLabels; children: ReactNode }) {
  const audio = useRef<HTMLAudioElement>(null);
  const hls = useRef<Hls | null>(null);
  const session = useRef<{ id: string } | null>(null);
  const watched = useRef(0);
  const lastTick = useRef(0);
  const [queue, setQueue] = useState<Track[]>([]);
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<Repeat>("off");
  const [open, setOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  // Restore the queue (titles and slugs only; nothing private) but never auto-play.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as {
        queue: Track[];
        index: number;
        shuffle: boolean;
        repeat: Repeat;
      } | null;
      if (saved && Array.isArray(saved.queue)) {
        setQueue(saved.queue.slice(0, 200));
        setIndex(Math.min(saved.index, saved.queue.length - 1));
        setShuffle(Boolean(saved.shuffle));
        setRepeat(["off", "all", "one"].includes(saved.repeat) ? saved.repeat : "off");
      }
    } catch {
      /* ignore corrupt storage */
    }
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(KEY, JSON.stringify({ queue, index, shuffle, repeat }));
  }, [hydrated, queue, index, shuffle, repeat]);

  const beat = useCallback((end: boolean) => {
    const a = audio.current;
    const s = session.current;
    if (!a || !s) return;
    const body = JSON.stringify({
      sessionId: s.id,
      positionS: a.currentTime || 0,
      durationS: Number.isFinite(a.duration) && a.duration > 0 ? a.duration : undefined,
      end: end || undefined,
      watchedS: end ? Math.round(watched.current) : undefined,
    });
    if (end && navigator.sendBeacon)
      navigator.sendBeacon("/api/playback/heartbeat", new Blob([body], { type: "text/plain" }));
    else
      void fetch("/api/playback/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      });
  }, []);

  const track = index >= 0 ? queue[index] : undefined;
  const slug = track?.slug;
  const [attempt, setAttempt] = useState(0);

  // Start a session for the current track and attach its audio-only stream.
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setStatus("loading");
    (async () => {
      const res = await fetch("/api/playback/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, audioOnly: true }),
      }).catch(() => null);
      if (cancelled) return;
      if (!res || !res.ok) return setStatus("error");
      const s = (await res.json()) as { sessionId: string; manifestUrl: string };
      session.current = { id: s.sessionId };
      watched.current = 0;
      const a = audio.current!;
      const { default: HlsLib } = await import("hls.js");
      if (cancelled) return;
      const go = () => {
        setStatus("ready");
        void a.play().catch(() => setPlaying(false));
      };
      if (HlsLib.isSupported()) {
        const h = new HlsLib({ enableWorker: true });
        hls.current = h;
        h.on(HlsLib.Events.MANIFEST_PARSED, go);
        h.on(HlsLib.Events.ERROR, (_e, d) => {
          if (!d.fatal) return;
          if (d.type === HlsLib.ErrorTypes.NETWORK_ERROR) {
            const code = (d.response as { code?: number } | undefined)?.code;
            if (code === 403 || code === 410) setStatus("error");
            else h.startLoad();
          } else if (d.type === HlsLib.ErrorTypes.MEDIA_ERROR) h.recoverMediaError();
          else setStatus("error");
        });
        h.loadSource(s.manifestUrl);
        h.attachMedia(a);
      } else if (a.canPlayType("application/vnd.apple.mpegurl")) {
        a.src = s.manifestUrl;
        a.addEventListener("loadedmetadata", go, { once: true });
      } else setStatus("error");
    })();
    return () => {
      cancelled = true;
      if (session.current) beat(true);
      session.current = null;
      hls.current?.destroy();
      hls.current = null;
    };
  }, [slug, attempt, beat]);

  useEffect(() => {
    const id = setInterval(() => {
      if (audio.current && !audio.current.paused) beat(false);
    }, HEARTBEAT_MS);
    const unload = () => beat(true);
    window.addEventListener("pagehide", unload);
    return () => {
      clearInterval(id);
      window.removeEventListener("pagehide", unload);
    };
  }, [beat]);

  const step = useCallback(
    (dir: 1 | -1, auto = false) => {
      if (queue.length === 0) return;
      if (auto && repeat === "one") {
        if (audio.current) {
          audio.current.currentTime = 0;
          void audio.current.play();
        }
        return;
      }
      let n: number;
      if (shuffle && queue.length > 1) {
        do n = Math.floor(Math.random() * queue.length);
        while (n === index);
      } else n = index + dir;
      if (n >= queue.length) {
        if (repeat === "all" || !auto) n = 0;
        else return setPlaying(false);
      }
      if (n < 0) n = queue.length - 1;
      setIndex(n);
    },
    [queue.length, repeat, shuffle, index],
  );

  const ctx = useMemo<Ctx>(
    () => ({
      play: (tracks, opts) => {
        if (tracks.length === 0) return;
        const list = tracks.slice(0, 200);
        setQueue(list);
        setShuffle(Boolean(opts?.shuffle));
        setIndex(opts?.shuffle ? Math.floor(Math.random() * list.length) : 0);
        setAttempt((n) => n + 1);
      },
      enqueue: (tracks) =>
        setQueue((q) => {
          const next = [...q, ...tracks.filter((t) => !q.some((x) => x.slug === t.slug))].slice(
            0,
            200,
          );
          if (q.length === 0) setIndex(0);
          return next;
        }),
    }),
    [],
  );

  // Lock-screen / hardware media keys.
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    ms.metadata = track ? new MediaMetadata({ title: track.title, artist: "Shomerr" }) : null;
    ms.setActionHandler("play", () => void audio.current?.play());
    ms.setActionHandler("pause", () => audio.current?.pause());
    ms.setActionHandler("nexttrack", () => step(1));
    ms.setActionHandler("previoustrack", () => step(-1));
  }, [track, step]);

  const visible = queue.length > 0;
  return (
    <MusicContext.Provider value={ctx}>
      {children}
      {visible ? <div className="h-24" aria-hidden /> : null}
      <audio
        ref={audio}
        onPlay={() => {
          setPlaying(true);
          lastTick.current = Date.now();
        }}
        onPause={() => setPlaying(false)}
        onTimeUpdate={() => {
          const now = Date.now();
          if (!audio.current?.paused) watched.current += (now - lastTick.current) / 1000;
          lastTick.current = now;
        }}
        onEnded={() => step(1, true)}
      />
      {visible ? (
        <section
          aria-label={labels.region}
          className="fixed inset-x-0 bottom-14 z-40 border-t border-border bg-surface p-2 lg:bottom-0"
        >
          {open ? (
            <div className="mx-auto mb-2 max-h-64 max-w-3xl overflow-y-auto rounded-md border border-border bg-bg p-2">
              <div className="mb-1 flex items-center justify-between">
                <h2 className="text-sm font-semibold">{labels.queue}</h2>
                <button
                  type="button"
                  className={btn}
                  onClick={() => {
                    setQueue([]);
                    setIndex(-1);
                    setOpen(false);
                  }}
                >
                  {labels.clear}
                </button>
              </div>
              <ol className="grid gap-1">
                {queue.map((q, i) => (
                  <li key={q.slug} className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      className="min-h-11 flex-1 text-start text-sm underline-offset-2 hover:underline"
                      aria-current={i === index}
                      onClick={() => setIndex(i)}
                    >
                      {i === index ? "▶ " : ""}
                      {q.title}
                    </button>
                    <button
                      type="button"
                      className={btn}
                      aria-label={`${labels.remove}: ${q.title}`}
                      onClick={() => {
                        setQueue((cur) => cur.filter((_, j) => j !== i));
                        setIndex((cur) =>
                          i < cur ? cur - 1 : i === cur ? Math.min(cur, queue.length - 2) : cur,
                        );
                      }}
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
          <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1" aria-live="polite">
              <p className="truncate text-sm font-medium">{track?.title ?? labels.empty}</p>
              <p className="truncate text-xs text-text-2">
                {status === "loading"
                  ? labels.loading
                  : status === "error"
                    ? labels.error
                    : labels.nowPlaying}
              </p>
            </div>
            <button type="button" className={btn} onClick={() => step(-1)} aria-label={labels.prev}>
              ⏮
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => {
                if (status === "error") return setAttempt((n) => n + 1);
                const a = audio.current;
                if (a) void (a.paused ? a.play() : a.pause());
              }}
              aria-label={playing ? labels.pause : labels.play}
            >
              {playing ? "⏸" : "▶"}
            </button>
            <button type="button" className={btn} onClick={() => step(1)} aria-label={labels.next}>
              ⏭
            </button>
            <button
              type="button"
              className={btn}
              aria-pressed={shuffle}
              onClick={() => setShuffle((s) => !s)}
              aria-label={labels.shuffle}
            >
              🔀{shuffle ? "•" : ""}
            </button>
            <button
              type="button"
              className={btn}
              aria-label={labels.repeat[repeat]}
              onClick={() => setRepeat((r) => (r === "off" ? "all" : r === "all" ? "one" : "off"))}
            >
              {repeat === "one" ? "🔂" : "🔁"}
              {repeat === "off" ? "" : "•"}
            </button>
            <button
              type="button"
              className={btn}
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
              aria-label={open ? labels.closeQueue : labels.queue}
            >
              ☰ {queue.length}
            </button>
          </div>
        </section>
      ) : null}
    </MusicContext.Provider>
  );
}
