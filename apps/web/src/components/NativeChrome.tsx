"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

/** Pages that are tab-bar roots: they keep the normal header. Everything else gets a native-style back bar on phones and tablets. */
const ROOTS = new Set(["/", "/explore", "/search", "/community", "/my-list", "/account"]);

export function NativeBackBar() {
  const t = useTranslations("Common");
  const path = usePathname() ?? "";
  const router = useRouter();
  const bare = path.replace(/^\/[a-zA-Z-]+(?=\/|$)/, "") || "/";
  const inner = !ROOTS.has(bare) && !bare.startsWith("/watch") && !bare.startsWith("/live/");
  const [title, setTitle] = useState("");

  useEffect(() => {
    document.body.dataset.inner = inner ? "1" : "";
    if (!inner) return;
    const read = () => setTitle(document.title.split(" · ")[0] ?? "");
    read();
    const el = document.querySelector("title");
    if (!el) return;
    const obs = new MutationObserver(read);
    obs.observe(el, { childList: true });
    return () => obs.disconnect();
  }, [inner, path]);

  // Swipe in from the leading screen edge to go back, like a native app.
  useEffect(() => {
    if (!inner) return;
    let x0 = 0;
    let y0 = 0;
    let armed = false;
    const rtl = () => getComputedStyle(document.documentElement).direction === "rtl";
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t || e.touches.length !== 1) return;
      x0 = t.clientX;
      y0 = t.clientY;
      const edge = 28;
      armed = rtl() ? x0 > window.innerWidth - edge : x0 < edge;
    };
    const end = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      if (!armed || !t) return;
      armed = false;
      const dx = (rtl() ? -1 : 1) * (t.clientX - x0);
      if (dx > 90 && Math.abs(t.clientY - y0) < 60) {
        navigator.vibrate?.(8);
        if (window.history.length > 1) router.back();
      }
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchend", end, { passive: true });
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchend", end);
    };
  }, [inner, router]);

  if (!inner) return null;
  return (
    <div className="native-back sticky top-0 z-40 flex min-h-12 items-center gap-1 border-b border-border bg-surface/95 px-2 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
      <button
        type="button"
        aria-label={t("back")}
        onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
        className="inline-flex size-11 items-center justify-center rounded-full text-text active:bg-surface-2"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden
          className="rtl:rotate-180"
        >
          <path
            d="M15 5l-7 7 7 7"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <span className="min-w-0 flex-1 truncate text-base font-semibold" aria-hidden>
        {title}
      </span>
    </div>
  );
}

/** Pull down at the top of a page to refresh it, like a native list. Touch screens only. */
export function PullToRefresh({ label }: { label: string }) {
  const router = useRouter();
  const start = useRef<number | null>(null);
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const ok = (e: TouchEvent) => {
      const el = e.target as HTMLElement | null;
      return !el?.closest("video,input,textarea,select,[data-no-ptr],dialog");
    };
    const down = (e: TouchEvent) => {
      start.current = window.scrollY <= 0 && ok(e) ? (e.touches[0]?.clientY ?? null) : null;
    };
    const move = (e: TouchEvent) => {
      if (start.current === null || busy) return;
      const dy = (e.touches[0]?.clientY ?? 0) - start.current;
      setPull(dy > 0 && window.scrollY <= 0 ? Math.min(dy * 0.5, 90) : 0);
    };
    const up = () => {
      if (pull >= 60 && !busy) {
        setBusy(true);
        router.refresh();
        window.setTimeout(() => setBusy(false), 900);
      }
      start.current = null;
      setPull(0);
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up);
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
    };
  }, [pull, busy, router]);

  const shown = busy ? 56 : pull;
  if (shown <= 0) return null;
  return (
    <div
      role="status"
      aria-label={label}
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center pt-[env(safe-area-inset-top)] lg:hidden"
      style={{ transform: `translateY(${shown - 40}px)` }}
    >
      <span
        className={`grid size-10 place-items-center rounded-full border border-border bg-surface shadow-md ${busy ? "animate-spin" : ""}`}
        style={busy ? undefined : { transform: `rotate(${pull * 4}deg)` }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path
            d="M20 12a8 8 0 1 1-2.5-5.800M20 4v5h-5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </div>
  );
}
