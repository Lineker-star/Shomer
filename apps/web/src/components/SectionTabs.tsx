"use client";
import { useEffect, useRef, useState } from "react";

type Tab = { id: string; label: string };

/**
 * Phone and tablet only: turns a long page into app-style tabs. Panes are marked `data-tabpane="<id>"` inside the
 * nearest `[data-tabscope]`; everything is visible without JavaScript and on desktop. Only the chosen pane shows
 * below the `lg` breakpoint, so a screen never turns into one very long scroll.
 */
export function SectionTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const [small, setSmall] = useState(false);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => setSmall(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const scope = bar.current?.closest("[data-tabscope]");
    if (!scope) return;
    const ids = new Set(tabs.map((t) => t.id));
    scope.querySelectorAll<HTMLElement>("[data-tabpane]").forEach((el) => {
      const id = el.dataset.tabpane ?? "";
      el.style.display = small && ids.has(id) && id !== active ? "none" : "";
    });
  }, [active, small, tabs]);

  function pick(id: string) {
    navigator.vibrate?.(6);
    setActive(id);
  }

  return (
    <div
      ref={bar}
      role="tablist"
      aria-label={label}
      className="section-tabs sticky top-[calc(3rem+env(safe-area-inset-top))] z-30 -mx-4 flex gap-1 overflow-x-auto border-b border-border bg-bg/90 px-4 py-2 backdrop-blur lg:hidden"
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === active}
          onClick={() => pick(t.id)}
          className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-medium transition-colors ${
            t.id === active ? "bg-primary text-bg" : "bg-surface-2 text-text-2 active:bg-surface"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
