"use client";

import { useEffect, useRef, useState } from "react";

interface Msg {
  id: string;
  name: string;
  body: string;
  at: string;
  mine: boolean;
}
export interface ChatLabels {
  title: string;
  empty: string;
  placeholder: string;
  send: string;
  offline: string;
  waiting: string;
  rules: string;
  you: string;
  errors: Record<string, string>;
}

/** Polls every 3 s while the page is visible. The server decides who may read or write (open live session required). */
export function LiveChat({ slug, labels }: { slug: string; labels: ChatLabels }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "waiting" | "offline">("loading");
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useRef<string | null>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (stop) return;
      if (document.visibilityState === "visible") {
        try {
          const q = new URLSearchParams({ slug, ...(last.current ? { after: last.current } : {}) });
          const r = await fetch(`/api/live/chat?${q}`, { cache: "no-store" });
          if (r.status === 403)
            setState("waiting"); // the stream session has not opened yet
          else if (!r.ok) setState("offline");
          else {
            const j = (await r.json()) as { messages: Msg[] };
            setState("ready");
            if (j.messages.length > 0) {
              last.current = j.messages[j.messages.length - 1]!.at;
              setMsgs((m) => {
                const seen = new Set(m.map((x) => x.id));
                return [...m, ...j.messages.filter((x) => !seen.has(x.id))].slice(-200);
              });
            }
          }
        } catch {
          setState("offline");
        }
      }
      timer = setTimeout(() => void tick(), 3000);
    };
    void tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [slug]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [msgs.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setErr(null);
    // Cleared now, not when the server answers: by then the viewer may be typing the next message.
    const sent = text;
    const restore = () => setText((now) => now || sent);
    setText("");
    try {
      const r = await fetch("/api/live/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, text: sent }),
      });
      if (!r.ok) {
        restore();
        const j = (await r.json().catch(() => ({}))) as { error?: { code?: string } };
        setErr(labels.errors[j.error?.code ?? ""] ?? labels.errors.generic ?? "");
      }
    } catch {
      restore();
      setErr(labels.offline);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label={labels.title}
      className="grid gap-2 rounded-lg border border-border bg-surface p-4"
    >
      <h2 className="text-fluid-base font-semibold">{labels.title}</h2>
      {state === "offline" ? (
        <p role="status" className="text-sm text-warning">
          {labels.offline}
        </p>
      ) : null}
      {state === "waiting" ? (
        <p role="status" className="text-sm text-text-2">
          {labels.waiting}
        </p>
      ) : null}
      <ul
        ref={list}
        aria-live="polite"
        className="grid max-h-64 content-start gap-1 overflow-y-auto"
      >
        {msgs.length === 0 && state === "ready" ? (
          <li className="text-sm text-text-2">{labels.empty}</li>
        ) : null}
        {msgs.map((m) => (
          <li key={m.id} className="text-sm break-words">
            <strong className={m.mine ? "text-primary" : ""}>{m.mine ? labels.you : m.name}</strong>
            : {m.body}
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => void send(e)} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          placeholder={labels.placeholder}
          aria-label={labels.placeholder}
          autoComplete="off"
          className="min-h-11 min-w-0 flex-1 rounded-md border border-border bg-bg px-3"
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="min-h-11 shrink-0 rounded-md bg-primary px-4 font-semibold text-bg disabled:opacity-50"
        >
          {labels.send}
        </button>
      </form>
      {err ? (
        <p role="alert" className="text-sm text-danger">
          {err}
        </p>
      ) : null}
      <p className="text-xs text-text-2">{labels.rules}</p>
    </section>
  );
}
