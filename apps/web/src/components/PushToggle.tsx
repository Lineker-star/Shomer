"use client";

import { useEffect, useState } from "react";

type Labels = {
  explain: string;
  enable: string;
  disable: string;
  test: string;
  enabled: string;
  denied: string;
  unsupported: string;
  failed: string;
};

const b64ToBytes = (s: string) => {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/** Soft prompt first (explains the value), the browser permission only after the user asks. */
export function PushToggle({ publicKey, labels }: { publicKey: string; labels: Labels }) {
  const [state, setState] = useState<"checking" | "unsupported" | "off" | "on" | "denied">(
    "checking",
  );
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      setState("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setState("denied");
      return;
    }
    void navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => setState(sub ? "on" : "off"))
      .catch(() => setState("off"));
  }, []);

  async function enable() {
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState("denied");
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: b64ToBytes(publicKey),
        }));
      const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
      });
      if (!res.ok) throw new Error("subscribe");
      setState("on");
    } catch {
      setMsg(labels.failed);
    }
  }

  async function disable() {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => undefined);
      await sub.unsubscribe().catch(() => undefined);
    }
    setState("off");
  }

  const btn =
    "inline-flex min-h-11 items-center rounded-md border border-border bg-surface-2 px-4 text-sm font-semibold hover:border-primary";
  return (
    <div className="grid gap-2" data-testid="push-toggle">
      <p className="text-text-2">{labels.explain}</p>
      {state === "unsupported" ? <p role="status">{labels.unsupported}</p> : null}
      {state === "denied" ? <p role="status">{labels.denied}</p> : null}
      {state === "off" ? (
        <button type="button" className={btn} onClick={() => void enable()}>
          {labels.enable}
        </button>
      ) : null}
      {state === "on" ? (
        <div className="flex flex-wrap items-center gap-3">
          <span role="status">{labels.enabled}</span>
          <button
            type="button"
            className={btn}
            onClick={() => void fetch("/api/push/test", { method: "POST" })}
          >
            {labels.test}
          </button>
          <button type="button" className={btn} onClick={() => void disable()}>
            {labels.disable}
          </button>
        </div>
      ) : null}
      {msg ? <p role="alert">{msg}</p> : null}
    </div>
  );
}
