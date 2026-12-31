"use client";
import { useRef, useState } from "react";

type Labels = { watch: string; title: string; close: string; loading: string; failed: string };

/** Opens the trailer in a dialog. The signed link is fetched on the click, so it is always fresh and nothing loads before. */
export function TrailerButton({ slug, labels }: { slug: string; labels: Labels }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function open() {
    setFailed(false);
    dialog.current?.showModal();
    try {
      const r = await fetch(`/api/playback/trailer?slug=${encodeURIComponent(slug)}`, {
        cache: "no-store",
      });
      if (!r.ok) throw new Error(String(r.status));
      const { url } = (await r.json()) as { url: string };
      // Closed while the link was loading: do not start playing behind the page.
      if (dialog.current?.open) setSrc(url);
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void open()}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border bg-surface-2 px-5 text-sm font-semibold text-text transition hover:border-primary"
      >
        <span aria-hidden className="rtl:-scale-x-100">
          ▷
        </span>
        {labels.watch}
      </button>
      <dialog
        ref={dialog}
        aria-label={labels.title}
        onClose={() => setSrc(null)}
        onClick={(e) => e.target === dialog.current && dialog.current.close()}
        className="m-auto w-[min(60rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-border bg-surface p-0 text-text backdrop:bg-black/80"
      >
        <div className="flex items-center justify-between gap-3 py-1 ps-4 pe-1">
          <p className="truncate text-sm font-semibold">{labels.title}</p>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="inline-flex min-h-11 items-center rounded-md px-4 text-sm font-medium hover:bg-surface-2"
          >
            {labels.close}
          </button>
        </div>
        <div className="grid aspect-video place-items-center bg-black text-white">
          {failed ? (
            <p role="alert" className="p-6 text-center text-sm">
              {labels.failed}
            </p>
          ) : src ? (
            <video
              src={src}
              controls
              autoPlay
              playsInline
              onError={() => setFailed(true)}
              className="size-full"
            />
          ) : (
            <p role="status" className="text-sm">
              {labels.loading}
            </p>
          )}
        </div>
      </dialog>
    </>
  );
}
