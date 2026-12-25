"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

const KEY = "shomer-vid";

function visitorId(): string {
  try {
    let v = localStorage.getItem(KEY);
    if (!v || !/^[0-9a-f-]{16,64}$/i.test(v)) {
      v = crypto.randomUUID();
      localStorage.setItem(KEY, v);
    }
    return v;
  } catch {
    return "";
  }
}

function send(kind: "page_view" | "click", path: string, title?: string) {
  if (navigator.doNotTrack === "1" || navigator.webdriver) return;
  const visitor = visitorId();
  if (!visitor) return;
  void fetch("/api/track", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind, path, visitor, title: title ?? null }),
    keepalive: true,
  }).catch(() => undefined);
}

/** Anonymous audience statistics: page views and clicks on titles (random browser id, no personal data). */
export function Tracker() {
  const path = usePathname();
  useEffect(() => {
    if (path) send("page_view", path);
  }, [path]);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href*='/title/']");
      const m = a?.getAttribute("href")?.match(/\/title\/([a-z0-9-]+)/);
      if (m) send("click", window.location.pathname, m[1]);
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);
  return null;
}
