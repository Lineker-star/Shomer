"use client";

import type Hls from "hls.js";
import { useCallback, useEffect, useRef, useState } from "react";

export interface LiveLabels {
  loading: string;
  live: string;
  testMode: string;
  ended: string;
  retry: string;
  errors: Record<string, string>;
  region: string;
}

/** Live viewer: the server starts the session (access, stream limit), then hls.js plays it. A heartbeat holds the stream slot. */
export function LivePlayer({ slug, labels }: { slug: string; labels: LiveLabels }) {
  const video = useRef<HTMLVideoElement>(null);
  const hls = useRef<Hls | null>(null);
  const sid = useRef<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error" | "ended">("loading");
  const [err, setErr] = useState("generic");
  const [test, setTest] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const beat = useCallback((end: boolean) => {
    if (!sid.current) return;
    const body = JSON.stringify({ sessionId: sid.current, end: end || undefined });
    if (end && navigator.sendBeacon)
      navigator.sendBeacon("/api/live/heartbeat", new Blob([body], { type: "text/plain" }));
    else
      void fetch("/api/live/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      })
        .then(async (r) => {
          if (r.status === 410) return setState("ended");
          const j = (await r.json().catch(() => ({}))) as { live?: boolean };
          if (j.live === false) setState("ended");
        })
        .catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    (async () => {
      const res = await fetch("/api/live/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
      }).catch(() => null);
      if (cancelled) return;
      if (!res) {
        setErr("NETWORK");
        return setState("error");
      }
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(j?.error?.code ?? "generic");
        return setState("error");
      }
      sid.current = j.sessionId;
      setTest(Boolean(j.testMode));
      const v = video.current!;
      const { default: HlsLib } = await import("hls.js");
      if (cancelled) return;
      const ready = () => {
        setState("ready");
        void v.play().catch(() => undefined);
      };
      if (HlsLib.isSupported()) {
        const h = new HlsLib({ lowLatencyMode: true, enableWorker: true });
        hls.current = h;
        h.on(HlsLib.Events.MANIFEST_PARSED, ready);
        h.on(HlsLib.Events.ERROR, (_e, d) => {
          if (!d.fatal) return;
          if (d.type === HlsLib.ErrorTypes.NETWORK_ERROR) h.startLoad();
          else if (d.type === HlsLib.ErrorTypes.MEDIA_ERROR) h.recoverMediaError();
          else {
            setErr("generic");
            setState("error");
          }
        });
        h.loadSource(j.manifestUrl);
        h.attachMedia(v);
      } else if (v.canPlayType("application/vnd.apple.mpegurl")) {
        v.src = j.manifestUrl;
        v.addEventListener("loadedmetadata", ready, { once: true });
      } else {
        setErr("UNSUPPORTED");
        setState("error");
      }
    })();
    return () => {
      cancelled = true;
      beat(true);
      hls.current?.destroy();
      hls.current = null;
      sid.current = null;
    };
  }, [slug, attempt, beat]);

  useEffect(() => {
    const id = setInterval(() => beat(false), 20_000);
    const unload = () => beat(true);
    window.addEventListener("pagehide", unload);
    return () => {
      clearInterval(id);
      window.removeEventListener("pagehide", unload);
    };
  }, [beat]);

  return (
    <section aria-label={labels.region} className="relative overflow-hidden rounded-lg bg-black">
      <video
        ref={video}
        controls
        playsInline
        className="aspect-video w-full"
        onEnded={() => setState("ended")}
      />
      {state === "ready" ? (
        <p className="absolute start-2 top-2 rounded-sm bg-danger px-2 py-1 text-xs font-bold text-bg">
          {labels.live}
        </p>
      ) : null}
      {test ? (
        <p className="absolute end-2 top-2 rounded-sm bg-warning px-2 py-1 text-xs font-bold text-bg">
          {labels.testMode}
        </p>
      ) : null}
      {state === "loading" ? (
        <p role="status" className="absolute inset-0 grid place-items-center text-text">
          {labels.loading}
        </p>
      ) : null}
      {state === "ended" ? (
        <p
          role="status"
          className="absolute inset-0 grid place-items-center bg-black/70 text-white"
        >
          {labels.ended}
        </p>
      ) : null}
      {state === "error" ? (
        <div
          role="alert"
          className="absolute inset-0 grid place-content-center gap-3 bg-black/80 p-4 text-center text-white"
        >
          <p>{labels.errors[err] ?? labels.errors.generic}</p>
          <button
            type="button"
            className="min-h-11 rounded-md bg-primary px-4 text-bg"
            onClick={() => setAttempt((n) => n + 1)}
          >
            {labels.retry}
          </button>
        </div>
      ) : null}
    </section>
  );
}
