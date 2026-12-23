"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

type Props = { titleId: string; episodeId?: string };
const TYPES = ["video/mp4", "video/quicktime", "video/x-matroska"];

/** Uploads one video for a title or an episode straight to private storage, then queues it for conversion. */
export function VideoUploader({ titleId, episodeId }: Props) {
  const t = useTranslations("Admin.video");
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const xhr = useRef<XMLHttpRequest | null>(null);
  const [state, setState] = useState<"idle" | "uploading" | "queued" | "failed">("idle");
  const [pct, setPct] = useState(0);

  async function run(file: File) {
    if (!TYPES.includes(file.type)) return setState("failed");
    setState("uploading");
    setPct(0);
    let assetId = "";
    try {
      const start = await fetch("/api/admin/upload/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          titleId,
          episodeId,
          filename: file.name,
          contentType: file.type,
          size: file.size,
        }),
      });
      if (!start.ok) throw new Error("start");
      const s = (await start.json()) as { assetId: string; url?: string };
      assetId = s.assetId;
      if (!s.url) throw new Error("storage");
      await new Promise<void>((resolve, reject) => {
        const x = new XMLHttpRequest();
        xhr.current = x;
        x.open("PUT", s.url!);
        x.setRequestHeader("content-type", file.type);
        x.upload.onprogress = (e) =>
          e.lengthComputable && setPct(Math.round((e.loaded / e.total) * 100));
        x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error("put")));
        x.onerror = () => reject(new Error("put"));
        x.onabort = () => reject(new Error("abort"));
        x.send(file);
      });
      const done = await fetch("/api/admin/upload/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ assetId }),
      });
      if (!done.ok) throw new Error("complete");
      setState("queued");
      router.refresh();
    } catch {
      if (assetId)
        void fetch("/api/admin/upload/complete", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ assetId, failed: true }),
        });
      setState("failed");
      router.refresh();
    } finally {
      xhr.current = null;
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="grid gap-2">
      <label className="grid gap-1 text-sm">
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
          className="min-h-11 rounded-md border border-border bg-bg p-2 text-sm"
        />
      </label>
      {state === "uploading" ? (
        <div role="status" className="grid gap-1">
          <progress value={pct} max={100} className="w-full" aria-label={t("uploading")} />
          <div className="flex items-center justify-between text-sm">
            <span>
              {t("uploading")} {pct}%
            </span>
            <button type="button" className="underline" onClick={() => xhr.current?.abort()}>
              {t("cancel")}
            </button>
          </div>
        </div>
      ) : null}
      {state === "queued" ? (
        <p role="status" className="text-sm text-success">
          {t("queuedNote")}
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
