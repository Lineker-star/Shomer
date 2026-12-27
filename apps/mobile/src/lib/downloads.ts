import * as FileSystem from "expo-file-system/legacy";
import * as Network from "expo-network";
import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";
import { inNightWindow, licenceState, type LicenceState } from "@shomer/core";
import { API_URL } from "./config";
import { api, ApiError, authHeaders } from "./api";

/**
 * Offline downloads (SPEC 9.11). Files live in the app's private sandbox; the server's licence decides whether they may be
 * played. Honest limit: this is sandboxing + expiry, NOT DRM (docs/SECURITY.md).
 */
export interface DownloadItem {
  licenceId: string;
  slug: string;
  episodeId: string | null;
  title: string;
  subtitle: string | null;
  fileUri: string;
  sizeBytes: number;
  status: "scheduled" | "downloading" | "paused" | "done" | "failed";
  progress: number;
  expiresAt: string;
  lastSyncedAt: string;
  played: boolean;
}

const DIR = `${FileSystem.documentDirectory}downloads/`;
const INDEX = `${DIR}index.json`;
const WIFI_KEY = "shomer.wifiOnly";

let items: DownloadItem[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const tasks = new Map<string, FileSystem.DownloadResumable>();
const emit = () => listeners.forEach((l) => l());

async function load() {
  if (loaded) return;
  await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => undefined);
  const info = await FileSystem.getInfoAsync(INDEX);
  if (info.exists) {
    try {
      items = JSON.parse(await FileSystem.readAsStringAsync(INDEX)) as DownloadItem[];
      // A download interrupted by the app being killed cannot resume its in-memory task: mark it for retry.
      items = items.map((i) => (i.status === "downloading" ? { ...i, status: "failed" } : i));
    } catch {
      items = [];
    }
  }
  loaded = true;
}

async function save() {
  await FileSystem.writeAsStringAsync(INDEX, JSON.stringify(items));
  emit();
}

const patch = async (id: string, p: Partial<DownloadItem>) => {
  items = items.map((i) => (i.licenceId === id ? { ...i, ...p } : i));
  await save();
};

export function useDownloads(): { items: DownloadItem[]; ready: boolean } {
  const [, force] = useState(0);
  const [ready, setReady] = useState(loaded);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    void load().then(() => {
      setReady(true);
      emit();
    });
    return () => void listeners.delete(l);
  }, []);
  return { items, ready };
}

export const getWifiOnly = async () => (await SecureStore.getItemAsync(WIFI_KEY)) !== "false";
export const setWifiOnly = (v: boolean) => SecureStore.setItemAsync(WIFI_KEY, String(v));

export type DownloadError = "WIFI_ONLY" | "OFFLINE" | "DENIED" | "FAILED";

/** Queue a download for tonight (01:00-06:00 local, Wi-Fi). The licence is only requested when it actually starts. */
export async function scheduleDownload(opts: {
  slug: string;
  episodeId?: string;
  title: string;
  subtitle?: string;
}) {
  await load();
  const id = `sched-${opts.slug}-${opts.episodeId ?? "main"}`;
  if (items.some((i) => i.licenceId === id)) return;
  items = [
    ...items,
    {
      licenceId: id,
      slug: opts.slug,
      episodeId: opts.episodeId ?? null,
      title: opts.title,
      subtitle: opts.subtitle ?? null,
      fileUri: "",
      sizeBytes: 0,
      status: "scheduled",
      progress: 0,
      expiresAt: new Date(0).toISOString(),
      lastSyncedAt: new Date().toISOString(),
      played: false,
    },
  ];
  await save();
}

/** Starts queued downloads when inside the night window. Runs while the app is open (no background task is registered). */
export async function processScheduled(now = new Date()): Promise<void> {
  await load();
  if (!inNightWindow(now)) return;
  for (const it of items.filter((i) => i.status === "scheduled")) {
    const r = await startDownload({
      slug: it.slug,
      episodeId: it.episodeId ?? undefined,
      title: it.title,
      subtitle: it.subtitle ?? undefined,
    });
    // Whatever happened, the placeholder is replaced by the real item (or dropped when denied/offline will retry tomorrow).
    if (r.ok || r.error === "DENIED") {
      items = items.filter((i) => i.licenceId !== it.licenceId);
      await save();
    }
  }
}

export async function startDownload(opts: {
  slug: string;
  episodeId?: string;
  title: string;
  subtitle?: string;
}): Promise<{ ok: true } | { ok: false; error: DownloadError; code?: string }> {
  await load();
  try {
    const net = await Network.getNetworkStateAsync();
    if (!net.isConnected) return { ok: false, error: "OFFLINE" };
    if ((await getWifiOnly()) && net.type !== Network.NetworkStateType.WIFI)
      return { ok: false, error: "WIFI_ONLY" };
    const lic = await api<{ licenceId: string; expiresAt: string; fileUrl: string }>(
      "/api/downloads/licences",
      {
        slug: opts.slug,
        episodeId: opts.episodeId ?? null,
      },
    );
    if (items.some((i) => i.licenceId === lic.licenceId && i.status === "done")) {
      await patch(lic.licenceId, {
        expiresAt: lic.expiresAt,
        lastSyncedAt: new Date().toISOString(),
      });
      return { ok: true };
    }
    const fileUri = `${DIR}${lic.licenceId}.mp4`;
    items = [
      ...items.filter((i) => i.licenceId !== lic.licenceId),
      {
        licenceId: lic.licenceId,
        slug: opts.slug,
        episodeId: opts.episodeId ?? null,
        title: opts.title,
        subtitle: opts.subtitle ?? null,
        fileUri,
        sizeBytes: 0,
        status: "downloading",
        progress: 0,
        expiresAt: lic.expiresAt,
        lastSyncedAt: new Date().toISOString(),
        played: false,
      },
    ];
    await save();
    void run(lic.licenceId, `${API_URL}${lic.fileUrl}`, fileUri);
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: "DENIED", code: e.code };
    return { ok: false, error: e instanceof TypeError ? "OFFLINE" : "FAILED" };
  }
}

async function run(id: string, url: string, fileUri: string) {
  try {
    // Uploaded originals come from storage through a signed link (no sign-in header needed or wanted there).
    const headers = await authHeaders();
    let source = url;
    let sendAuth = true;
    try {
      const r = await fetch(`${url}${url.includes("?") ? "&" : "?"}resolve=1`, { headers });
      if (r.ok && (r.headers.get("content-type") ?? "").includes("json")) {
        const j = (await r.json()) as { url?: string };
        if (j.url) {
          source = j.url;
          sendAuth = false;
        }
      }
    } catch {
      /* fall back to the plain file URL */
    }
    const task = FileSystem.createDownloadResumable(
      source,
      fileUri,
      sendAuth ? { headers } : {},
      (p) => {
        const progress =
          p.totalBytesExpectedToWrite > 0 ? p.totalBytesWritten / p.totalBytesExpectedToWrite : 0;
        items = items.map((i) => (i.licenceId === id ? { ...i, progress } : i));
        emit();
      },
    );
    tasks.set(id, task);
    const res = await task.downloadAsync();
    tasks.delete(id);
    if (!res || res.status >= 400) throw new Error("bad status");
    const info = await FileSystem.getInfoAsync(fileUri);
    await patch(id, { status: "done", progress: 1, sizeBytes: info.exists ? info.size : 0 });
  } catch {
    tasks.delete(id);
    const cur = items.find((i) => i.licenceId === id);
    if (cur && cur.status !== "paused") await patch(id, { status: "failed" });
  }
}

export async function pauseDownload(id: string) {
  const t = tasks.get(id);
  if (!t) return;
  await patch(id, { status: "paused" });
  await t.pauseAsync().catch(() => undefined);
}

export async function resumeDownload(id: string) {
  const t = tasks.get(id);
  const it = items.find((i) => i.licenceId === id);
  if (!it) return;
  await patch(id, { status: "downloading" });
  if (t) {
    void t
      .resumeAsync()
      .then(async (r) => {
        if (r && r.status < 400) {
          const info = await FileSystem.getInfoAsync(it.fileUri);
          await patch(id, { status: "done", progress: 1, sizeBytes: info.exists ? info.size : 0 });
        }
      })
      .catch(() => patch(id, { status: "failed" }));
  } else {
    void run(id, `${API_URL}/api/downloads/file/${id}`, it.fileUri);
  }
}

export async function removeDownload(id: string) {
  await load();
  const it = items.find((i) => i.licenceId === id);
  await tasks
    .get(id)
    ?.cancelAsync()
    .catch(() => undefined);
  tasks.delete(id);
  if (it) await FileSystem.deleteAsync(it.fileUri, { idempotent: true });
  items = items.filter((i) => i.licenceId !== id);
  await save();
  // Free the slot on the server (best effort; the next sync also reconciles).
  void api("/api/downloads/licences/release", { id }).catch(() => undefined);
}

export function stateOf(i: DownloadItem, now = new Date()): LicenceState {
  return licenceState(
    { status: "active", expiresAt: new Date(i.expiresAt), lastSyncedAt: new Date(i.lastSyncedAt) },
    now,
  );
}

export async function markPlayed(id: string) {
  await patch(id, { played: true });
}

export interface SyncNotice {
  title: string;
  reason: string;
}

/** Renews or revokes every licence on this device. Revoked/expired files are deleted and reported so the user is told why. */
export async function syncDownloads(): Promise<SyncNotice[]> {
  await load();
  const done = items.filter((i) => i.status === "done" && i.fileUri);
  if (done.length === 0) return [];
  const notices: SyncNotice[] = [];
  try {
    const res = await api<{
      licences: { id: string; status: string; expiresAt: string | null; reason?: string }[];
    }>("/api/downloads/licences/sync", {
      licences: done.map((i) => ({ id: i.licenceId, played: i.played })),
    });
    for (const r of res.licences) {
      const it = items.find((i) => i.licenceId === r.id);
      if (!it) continue;
      if (r.status === "active" && r.expiresAt) {
        await patch(r.id, {
          expiresAt: r.expiresAt,
          lastSyncedAt: new Date().toISOString(),
          played: false,
        });
      } else {
        notices.push({ title: it.title, reason: r.reason ?? r.status });
        await FileSystem.deleteAsync(it.fileUri, { idempotent: true });
        items = items.filter((i) => i.licenceId !== r.id);
        await save();
      }
    }
  } catch {
    // Offline: keep everything; stateOf() still blocks playback after the offline window or expiry.
  }
  return notices;
}

export async function storageUsedBytes(): Promise<number> {
  await load();
  return items.reduce((n, i) => n + i.sizeBytes, 0);
}
