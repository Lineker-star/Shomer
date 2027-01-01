"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { type CaptionStyle, DEFAULT_CAPTION_STYLE, parseCaptionStyle } from "@shomer/core";
import { CaptionSettings, type CaptionStyleLabels } from "./CaptionSettings";

export interface PlayerLabels {
  region: string;
  loading: string;
  play: string;
  pause: string;
  back10: string;
  forward10: string;
  mute: string;
  unmute: string;
  volume: string;
  seek: string;
  fullscreen: string;
  pip: string;
  speed: string;
  quality: string;
  auto: string;
  captions: string;
  captionsOff: string;
  captionStyle: CaptionStyleLabels;
  audioTrack: string;
  help: string;
  helpTitle: string;
  helpClose: string;
  shortcuts: string;
  skipIntro: string;
  nextEpisode: string;
  nextIn: string;
  cancel: string;
  testMode: string;
  cast: string;
  casting: string;
  castFailed: string;
  drmTest: string;
  retry: string;
  errorTitle: string;
  dataUse: string;
  dataSaver: string;
  errors: Record<string, string>;
}

interface SessionInfo {
  sessionId: string;
  manifestUrl: string;
  direct?: boolean;
  testMode: boolean;
  drm?: {
    testMode: boolean;
    systems: {
      widevine?: { licenseUrl: string };
      playready?: { licenseUrl: string };
      fairplay?: { licenseUrl: string; certificateUrl: string };
    };
    token: string;
  } | null;
  maxQuality: string;
  watermark: boolean;
  resumeAt: number;
  durationS: number | null;
  subtitles: { locale: string; url: string }[];
  thumbnailsUrl?: string | null;
  markers: { introStart: number | null; introEnd: number | null; creditsStart: number | null };
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const HEARTBEAT_MS = 20_000;
const CAPTION_KEY = "shomer-captions";

interface ThumbCue {
  start: number;
  end: number;
  x: number;
  y: number;
  w: number;
  h: number;
}
const clock = (s: string) => s.split(":").reduce((a, p) => a * 60 + Number(p), 0);
/** Parses a thumbnail sprite VTT (cue payload: `sprite.jpg#xywh=x,y,w,h`). */
function parseThumbs(vtt: string): { cues: ThumbCue[]; image: string | null } {
  const cues: ThumbCue[] = [];
  let image: string | null = null;
  const lines = vtt.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\S+) --> (\S+)/.exec(lines[i]!);
    const p = /^(.+)#xywh=(\d+),(\d+),(\d+),(\d+)/.exec(lines[i + 1] ?? "");
    if (!m || !p) continue;
    image ??= p[1]!;
    cues.push({
      start: clock(m[1]!),
      end: clock(m[2]!),
      x: +p[2]!,
      y: +p[3]!,
      w: +p[4]!,
      h: +p[5]!,
    });
  }
  return { cues, image };
}

type DrmInfo = NonNullable<SessionInfo["drm"]>;
/** hls.js EME configuration from the server-issued DRM config; the licence token travels as a Bearer header. */
function drmSystemsFor(d: DrmInfo) {
  const auth = (xhr: XMLHttpRequest) => xhr.setRequestHeader("Authorization", `Bearer ${d.token}`);
  const out: Record<string, unknown> = {};
  if (d.systems.widevine)
    out["com.widevine.alpha"] = {
      licenseUrl: d.systems.widevine.licenseUrl,
      licenseXhrSetup: auth,
    };
  if (d.systems.playready)
    out["com.microsoft.playready"] = {
      licenseUrl: d.systems.playready.licenseUrl,
      licenseXhrSetup: auth,
    };
  if (d.systems.fairplay)
    out["com.apple.fps"] = {
      licenseUrl: d.systems.fairplay.licenseUrl,
      serverCertificateUrl: d.systems.fairplay.certificateUrl,
      licenseXhrSetup: auth,
    };
  return out;
}

function thumbStyle(t: { cues: ThumbCue[]; src: string }, at: number) {
  const c = t.cues.find((x) => at >= x.start && at < x.end) ?? t.cues[t.cues.length - 1]!;
  return {
    width: c.w,
    height: c.h,
    backgroundImage: `url(${t.src})`,
    backgroundPosition: `-${c.x}px -${c.y}px`,
  };
}

interface CastWindow {
  __onGCastApiAvailable?: (ok: boolean) => void;
  // The Cast SDK is untyped; only the calls used below are described.
  cast?: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  chrome?: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}
function loadCastSdk(): Promise<void> {
  const w = window as unknown as CastWindow;
  if (w.cast?.framework) return Promise.resolve();
  return new Promise((resolve, reject) => {
    w.__onGCastApiAvailable = (ok) => (ok ? resolve() : reject(new Error("cast")));
    const el = document.createElement("script");
    el.src = "https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1";
    el.onerror = () => reject(new Error("cast"));
    document.head.appendChild(el);
  });
}
const btn =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-md bg-surface-2 px-3 text-sm text-text hover:bg-border focus-visible:outline-2";

function fmt(s: number): string {
  if (!Number.isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

/** Accessible web player: hls.js (native HLS on Safari), custom controls, heartbeat + progress, Data Saver cap. */
export function Player(props: {
  slug: string;
  episodeId: string | null;
  title: string;
  labels: PlayerLabels;
  locale: string;
  subtitleLocale: string | null;
  dataSaver: boolean;
  watermarkId: string;
  allowSpeed: boolean;
  /** Next episode (series): href of its watch page. */
  nextHref: string | null;
  autoplayNext: boolean;
  /** Music audio-only rendition (saves data). The server still decides whether it is allowed. */
  audioOnly?: boolean;
}) {
  const { labels: L } = props;
  const video = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const hls = useRef<Hls | null>(null);
  const info = useRef<SessionInfo | null>(null);
  const watched = useRef(0);
  const lastTick = useRef(0);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [errCode, setErrCode] = useState("generic");
  const [meta, setMeta] = useState<SessionInfo | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [muted, setMuted] = useState(false);
  const [vol, setVol] = useState(1);
  const [rate, setRate] = useState(1);
  const [levels, setLevels] = useState<{ index: number; height: number; bitrate: number }[]>([]);
  const [level, setLevel] = useState(-1);
  const [cap, setCap] = useState("");
  const [audioTracks, setAudioTracks] = useState<{ index: number; label: string }[]>([]);
  const [audioIdx, setAudioIdx] = useState(0);
  const [help, setHelp] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [wm, setWm] = useState({ x: 8, y: 8 });
  const [attempt, setAttempt] = useState(0);
  const [castMsg, setCastMsg] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<{ cues: ThumbCue[]; src: string } | null>(null);
  const [tapFx, setTapFx] = useState<{ side: "l" | "r"; n: number } | null>(null);
  const tapRef = useRef<{ t: number; side: "l" | "r"; n: number; timer: number | null }>({
    t: 0,
    side: "l",
    n: 0,
    timer: null,
  });
  const [hover, setHover] = useState<{ pct: number; t: number } | null>(null);
  const thumbsTried = useRef(false);
  const [capStyle, setCapStyle] = useState<CaptionStyle>(DEFAULT_CAPTION_STYLE);
  const [capOpen, setCapOpen] = useState(false);

  // The caption look is kept per device: a good size on a phone is not the right one on a TV.
  useEffect(() => {
    try {
      setCapStyle(parseCaptionStyle(localStorage.getItem(CAPTION_KEY)));
    } catch {
      // Storage is blocked: the defaults apply.
    }
  }, []);
  function changeCapStyle(next: CaptionStyle) {
    setCapStyle(next);
    try {
      localStorage.setItem(CAPTION_KEY, JSON.stringify(next));
    } catch {
      // Storage is blocked: the choice lasts until the page is closed.
    }
  }

  // Seek previews load lazily on first hover; a missing sprite just means no preview.
  function loadThumbs() {
    const url = meta?.thumbnailsUrl;
    if (!url || thumbsTried.current) return;
    thumbsTried.current = true;
    void fetch(url)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error("none"))))
      .then((txt) => {
        const { cues, image } = parseThumbs(txt);
        if (cues.length && image)
          setThumbs({ cues, src: new URL(image, new URL(url, location.href)).toString() });
      })
      .catch(() => undefined);
  }

  const send = useCallback((end: boolean) => {
    const v = video.current;
    const i = info.current;
    if (!v || !i) return;
    const body = JSON.stringify({
      sessionId: i.sessionId,
      positionS: v.currentTime || 0,
      durationS: Number.isFinite(v.duration) && v.duration > 0 ? v.duration : undefined,
      end: end || undefined,
      watchedS: end ? Math.round(watched.current) : undefined,
    });
    if (end && navigator.sendBeacon) {
      navigator.sendBeacon("/api/playback/heartbeat", new Blob([body], { type: "text/plain" }));
    } else {
      void fetch("/api/playback/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).then((r) => {
        if (r.status === 403) {
          video.current?.pause();
          setErrCode("SCREEN_TIME_LIMIT");
          setState("error");
        } else if (r.status === 410) {
          setErrCode("SESSION_ENDED");
          setState("error");
        }
      });
    }
  }, []);

  // Start a session (the server decides access), then attach the stream.
  useEffect(() => {
    let cancelled = false;
    setState("loading");
    (async () => {
      const res = await fetch("/api/playback/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: props.slug,
          episodeId: props.episodeId,
          audioOnly: props.audioOnly ?? false,
        }),
      }).catch(() => null);
      if (cancelled) return;
      if (!res) {
        setErrCode("NETWORK");
        return setState("error");
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrCode(data?.error?.code ?? "generic");
        return setState("error");
      }
      const s = data as SessionInfo;
      info.current = s;
      setMeta(s);
      setCap(s.maxQuality);
      const v = video.current!;
      const { default: HlsLib } = await import("hls.js");
      if (cancelled) return;
      const onLoaded = () => {
        if (s.resumeAt > 0) v.currentTime = s.resumeAt;
        setState("ready");
      };
      if (s.direct) {
        // The original uploaded file plays as is (no HLS ladder): the browser streams it with range requests.
        v.src = s.manifestUrl;
        v.addEventListener("loadedmetadata", onLoaded, { once: true });
        v.addEventListener(
          "error",
          () => {
            setErrCode("UNSUPPORTED");
            setState("error");
          },
          { once: true },
        );
      } else if (HlsLib.isSupported()) {
        const drmCfg = s.drm && !s.drm.testMode ? drmSystemsFor(s.drm) : null;
        const h = new HlsLib({
          capLevelToPlayerSize: true,
          enableWorker: true,
          ...(drmCfg ? { emeEnabled: true, drmSystems: drmCfg } : {}),
        });
        hls.current = h;
        h.on(HlsLib.Events.MANIFEST_PARSED, (_e, m) => {
          setLevels(m.levels.map((l, index) => ({ index, height: l.height, bitrate: l.bitrate })));
          // Slow or metered mobile networks (common on 2G/3G): start light and cap at 480p so playback stays smooth and data is saved.
          const conn = (
            navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
          ).connection;
          if (conn?.saveData || /^(slow-2g|2g|3g)$/.test(conn?.effectiveType ?? "")) {
            const best = m.levels
              .map((l, i) => ({ h: l.height, i }))
              .filter((x) => x.h > 0 && x.h <= 480)
              .sort((a, b) => b.h - a.h)[0];
            if (best) {
              h.autoLevelCapping = best.i;
              h.startLevel = 0;
              setCap((c) => (c && Number.parseInt(c, 10) <= 480 ? c : "480p"));
            }
          }
          onLoaded();
        });
        h.on(HlsLib.Events.AUDIO_TRACKS_UPDATED, (_e, d) => {
          setAudioTracks(
            d.audioTracks.map((a, index) => ({
              index,
              label:
                (a.lang
                  ? new Intl.DisplayNames([props.locale], { type: "language" }).of(a.lang)
                  : null) ??
                a.name ??
                String(index + 1),
            })),
          );
          setAudioIdx(h.audioTrack);
        });
        h.on(HlsLib.Events.ERROR, (_e, d) => {
          if (!d.fatal) return;
          if (d.type === HlsLib.ErrorTypes.NETWORK_ERROR) {
            const code = (d.response as { code?: number } | undefined)?.code;
            if (code === 403 || code === 410) {
              setErrCode(code === 410 ? "SESSION_ENDED" : "FORBIDDEN");
              setState("error");
            } else h.startLoad();
          } else if (d.type === HlsLib.ErrorTypes.MEDIA_ERROR) h.recoverMediaError();
          else {
            setErrCode("generic");
            setState("error");
          }
        });
        h.loadSource(s.manifestUrl);
        h.attachMedia(v);
      } else if (v.canPlayType("application/vnd.apple.mpegurl")) {
        v.src = s.manifestUrl; // native HLS (Safari)
        v.addEventListener("loadedmetadata", onLoaded, { once: true });
      } else {
        setErrCode("UNSUPPORTED");
        setState("error");
      }
    })();
    return () => {
      cancelled = true;
      if (info.current) send(true);
      hls.current?.destroy();
      hls.current = null;
      info.current = null;
    };
  }, [props.slug, props.episodeId, props.audioOnly, attempt, send]);

  // Heartbeat every 20 s while playing; also on pause, tab hide and page unload.
  useEffect(() => {
    const id = setInterval(() => {
      if (video.current && !video.current.paused) send(false);
    }, HEARTBEAT_MS);
    const hide = () => document.visibilityState === "hidden" && send(false);
    const unload = () => send(true);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", unload);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", unload);
    };
  }, [send]);

  // Moving watermark (premium titles): short account id at a position that changes every 30 s.
  useEffect(() => {
    if (!meta?.watermark) return;
    const id = setInterval(
      () => setWm({ x: 5 + Math.random() * 70, y: 8 + Math.random() * 70 }),
      30_000,
    );
    return () => clearInterval(id);
  }, [meta?.watermark]);

  // Leaving full screen hands orientation back to the phone.
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) screen.orientation?.unlock?.();
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Media Session (lock-screen metadata on mobile browsers).
  useEffect(() => {
    if (!("mediaSession" in navigator) || !meta) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: props.title, artist: "Shomerr" });
    navigator.mediaSession.setActionHandler("play", () => void video.current?.play());
    navigator.mediaSession.setActionHandler("pause", () => video.current?.pause());
    navigator.mediaSession.setActionHandler("seekbackward", () => seekBy(-10));
    navigator.mediaSession.setActionHandler("seekforward", () => seekBy(10));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, props.title]);

  // Preferred caption language.
  useEffect(() => {
    const v = video.current;
    if (!v || state !== "ready") return;
    const want = props.subtitleLocale;
    for (const t of Array.from(v.textTracks))
      t.mode = want && t.language === want ? "showing" : "disabled";
  }, [state, props.subtitleLocale, meta]);

  function seekBy(d: number) {
    const v = video.current;
    if (v) v.currentTime = Math.max(0, Math.min(v.duration || Infinity, v.currentTime + d));
  }
  function toggle() {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play();
    else v.pause();
  }
  function fullscreen() {
    const v = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (document.fullscreenElement) void document.exitFullscreen();
    // iPhone: only the video itself can fill the screen.
    else if (!box.current?.requestFullscreen) v?.webkitEnterFullscreen?.();
    else
      void box.current
        ?.requestFullscreen?.()
        .then(() =>
          (
            screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
          ).lock?.("landscape"),
        )
        .catch(() => undefined);
  }
  /** Touch screens: tap = play/pause, double-tap the left or right side = back or forward 10 s (repeat taps add up). */
  function touchTap(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "touch" || state !== "ready") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const zone: "l" | "c" | "r" = x < 0.35 ? "l" : x > 0.65 ? "r" : "c";
    const r = tapRef.current;
    const now = Date.now();
    if (r.timer) window.clearTimeout(r.timer);
    if (zone !== "c" && now - r.t < 320 && (r.side === zone || r.n === 0)) {
      r.n += 1;
      r.side = zone;
      r.t = now;
      seekBy(zone === "l" ? -10 : 10);
      navigator.vibrate?.(8);
      setTapFx({ side: zone, n: r.n * 10 });
      r.timer = window.setTimeout(() => {
        r.n = 0;
        r.t = 0;
        setTapFx(null);
      }, 700);
      return;
    }
    r.t = now;
    r.side = zone === "c" ? "l" : zone;
    r.n = 0;
    r.timer = window.setTimeout(() => {
      r.t = 0;
      toggle();
    }, 320);
  }
  async function cast() {
    const v = video.current as
      (HTMLVideoElement & { webkitShowPlaybackTargetPicker?: () => void }) | null;
    setCastMsg(null);
    // Safari: native AirPlay picker.
    if (v?.webkitShowPlaybackTargetPicker) return v.webkitShowPlaybackTargetPicker();
    try {
      await loadCastSdk();
      const w = window as unknown as CastWindow;
      const ctx = w.cast.framework.CastContext.getInstance();
      ctx.setOptions({
        receiverApplicationId: w.chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID,
        autoJoinPolicy: w.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED,
      });
      await ctx.requestSession();
      const session = ctx.getCurrentSession();
      const url = new URL(info.current?.manifestUrl ?? "", location.href).toString();
      const mi = new w.chrome.cast.media.MediaInfo(url, "application/x-mpegurl");
      mi.metadata = new w.chrome.cast.media.GenericMediaMetadata();
      await session.loadMedia(new w.chrome.cast.media.LoadRequest(mi));
      video.current?.pause();
      setCastMsg(L.casting);
    } catch (e) {
      // Closing the device picker is not an error.
      if ((e as { message?: string; code?: string })?.code !== "cancel") setCastMsg(L.castFailed);
    }
  }
  function pip() {
    const v = video.current as
      (HTMLVideoElement & { requestPictureInPicture?: () => Promise<unknown> }) | null;
    if (document.pictureInPictureElement) void document.exitPictureInPicture();
    else void v?.requestPictureInPicture?.();
  }
  function setCaption(lang: string) {
    for (const t of Array.from(video.current?.textTracks ?? []))
      t.mode = t.language === lang ? "showing" : "disabled";
  }
  function setQuality(i: number) {
    setLevel(i);
    if (hls.current) hls.current.currentLevel = i;
  }

  function onKey(e: React.KeyboardEvent) {
    if ((e.target as HTMLElement).closest("select,input")) return;
    const k = e.key.toLowerCase();
    const map: Record<string, () => void> = {
      " ": toggle,
      k: toggle,
      j: () => seekBy(-10),
      l: () => seekBy(10),
      arrowleft: () => seekBy(-5),
      arrowright: () => seekBy(5),
      f: fullscreen,
      m: () => {
        if (video.current) video.current.muted = !video.current.muted;
      },
      c: () => {
        const ts = Array.from(video.current?.textTracks ?? []);
        const on = ts.find((t) => t.mode === "showing");
        if (on) on.mode = "disabled";
        else if (ts[0]) ts[0].mode = "showing";
      },
      "?": () => setHelp((h) => !h),
    };
    if (e.key === " " && (e.target as HTMLElement).tagName === "BUTTON") return; // let buttons activate normally
    const fn = map[k] ?? map[e.key];
    if (fn) {
      e.preventDefault();
      fn();
    }
  }

  // Next-episode countdown at the end.
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      if (props.nextHref) window.location.assign(props.nextHref);
      return;
    }
    const id = setTimeout(() => setCountdown((c) => (c === null ? c : c - 1)), 1000);
    return () => clearTimeout(id);
  }, [countdown, props.nextHref]);

  const capH = cap ? Number.parseInt(cap, 10) : 0;
  const shown = levels.filter((l) => !capH || l.height <= capH);
  const kbps =
    level >= 0
      ? (levels.find((l) => l.index === level)?.bitrate ?? 0) / 1000
      : (shown.at(-1)?.bitrate ?? 0) / 1000;
  const intro = meta?.markers;
  const inIntro = Boolean(
    intro &&
    intro.introStart != null &&
    intro.introEnd != null &&
    time >= intro.introStart &&
    time < intro.introEnd,
  );

  return (
    <section
      aria-label={L.region}
      className="overflow-hidden rounded-lg border border-border bg-black"
    >
      <div
        ref={box}
        onKeyDown={onKey}
        className="relative bg-black"
        role="group"
        aria-label={props.title}
      >
        <video
          ref={video}
          className="aspect-video w-full"
          playsInline
          data-cap-size={capStyle.size}
          data-cap-color={capStyle.color}
          data-cap-background={capStyle.background}
          aria-label={props.title}
          onPlay={() => {
            setPlaying(true);
            lastTick.current = performance.now();
          }}
          onPause={() => {
            setPlaying(false);
            send(false);
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            setTime(v.currentTime);
            const now = performance.now();
            if (!v.paused && lastTick.current)
              watched.current += Math.min(2, (now - lastTick.current) / 1000);
            lastTick.current = now;
          }}
          onDurationChange={(e) => setDur(e.currentTarget.duration)}
          onVolumeChange={(e) => {
            setMuted(e.currentTarget.muted);
            setVol(e.currentTarget.volume);
          }}
          onEnded={() => {
            send(false);
            if (props.nextHref && props.autoplayNext) setCountdown(10);
          }}
        >
          {meta?.subtitles.map((t) => (
            <track
              key={t.locale}
              kind="captions"
              srcLang={t.locale}
              label={
                new Intl.DisplayNames([props.locale], { type: "language" }).of(t.locale) ?? t.locale
              }
              src={t.url}
            />
          ))}
        </video>
        <div
          aria-hidden
          onPointerUp={touchTap}
          className="absolute inset-0 hidden touch-manipulation pointer-coarse:block"
        >
          {tapFx ? (
            <span
              className={`absolute top-1/2 grid -translate-y-1/2 place-items-center rounded-full bg-black/55 px-5 py-4 text-lg font-bold text-white ${tapFx.side === "l" ? "start-[8%]" : "end-[8%]"}`}
            >
              {tapFx.side === "l" ? "◀◀" : "▶▶"} {tapFx.n}s
            </span>
          ) : null}
        </div>
        {state === "loading" ? (
          <p
            role="status"
            className="absolute inset-0 grid place-items-center bg-black/70 text-sm text-white"
          >
            {L.loading}
          </p>
        ) : null}
        {state === "error" ? (
          <div
            role="alert"
            className="absolute inset-0 grid place-content-center justify-items-center gap-3 bg-black/85 p-6 text-center text-white"
          >
            <p className="font-semibold">{L.errorTitle}</p>
            <p className="max-w-prose text-sm">{L.errors[errCode] ?? L.errors.generic}</p>
            {["NETWORK", "generic", "UNSUPPORTED", "SESSION_ENDED"].includes(errCode) ? (
              <button type="button" className={btn} onClick={() => setAttempt((n) => n + 1)}>
                {L.retry}
              </button>
            ) : null}
          </div>
        ) : null}
        {castMsg ? (
          <p role="status" className="absolute end-2 top-2 rounded-sm bg-surface px-2 py-1 text-xs">
            {castMsg}
          </p>
        ) : null}
        {meta?.drm?.testMode ? (
          <p className="absolute start-2 top-10 rounded-sm bg-warning px-2 py-1 text-xs font-bold text-bg">
            {L.drmTest}
          </p>
        ) : null}
        {meta?.testMode ? (
          <p className="absolute start-2 top-2 rounded-sm bg-warning px-2 py-1 text-xs font-bold text-bg">
            {L.testMode}
          </p>
        ) : null}
        {meta?.watermark ? (
          <span
            aria-hidden
            className="pointer-events-none absolute select-none text-xs text-white/40"
            style={{ insetInlineStart: `${wm.x}%`, top: `${wm.y}%` }}
          >
            {props.watermarkId}
          </span>
        ) : null}
        {inIntro ? (
          <button
            type="button"
            className={`${btn} absolute bottom-4 end-4`}
            onClick={() =>
              video.current &&
              intro?.introEnd != null &&
              (video.current.currentTime = intro.introEnd)
            }
          >
            {L.skipIntro}
          </button>
        ) : null}
        {countdown !== null && props.nextHref ? (
          <div
            role="status"
            className="absolute inset-0 grid place-content-center justify-items-center gap-3 bg-black/80 p-6 text-center text-white"
          >
            <p>{L.nextIn.replace("{seconds}", String(countdown))}</p>
            <div className="flex gap-2">
              <a href={props.nextHref} className={btn}>
                {L.nextEpisode}
              </a>
              <button type="button" className={btn} onClick={() => setCountdown(null)}>
                {L.cancel}
              </button>
            </div>
          </div>
        ) : null}
        {help ? (
          <div
            role="dialog"
            aria-modal="false"
            aria-label={L.helpTitle}
            className="absolute inset-4 overflow-auto rounded-lg border border-border bg-surface p-4 text-text"
          >
            <h2 className="font-semibold">{L.helpTitle}</h2>
            <p className="mt-2 whitespace-pre-line text-sm">{L.shortcuts}</p>
            <button type="button" className={`${btn} mt-3`} onClick={() => setHelp(false)}>
              {L.helpClose}
            </button>
          </div>
        ) : null}
      </div>

      <div className="grid gap-2 bg-surface p-3" onKeyDown={onKey}>
        <div className="flex items-center gap-3">
          <span className="w-12 text-xs tabular-nums text-text-2">{fmt(time)}</span>
          <div
            className="relative flex-1"
            onPointerEnter={loadThumbs}
            onPointerLeave={() => setHover(null)}
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const pct = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
              setHover({ pct, t: pct * (dur || meta?.durationS || 0) });
            }}
          >
            {thumbs && hover ? (
              <div
                aria-hidden
                className="pointer-events-none absolute bottom-full mb-1 -translate-x-1/2 overflow-hidden rounded-sm border border-border bg-black"
                style={{ left: `${hover.pct * 100}%`, ...thumbStyle(thumbs, hover.t) }}
              />
            ) : null}
            <input
              type="range"
              aria-label={L.seek}
              aria-valuetext={`${fmt(time)} / ${fmt(dur)}`}
              min={0}
              max={Math.max(1, Math.floor(dur || meta?.durationS || 1))}
              step={1}
              value={Math.floor(time)}
              disabled={state !== "ready"}
              onChange={(e) =>
                video.current && (video.current.currentTime = Number(e.target.value))
              }
              className="h-11 w-full accent-primary"
            />
          </div>
          <span className="w-12 text-end text-xs tabular-nums text-text-2">{fmt(dur)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={btn}
            onClick={toggle}
            disabled={state !== "ready"}
            aria-pressed={playing}
          >
            {playing ? L.pause : L.play}
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => seekBy(-10)}
            disabled={state !== "ready"}
          >
            {L.back10}
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => seekBy(10)}
            disabled={state !== "ready"}
          >
            {L.forward10}
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => video.current && (video.current.muted = !muted)}
            aria-pressed={muted}
          >
            {muted ? L.unmute : L.mute}
          </button>
          <input
            type="range"
            aria-label={L.volume}
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : vol}
            onChange={(e) => {
              if (video.current) {
                video.current.volume = Number(e.target.value);
                video.current.muted = false;
              }
            }}
            className="h-11 w-24 accent-primary"
          />
          {props.allowSpeed ? (
            <label className="flex items-center gap-1 text-sm">
              <span className="sr-only">{L.speed}</span>
              <select
                aria-label={L.speed}
                value={rate}
                onChange={(e) => {
                  setRate(Number(e.target.value));
                  if (video.current) video.current.playbackRate = Number(e.target.value);
                }}
                className="min-h-11 rounded-md border border-border bg-surface-2 px-2"
              >
                {SPEEDS.map((s) => (
                  <option key={s} value={s}>
                    {s}×
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="flex items-center gap-1 text-sm">
            <span className="sr-only">{L.quality}</span>
            <select
              aria-label={L.quality}
              value={level}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="min-h-11 rounded-md border border-border bg-surface-2 px-2"
              disabled={shown.length === 0}
            >
              <option value={-1}>{L.auto}</option>
              {shown.map((l) => (
                <option key={l.index} value={l.index}>
                  {l.height}p
                </option>
              ))}
            </select>
          </label>
          {audioTracks.length > 1 ? (
            <label className="flex items-center gap-1 text-sm">
              <span className="sr-only">{L.audioTrack}</span>
              <select
                aria-label={L.audioTrack}
                value={audioIdx}
                onChange={(e) => {
                  const i = Number(e.target.value);
                  if (hls.current) hls.current.audioTrack = i;
                  setAudioIdx(i);
                }}
                className="min-h-11 rounded-md border border-border bg-surface-2 px-2"
              >
                {audioTracks.map((a) => (
                  <option key={a.index} value={a.index}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {meta && meta.subtitles.length > 0 ? (
            <label className="flex items-center gap-1 text-sm">
              <span className="sr-only">{L.captions}</span>
              <select
                aria-label={L.captions}
                defaultValue={props.subtitleLocale ?? ""}
                onChange={(e) => setCaption(e.target.value)}
                className="min-h-11 rounded-md border border-border bg-surface-2 px-2"
              >
                <option value="">{L.captionsOff}</option>
                {meta.subtitles.map((t) => (
                  <option key={t.locale} value={t.locale}>
                    {new Intl.DisplayNames([props.locale], { type: "language" }).of(t.locale) ??
                      t.locale}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {meta && meta.subtitles.length > 0 ? (
            <button
              type="button"
              className={btn}
              onClick={() => setCapOpen((o) => !o)}
              aria-expanded={capOpen}
              aria-controls="caption-settings"
            >
              {L.captionStyle.button}
            </button>
          ) : null}
          {meta && !(meta.drm && !meta.drm.testMode) && !props.audioOnly ? (
            <button type="button" className={btn} onClick={() => void cast()}>
              {L.cast}
            </button>
          ) : null}
          <button type="button" className={btn} onClick={pip}>
            {L.pip}
          </button>
          <button type="button" className={btn} onClick={fullscreen}>
            {L.fullscreen}
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => setHelp((h) => !h)}
            aria-expanded={help}
          >
            {L.help}
          </button>
        </div>
        {capOpen && meta && meta.subtitles.length > 0 ? (
          <CaptionSettings
            id="caption-settings"
            labels={L.captionStyle}
            value={capStyle}
            onChange={changeCapStyle}
          />
        ) : null}
        <p className="text-xs text-text-2">
          {kbps > 0 ? L.dataUse.replace("{mb}", String(Math.round((kbps * 3600) / 8 / 1000))) : ""}
          {props.dataSaver ? ` ${L.dataSaver}` : ""}
        </p>
      </div>
    </section>
  );
}
