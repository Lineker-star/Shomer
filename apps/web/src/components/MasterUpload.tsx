"use client";

import { useRef, useState } from "react";

type Labels = {
  choose: string;
  upload: string;
  uploading: string;
  done: string;
  have: string;
  badType: string;
  tooLarge: string;
  failed: string;
  offline: string;
  drop: string;
  cancel: string;
  cancelled: string;
  retry: string;
  remove: string;
  progress: string;
};

const TYPES = ["video/mp4", "video/quicktime", "video/x-matroska"];
const MAX = 5 * 1024 ** 3;

const size = (n: number) =>
  n >= 1024 ** 3
    ? `${(n / 1024 ** 3).toFixed(2)} GB`
    : n >= 1024 ** 2
      ? `${(n / 1024 ** 2).toFixed(1)} MB`
      : `${Math.max(1, Math.round(n / 1024))} KB`;

/** Direct browser-to-storage upload through a server-issued signed URL (large masters never pass through our server). Drag and drop, live progress, cancel and retry. */
export function MasterUpload({
  submissionId,
  supabaseUrl,
  anonKey,
  hasMaster,
  labels,
}: {
  submissionId: string;
  supabaseUrl: string;
  anonKey: string;
  hasMaster: boolean;
  labels: Labels;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">(
    hasMaster ? "done" : "idle",
  );
  const [msg, setMsg] = useState<string | null>(null);
  const [pct, setPct] = useState(0);
  const [over, setOver] = useState(false);
  const xhr = useRef<XMLHttpRequest | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  function pick(f: File | null) {
    setMsg(null);
    setPct(0);
    if (!f) return setFile(null);
    if (!TYPES.includes(f.type)) {
      setFile(null);
      return setMsg(labels.badType);
    }
    if (f.size > MAX) {
      setFile(null);
      return setMsg(labels.tooLarge);
    }
    setFile(f);
    if (state === "failed") setState("idle");
  }

  function put(url: string, f: File): Promise<void> {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      xhr.current = x;
      x.open("PUT", url);
      x.setRequestHeader("apikey", anonKey);
      x.setRequestHeader("authorization", `Bearer ${anonKey}`);
      x.setRequestHeader("x-upsert", "false");
      x.setRequestHeader("content-type", f.type);
      x.setRequestHeader("cache-control", "max-age=3600");
      x.upload.onprogress = (e) => {
        if (e.lengthComputable) setPct(Math.round((e.loaded / e.total) * 100));
      };
      x.onload = () =>
        x.status >= 200 && x.status < 300 ? resolve() : reject(new Error("upload"));
      x.onerror = () => reject(new Error("upload"));
      x.onabort = () => reject(new Error("abort"));
      x.send(f);
    });
  }

  async function go() {
    if (!file) return;
    if (!navigator.onLine) return setMsg(labels.offline);
    setState("busy");
    setMsg(null);
    setPct(0);
    try {
      const start = await fetch("/api/partner/master/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ submissionId, contentType: file.type, size: file.size }),
      });
      if (!start.ok) throw new Error("start");
      const { path, token, bucket } = (await start.json()) as {
        path: string;
        token: string;
        bucket: string;
      };
      const url = `${supabaseUrl}/storage/v1/object/upload/sign/${bucket}/${path
        .split("/")
        .map(encodeURIComponent)
        .join("/")}?token=${encodeURIComponent(token)}`;
      await put(url, file);
      const done = await fetch("/api/partner/master/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ submissionId, path }),
      });
      if (!done.ok) throw new Error("complete");
      setState("done");
      setFile(null);
      setMsg(labels.done);
    } catch (e) {
      const aborted = e instanceof Error && e.message === "abort";
      setState(aborted ? "idle" : "failed");
      setMsg(aborted ? labels.cancelled : labels.failed);
    } finally {
      xhr.current = null;
    }
  }

  const busy = state === "busy";
  return (
    <div className="grid gap-3">
      {state === "done" && !msg ? <p className="text-sm text-text-2">{labels.have}</p> : null}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!busy) pick(e.dataTransfer.files[0] ?? null);
        }}
        className={`grid justify-items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors ${over ? "border-primary bg-primary/5" : "border-border bg-surface"}`}
      >
        <p className="text-text-2">{file ? `${file.name} · ${size(file.size)}` : labels.drop}</p>
        <input
          ref={picker}
          type="file"
          aria-label={labels.choose}
          accept="video/mp4,video/quicktime,video/x-matroska"
          disabled={busy}
          onChange={(e) => pick(e.target.files?.[0] ?? null)}
          className="max-w-full text-sm"
        />
      </div>
      {busy ? (
        <div className="grid gap-1">
          <div
            role="progressbar"
            aria-label={labels.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            className="h-3 overflow-hidden rounded-full bg-surface-2"
          >
            <div className="bg-vivid h-full transition-[width]" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-sm text-text-2">
            {labels.uploading} {pct}%
          </p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {busy ? (
          <button
            type="button"
            onClick={() => xhr.current?.abort()}
            className="inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-5 text-sm font-semibold hover:bg-surface-2"
          >
            {labels.cancel}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={go}
              disabled={!file}
              className="btn-vivid inline-flex min-h-11 items-center rounded-md px-5 text-sm font-semibold disabled:opacity-60"
            >
              {state === "failed" ? labels.retry : labels.upload}
            </button>
            {file ? (
              <button
                type="button"
                onClick={() => {
                  pick(null);
                  if (picker.current) picker.current.value = "";
                }}
                className="inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-5 text-sm hover:bg-surface-2"
              >
                {labels.remove}
              </button>
            ) : null}
          </>
        )}
      </div>
      {!file && !busy && !msg ? <p className="text-sm text-text-2">{labels.choose}</p> : null}
      {msg ? (
        <p role="status" className="text-sm">
          {msg}
        </p>
      ) : null}
    </div>
  );
}
