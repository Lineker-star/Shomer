"use client";

import { createClient } from "@supabase/supabase-js";
import { useState } from "react";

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
};

const TYPES = ["video/mp4", "video/quicktime", "video/x-matroska"];
const MAX = 5 * 1024 ** 3;

/** Direct browser-to-storage upload through a server-issued signed URL (large masters never pass through our server). */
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
  const [state, setState] = useState<"idle" | "busy" | "done">(hasMaster ? "done" : "idle");
  const [msg, setMsg] = useState<string | null>(null);

  async function go() {
    if (!file) return;
    if (!TYPES.includes(file.type)) return setMsg(labels.badType);
    if (file.size > MAX) return setMsg(labels.tooLarge);
    if (!navigator.onLine) return setMsg(labels.offline);
    setState("busy");
    setMsg(null);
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
      const sb = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
      const up = await sb.storage.from(bucket).uploadToSignedUrl(path, token, file, {
        contentType: file.type,
      });
      if (up.error) throw new Error("upload");
      const done = await fetch("/api/partner/master/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ submissionId, path }),
      });
      if (!done.ok) throw new Error("complete");
      setState("done");
      setMsg(labels.done);
    } catch {
      setState("idle");
      setMsg(labels.failed);
    }
  }

  return (
    <div className="grid gap-2">
      {state === "done" && !msg ? <p className="text-sm text-text-2">{labels.have}</p> : null}
      <input
        type="file"
        aria-label={labels.choose}
        accept="video/mp4,video/quicktime,video/x-matroska"
        disabled={state === "busy"}
        onChange={(e) => {
          setFile(e.target.files?.[0] ?? null);
          setMsg(null);
        }}
        className="min-h-11 w-full rounded-md border border-border bg-bg px-3 text-text"
      />
      <button
        type="button"
        onClick={go}
        disabled={!file || state === "busy"}
        className="inline-flex min-h-11 w-fit items-center rounded-md border border-border bg-surface-2 px-5 text-sm font-semibold disabled:opacity-60"
      >
        {state === "busy" ? labels.uploading : labels.upload}
      </button>
      {!file && state !== "busy" ? <p className="text-sm text-text-2">{labels.choose}</p> : null}
      {msg ? (
        <p role="status" className="text-sm">
          {msg}
        </p>
      ) : null}
    </div>
  );
}
