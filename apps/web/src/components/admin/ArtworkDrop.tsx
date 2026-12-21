"use client";

import { useEffect, useRef, useState } from "react";

type Labels = { drop: string; badType: string; tooLarge: string; hint: string; label: string };
const OK = ["image/jpeg", "image/png", "image/webp"];
const MAX = 10 * 1024 * 1024;

/** File input with drag and drop and an instant preview. Validation here is a convenience; the server re-checks type, size and content. */
export function ArtworkDrop({ labels }: { labels: Labels }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  function take(f: File | undefined) {
    setErr(null);
    if (!f) return setPreview(null);
    const bad = !OK.includes(f.type) ? labels.badType : f.size > MAX ? labels.tooLarge : null;
    if (bad) {
      setErr(bad);
      setPreview(null);
      if (input.current) input.current.value = "";
      return;
    }
    setPreview(URL.createObjectURL(f));
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files[0];
        if (f && input.current) {
          const dt = new DataTransfer();
          dt.items.add(f);
          input.current.files = dt.files;
          take(f);
        }
      }}
      className={`grid gap-2 rounded-xl border-2 border-dashed p-4 transition-colors ${over ? "border-primary bg-primary/5" : "border-border"}`}
    >
      <label htmlFor="file" className="text-sm font-medium">
        {labels.label}
      </label>
      <input
        ref={input}
        id="file"
        name="file"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        required
        aria-describedby="file-hint"
        onChange={(e) => take(e.target.files?.[0])}
        className="min-h-11 w-full rounded-md border border-border bg-bg px-3 text-sm"
      />
      <p id="file-hint" className="text-sm text-text-2">
        {labels.drop} {labels.hint}
      </p>
      {err ? (
        <p role="alert" className="text-sm text-danger">
          {err}
        </p>
      ) : null}
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" className="max-h-48 w-fit rounded-md border border-border" />
      ) : null}
    </div>
  );
}
