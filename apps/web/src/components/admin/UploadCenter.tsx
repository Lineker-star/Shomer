"use client";

import { useEffect, useRef, useState } from "react";
import { recallUpload, sendFile, startUpload, UploadError } from "@/lib/resumable-upload";

type Labels = Record<
  | "type"
  | "drop"
  | "start"
  | "clear"
  | "titleCol"
  | "fileCol"
  | "statusCol"
  | "waiting"
  | "uploading"
  | "queued"
  | "failed"
  | "cancelled"
  | "cancel"
  | "retry"
  | "open"
  | "badType"
  | "tooLarge"
  | "note"
  | "empty"
  | "errSession"
  | "errStart"
  | "errUpload"
  | "errComplete"
  | "errOffline"
  | "autoPublish"
  | "publish"
  | "published"
  | "publishFailed"
  | "kidsFirst"
  | "coverDone"
  | "waitingForConnection"
  | "willContinue",
  string
>;
type Row = {
  id: number;
  file: File;
  title: string;
  state: "waiting" | "uploading" | "queued" | "failed" | "cancelled";
  cover?: boolean;
  offline?: boolean;
  resumes?: boolean;
  pub?: "busy" | "done" | "kids" | "failed";
  pct: number;
  titleId?: string;
  error?: keyof Labels | string;
};

/** Grabs a still from the video in the browser (no server conversion): tries a few moments and skips near-black frames. */
async function grabFrame(file: File): Promise<Blob | null> {
  if (!file.type.startsWith("video/")) return null;
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true;
  v.preload = "auto";
  v.playsInline = true;
  v.src = url;
  const wait = (ev: string, ms: number) =>
    new Promise<boolean>((res) => {
      const t = setTimeout(() => res(false), ms);
      v.addEventListener(
        ev,
        () => {
          clearTimeout(t);
          res(true);
        },
        { once: true },
      );
      v.addEventListener("error", () => res(false), { once: true });
    });
  try {
    if (!(await wait("loadeddata", 20_000)) || !v.videoWidth || !Number.isFinite(v.duration))
      return null;
    const w = Math.min(1280, v.videoWidth);
    const h = Math.round((w * v.videoHeight) / v.videoWidth);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    let best: Blob | null = null;
    for (const at of [0.1, 0.25, 0.4, 0.6]) {
      v.currentTime = Math.min(v.duration * at, Math.max(0, v.duration - 1));
      if (!(await wait("seeked", 15_000))) continue;
      ctx.drawImage(v, 0, 0, w, h);
      const px = ctx.getImageData(0, 0, w, h).data;
      let sum = 0;
      for (let i = 0; i < px.length; i += 4 * 97) sum += (px[i]! + px[i + 1]! + px[i + 2]!) / 3;
      const dark = sum / (px.length / (4 * 97)) < 18;
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", 0.88));
      if (blob) best = blob;
      if (blob && !dark) break;
    }
    return best;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
    v.removeAttribute("src");
    v.load();
  }
}

const OK = [
  "video/mp4",
  "video/quicktime",
  "video/x-matroska",
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
  "audio/mp4",
  "audio/x-m4a",
  "audio/flac",
];
const MAX = 5 * 1024 ** 3;
const nice = (n: string) =>
  n
    .replace(/\.[^.]+$/, "")
    .replace(/[_.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase()) || "Untitled";
const size = (n: number) =>
  n >= 1024 ** 3
    ? `${(n / 1024 ** 3).toFixed(2)} GB`
    : n >= 1024 ** 2
      ? `${(n / 1024 ** 2).toFixed(1)} MB`
      : `${Math.max(1, Math.round(n / 1024))} KB`;

/** Bulk content upload: every file becomes a draft title (or attaches to one) and goes straight to private storage with live progress. */
export function UploadCenter({
  supabaseUrl,
  anonKey,
  types,
  labels,
}: {
  supabaseUrl: string;
  anonKey: string;
  types: { value: string; label: string }[];
  labels: Labels;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [type, setType] = useState(types[0]?.value ?? "film");
  const [over, setOver] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(true);
  const aborts = useRef(new Map<number, AbortController>());
  const next = useRef(1);

  const patch = (id: number, p: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));

  // Leaving mid-upload asks first; what was already sent is kept either way.
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  async function publish(r: Row) {
    if (!r.titleId) return;
    patch(r.id, { pub: "busy" });
    try {
      const res = await fetch("/api/admin/upload/publish", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ titleId: r.titleId }),
      });
      if (res.ok) return patch(r.id, { pub: "done" });
      const code = ((await res.json().catch(() => null)) as { error?: { code?: string } } | null)
        ?.error?.code;
      patch(r.id, { pub: code === "KIDS_REVIEW_REQUIRED" ? "kids" : "failed" });
    } catch {
      patch(r.id, { pub: "failed" });
    }
  }

  function add(list: FileList | File[]) {
    setMsg(null);
    const added: Row[] = [];
    for (const f of Array.from(list)) {
      if (!OK.includes(f.type)) {
        setMsg(`${f.name}: ${labels.badType}`);
        continue;
      }
      if (f.size > MAX) {
        setMsg(`${f.name}: ${labels.tooLarge}`);
        continue;
      }
      added.push({
        id: next.current++,
        file: f,
        title: nice(f.name),
        state: "waiting",
        pct: 0,
        resumes: Boolean(recallUpload(f, {})),
      });
    }
    setRows((r) => [...r, ...added]);
  }

  async function one(r: Row) {
    patch(r.id, { state: "uploading", pct: 0, error: undefined });
    let titleId = r.titleId;
    // Start grabbing the cover frame while the upload runs.
    const shot = grabFrame(r.file);
    const ctl = new AbortController();
    aborts.current.set(r.id, ctl);
    const target = { titleId: r.titleId };
    try {
      const s = await startUpload(r.file, target, { title: r.title, type, titleId: r.titleId });
      titleId = s.titleId;
      patch(r.id, { titleId: s.titleId });
      await sendFile(
        r.file,
        s,
        target,
        {
          signal: ctl.signal,
          onProgress: (pct) => patch(r.id, { pct }),
          onWaiting: (offline) => patch(r.id, { offline }),
        },
        s.url || s.multipart
          ? undefined
          : {
              url: `${supabaseUrl}/storage/v1/object/upload/sign/${s.bucket}/${(s.path ?? "").split("/").map(encodeURIComponent).join("/")}?token=${encodeURIComponent(s.token ?? "")}`,
              headers: {
                apikey: anonKey,
                authorization: `Bearer ${anonKey}`,
                "x-upsert": "false",
                "cache-control": "max-age=3600",
              },
            },
      );
      patch(r.id, { state: "queued", pct: 100 });
      // Automatic cover image (only fills a missing poster/backdrop; an image the admin chose is never replaced).
      try {
        const blob = await shot;
        if (titleId) {
          const fd = new FormData();
          fd.set("titleId", titleId);
          if (blob) fd.set("file", blob, "cover.jpg");
          const cv = await fetch("/api/admin/upload/cover", { method: "POST", body: fd });
          if (cv.ok) patch(r.id, { cover: true });
        }
      } catch {
        /* the cover is optional */
      }
      // Publish after the cover exists, so the new title never appears without one.
      if (auto) await publish({ ...r, titleId });
    } catch (e) {
      const why = e instanceof UploadError ? e.code : "start";
      const aborted = why === "abort";
      const key =
        why === "session"
          ? "errSession"
          : why === "upload"
            ? navigator.onLine
              ? "errUpload"
              : "errOffline"
            : why === "complete"
              ? "errComplete"
              : "errStart";
      if (!aborted) setMsg(labels[key]);
      patch(r.id, { state: aborted ? "cancelled" : "failed", error: key });
    } finally {
      aborts.current.delete(r.id);
    }
  }

  async function start() {
    if (!navigator.onLine) return setMsg(labels.errOffline);
    setMsg(null);
    setBusy(true);
    const todo = rows.filter(
      (r) => r.state === "waiting" || r.state === "failed" || r.state === "cancelled",
    );
    const queue = [...todo];
    // Two uploads at a time keeps a phone hotspot or office line usable.
    await Promise.all(
      [0, 1].map(async () => {
        for (let r = queue.shift(); r; r = queue.shift()) await one(r);
      }),
    );
    setBusy(false);
  }

  return (
    <div className="grid gap-4">
      <div className="max-w-xs">
        <label htmlFor="up-type" className="mb-1 block text-sm font-medium">
          {labels.type}
        </label>
        <select
          id="up-type"
          value={type}
          onChange={(e) => setType(e.target.value)}
          disabled={busy}
          className="min-h-11 w-full rounded-md border border-border bg-bg px-3 text-sm text-text"
        >
          {types.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={auto}
          disabled={busy}
          onChange={(e) => setAuto(e.target.checked)}
          className="size-5"
        />
        {labels.autoPublish}
      </label>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          add(e.dataTransfer.files);
        }}
        className={`grid justify-items-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition-colors ${over ? "border-primary bg-primary/5" : "border-border bg-surface"}`}
      >
        <p className="text-text-2">{labels.drop}</p>
        <input
          type="file"
          multiple
          aria-label={labels.drop}
          accept={OK.join(",")}
          onChange={(e) => e.target.files && add(e.target.files)}
          className="max-w-full text-sm"
        />
      </div>
      {msg ? (
        <p role="alert" className="text-sm text-danger">
          {msg}
        </p>
      ) : null}
      {rows.length === 0 ? (
        <p className="text-sm text-text-2">{labels.empty}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full min-w-[32rem] border-collapse text-sm">
            <thead>
              <tr className="text-text-2">
                <th className="px-3 py-2 text-start">{labels.titleCol}</th>
                <th className="px-3 py-2 text-start">{labels.fileCol}</th>
                <th className="px-3 py-2 text-start">{labels.statusCol}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border align-top">
                  <td className="px-3 py-2">
                    <input
                      aria-label={labels.titleCol}
                      value={r.title}
                      disabled={r.state !== "waiting"}
                      maxLength={200}
                      onChange={(e) => patch(r.id, { title: e.target.value })}
                      className="min-h-10 w-full rounded-md border border-border bg-bg px-2 text-text"
                    />
                  </td>
                  <td className="px-3 py-2 text-text-2">
                    {r.file.name} · {size(r.file.size)}
                  </td>
                  <td className="grid gap-1 px-3 py-2">
                    {r.state === "uploading" ? (
                      <>
                        <div
                          role="progressbar"
                          aria-label={labels.uploading}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={r.pct}
                          className="h-2.5 overflow-hidden rounded-full bg-surface-2"
                        >
                          <div className="bg-vivid h-full" style={{ width: `${r.pct}%` }} />
                        </div>
                        <span>
                          {r.offline ? labels.waitingForConnection : labels.uploading} {r.pct}%
                        </span>
                        <button
                          type="button"
                          className="w-fit text-primary underline"
                          onClick={() => aborts.current.get(r.id)?.abort()}
                        >
                          {labels.cancel}
                        </button>
                      </>
                    ) : (
                      <span
                        className={
                          r.state === "failed"
                            ? "text-danger"
                            : r.state === "queued"
                              ? "text-success"
                              : ""
                        }
                      >
                        {r.state === "waiting" && r.resumes ? labels.willContinue : labels[r.state]}
                      </span>
                    )}
                    {r.cover ? <span className="text-text-2">{labels.coverDone}</span> : null}
                    {r.state === "queued" ? (
                      r.pub === "done" ? (
                        <span className="text-success">{labels.published}</span>
                      ) : r.pub === "kids" ? (
                        <span className="text-danger">{labels.kidsFirst}</span>
                      ) : (
                        <>
                          {r.pub === "failed" ? (
                            <span className="text-danger">{labels.publishFailed}</span>
                          ) : null}
                          <button
                            type="button"
                            disabled={r.pub === "busy"}
                            onClick={() => void publish(r)}
                            className="btn-vivid inline-flex min-h-10 w-fit items-center rounded-md px-4 text-sm font-semibold disabled:opacity-60"
                          >
                            {labels.publish}
                          </button>
                        </>
                      )
                    ) : null}
                    {r.titleId ? (
                      <a
                        className="w-fit text-primary underline"
                        href={`/admin/titles/${r.titleId}`}
                      >
                        {labels.open}
                      </a>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void start()}
          disabled={busy || !rows.some((r) => ["waiting", "failed", "cancelled"].includes(r.state))}
          className="btn-vivid inline-flex min-h-11 items-center rounded-md px-5 text-sm font-semibold disabled:opacity-60"
        >
          {rows.some((r) => r.state === "failed") ? labels.retry : labels.start}
        </button>
        <button
          type="button"
          disabled={busy || rows.length === 0}
          onClick={() => setRows((rs) => rs.filter((r) => r.state === "uploading"))}
          className="inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-5 text-sm hover:bg-surface-2 disabled:opacity-60"
        >
          {labels.clear}
        </button>
      </div>
      <p className="text-sm text-text-2">{labels.note}</p>
    </div>
  );
}
