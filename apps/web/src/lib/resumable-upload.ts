import { partRange } from "@shomer/core";

/** Browser side of staff uploads: small files in one request, large ones in parts that survive drops, reloads and restarts. */

export class UploadError extends Error {
  constructor(public code: "session" | "start" | "upload" | "complete" | "abort") {
    super(code);
  }
}
export type UploadTarget = { titleId?: string; episodeId?: string; kind?: "main" | "trailer" };
export type StartedUpload = {
  assetId: string;
  titleId: string;
  path?: string;
  url?: string;
  token?: string;
  bucket?: string;
  multipart?: boolean;
};
type Hooks = {
  signal: AbortSignal;
  onProgress: (pct: number) => void;
  onWaiting?: (waiting: boolean) => void;
};

const STORE = "shomerr.uploads";
const KEEP_MS = 6 * 24 * 60 * 60_000; // storage discards unfinished uploads after seven days
const RETRIES = 6;
const PARALLEL = 3;

type Saved = Record<string, { assetId: string; titleId: string; at: number }>;
const fingerprint = (f: File, t: UploadTarget) =>
  [
    f.name,
    f.size,
    f.lastModified,
    t.episodeId ?? "",
    ...(t.kind === "trailer" ? ["trailer"] : []),
  ].join("|");
function load(): Saved {
  try {
    const all = JSON.parse(localStorage.getItem(STORE) ?? "{}") as Saved;
    return Object.fromEntries(Object.entries(all).filter(([, v]) => Date.now() - v.at < KEEP_MS));
  } catch {
    return {};
  }
}
function save(s: Saved) {
  try {
    localStorage.setItem(STORE, JSON.stringify(s));
  } catch {
    /* private mode: the upload still works, it just cannot continue after a reload */
  }
}
/** An unfinished upload of this same file (same name, size and date, and the same title/episode when one is given). */
export function recallUpload(f: File, t: UploadTarget) {
  const r = load()[fingerprint(f, t)];
  return r && (!t.titleId || t.titleId === r.titleId) ? r : null;
}
function remember(f: File, t: UploadTarget, s: StartedUpload | null) {
  const all = load();
  if (s) all[fingerprint(f, t)] = { assetId: s.assetId, titleId: s.titleId, at: Date.now() };
  else delete all[fingerprint(f, t)];
  save(all);
}

const post = (path: string, body: unknown, signal?: AbortSignal) =>
  fetch(`/api/admin/upload/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const t = setTimeout(done, ms);
    function done() {
      clearTimeout(t);
      signal.removeEventListener("abort", done);
      resolve();
    }
    signal.addEventListener("abort", done);
  });
}
/** Resolves once the browser is online again (checked every few seconds as well, since the event is not reliable everywhere). */
async function untilOnline(h: Hooks) {
  if (navigator.onLine) return;
  h.onWaiting?.(true);
  while (!navigator.onLine && !h.signal.aborted) await sleep(2000, h.signal);
  h.onWaiting?.(false);
}

/** One PUT. Resolves with the HTTP status; 0 means the connection failed. */
function put(
  url: string,
  data: Blob,
  headers: Record<string, string>,
  signal: AbortSignal,
  onBytes: (n: number) => void,
): Promise<number> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new UploadError("abort"));
    const x = new XMLHttpRequest();
    // A stalled connection never errors by itself: give up on it after a minute without progress.
    let idle = setTimeout(() => x.abort(), 60_000);
    const alive = () => {
      clearTimeout(idle);
      idle = setTimeout(() => x.abort(), 60_000);
    };
    const cancel = () => x.abort();
    const end = (status: number) => {
      clearTimeout(idle);
      signal.removeEventListener("abort", cancel);
      if (signal.aborted) reject(new UploadError("abort"));
      else resolve(status);
    };
    signal.addEventListener("abort", cancel);
    x.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => {
      alive();
      onBytes(e.loaded);
    };
    x.onload = () => end(x.status);
    x.onerror = () => end(0);
    x.onabort = () => end(0);
    x.send(data);
  });
}

/** Registers a new upload, or picks up the unfinished one for the same file. */
export async function startUpload(
  file: File,
  target: UploadTarget,
  details: Record<string, unknown>,
): Promise<StartedUpload> {
  const old = recallUpload(file, target);
  if (old) {
    const r = await post("parts", { assetId: old.assetId, size: file.size }).catch(() => null);
    if (!r) throw new UploadError("upload");
    if (r.status === 401 || r.status === 403) throw new UploadError("session");
    if (r.ok) return { ...old, multipart: true };
    if (r.status !== 404) throw new UploadError("start");
    remember(file, target, null);
  }
  const r = await post("start", {
    ...details,
    filename: file.name,
    contentType: file.type,
    size: file.size,
  }).catch(() => null);
  if (!r) throw new UploadError("start");
  // A tab left open past the 8-hour admin session still shows the page, but the server refuses: say so plainly.
  if (r.status === 401 || r.status === 403) throw new UploadError("session");
  if (!r.ok) throw new UploadError("start");
  const s = (await r.json()) as StartedUpload;
  if (s.multipart) remember(file, target, s);
  return s;
}

/** Length of a video or audio file in seconds, read locally by the browser; undefined when it cannot tell. */
function mediaLength(file: File): Promise<number | undefined> {
  return new Promise((resolve) => {
    const el = document.createElement(file.type.startsWith("audio/") ? "audio" : "video");
    const url = URL.createObjectURL(file);
    const timer = setTimeout(() => end(), 15_000);
    function end(s?: number) {
      clearTimeout(timer);
      el.onloadedmetadata = el.onerror = null;
      el.removeAttribute("src");
      URL.revokeObjectURL(url);
      resolve(s && Number.isFinite(s) && s >= 1 && s <= 86_400 ? Math.round(s) : undefined);
    }
    el.preload = "metadata";
    el.onloadedmetadata = () => end(el.duration);
    el.onerror = () => end();
    el.src = url;
  });
}

async function sendParts(file: File, assetId: string, h: Hooks) {
  let failures = 0;
  for (;;) {
    if (h.signal.aborted) throw new UploadError("abort");
    await untilOnline(h);
    const r = await post("parts", { assetId, size: file.size }, h.signal).catch(() => null);
    if (h.signal.aborted) throw new UploadError("abort");
    if (r && (r.status === 401 || r.status === 403)) throw new UploadError("session");
    if (r?.status === 404) throw new UploadError("upload");
    if (!r?.ok) {
      if (++failures > RETRIES) throw new UploadError("upload");
      await sleep(1000 * 2 ** failures, h.signal);
      continue;
    }
    const { missing, parts } = (await r.json()) as {
      missing: number[];
      parts: { n: number; url: string }[];
    };
    if (!missing.length) return;
    const bytes = (n: number) => {
      const { start, end } = partRange(file.size, n);
      return end - start;
    };
    let done = file.size - missing.reduce((a, n) => a + bytes(n), 0);
    const flying = new Map<number, number>();
    const report = () => {
      const sent = done + [...flying.values()].reduce((a, b) => a + b, 0);
      h.onProgress(Math.min(99, Math.floor((sent / file.size) * 100)));
    };
    report();
    const queue = [...parts];
    let progressed = false;
    await Promise.all(
      Array.from({ length: PARALLEL }, async () => {
        for (let p = queue.shift(); p; p = queue.shift()) {
          const part = p;
          const { start, end } = partRange(file.size, part.n);
          const status = await put(part.url, file.slice(start, end), {}, h.signal, (n) => {
            flying.set(part.n, Math.min(n, end - start));
            report();
          });
          flying.delete(part.n);
          if (status >= 200 && status < 300) {
            done += end - start;
            progressed = true;
          } else {
            // Leave the rest of this batch; the next round asks storage what is really missing.
            queue.length = 0;
          }
          report();
        }
      }),
    );
    if (progressed) failures = 0;
    else {
      if (++failures > RETRIES) throw new UploadError("upload");
      await sleep(Math.min(30_000, 1000 * 2 ** failures), h.signal);
    }
  }
}

/**
 * Sends the file and confirms it. Cancelling discards what was sent; a lost connection does not, so the same file can be
 * chosen again later and continues where it stopped.
 */
export async function sendFile(
  file: File,
  s: StartedUpload,
  target: UploadTarget,
  h: Hooks,
  single?: { url: string; headers: Record<string, string> },
): Promise<void> {
  const length = mediaLength(file);
  try {
    if (s.multipart) await sendParts(file, s.assetId, h);
    else {
      const url = single?.url ?? s.url;
      if (!url) throw new UploadError("start");
      const headers = { "content-type": file.type, ...single?.headers };
      for (let i = 0; ; i++) {
        await untilOnline(h);
        const status = await put(url, file, headers, h.signal, (n) =>
          h.onProgress(Math.min(99, Math.floor((n / file.size) * 100))),
        );
        if (status >= 200 && status < 300) break;
        if (i >= 3 || (status >= 400 && status < 500)) throw new UploadError("upload");
        await sleep(1000 * 2 ** i, h.signal);
      }
    }
    const durationS = await length;
    let ok = false;
    for (let i = 0; i < 4 && !ok; i++) {
      await untilOnline(h);
      const r = await post("complete", { assetId: s.assetId, durationS }).catch(() => null);
      ok = Boolean(r?.ok);
      if (!ok && r && r.status < 500) break;
      if (!ok) await sleep(1500 * 2 ** i, h.signal);
    }
    if (!ok) throw new UploadError("complete");
    remember(file, target, null);
    h.onProgress(100);
  } catch (e) {
    const err = e instanceof UploadError ? e : new UploadError("upload");
    if (err.code === "abort" || !s.multipart) {
      remember(file, target, null);
      void post("complete", { assetId: s.assetId, failed: true }).catch(() => undefined);
    }
    throw err;
  }
}
