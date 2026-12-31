"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { recallUpload, sendFile, startUpload, UploadError } from "@/lib/resumable-upload";

type Props = { titleId: string; episodeId?: string; kind?: "main" | "trailer" };
const TYPES = ["video/mp4", "video/quicktime", "video/x-matroska"];

/** Uploads one video for a title or an episode straight to private storage, then queues it for conversion. */
export function VideoUploader({ titleId, episodeId, kind = "main" }: Props) {
  const t = useTranslations("Admin.video");
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [state, setState] = useState<"idle" | "uploading" | "queued" | "failed">("idle");
  const [pct, setPct] = useState(0);

  async function run(file: File) {
    if (!TYPES.includes(file.type)) return setState("failed");
    setState("uploading");
    setPct(0);
    setWaiting(false);
    const ctl = new AbortController();
    abort.current = ctl;
    const target = { titleId, episodeId, kind };
    setResumed(Boolean(recallUpload(file, target)));
    try {
      const s = await startUpload(file, target, target);
      await sendFile(file, s, target, {
        signal: ctl.signal,
        onProgress: setPct,
        onWaiting: setWaiting,
      });
      setState("queued");
      router.refresh();
    } catch (e) {
      setState(e instanceof UploadError && e.code === "abort" ? "idle" : "failed");
      router.refresh();
    } finally {
      abort.current = null;
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="grid gap-2">
      <label className="grid grid-cols-1 gap-1 text-sm">
        <span className="font-medium">{t("chooseFile")}</span>
        <input
          ref={input}
          type="file"
          accept=".mp4,.mov,.mkv,video/mp4,video/quicktime,video/x-matroska"
          disabled={state === "uploading"}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void run(f);
          }}
          className="min-h-11 w-full min-w-0 rounded-md border border-border bg-bg p-2 text-sm"
        />
      </label>
      {state === "uploading" ? (
        <div role="status" className="grid gap-1">
          <progress value={pct} max={100} className="w-full" aria-label={t("uploading")} />
          <div className="flex items-center justify-between text-sm">
            <span>
              {waiting ? t("waitingForConnection") : resumed ? t("continuing") : t("uploading")}{" "}
              {pct}%
            </span>
            <button type="button" className="underline" onClick={() => abort.current?.abort()}>
              {t("cancel")}
            </button>
          </div>
        </div>
      ) : null}
      {state === "queued" ? (
        <p role="status" className="text-sm text-success">
          {t(kind === "trailer" ? "trailerReady" : "queuedNote")}
        </p>
      ) : null}
      {state === "failed" ? (
        <p role="alert" className="text-sm text-danger">
          {t("uploadFailed")}
        </p>
      ) : null}
    </div>
  );
}
