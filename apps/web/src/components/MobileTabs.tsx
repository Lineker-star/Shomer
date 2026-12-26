"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Link } from "@/i18n/navigation";

type Tab = {
  href: string;
  label: string;
  icon: "home" | "explore" | "search" | "list" | "me" | "community";
};
const PATHS: Record<Tab["icon"], string> = {
  home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  explore: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm3.500 5.500-2 5-5 2 2-5z",
  search: "M11 4a7 7 0 1 0 4.200 12.600l4.100 4.100 1.400-1.400-4.100-4.100A7 7 0 0 0 11 4z",
  list: "M5 3h14a1 1 0 0 1 1 1v17l-8-4-8 4V4a1 1 0 0 1 1-1z",
  community:
    "M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2c-2.700 0-8 1.300-8 4v2h16v-2c0-2.700-5.300-4-8-4zm8 0c-.300 0-.600 0-1 .100 1.200.900 2 2.100 2 3.900v2h6v-2c0-2.700-4.700-4-7-4z",
  me: "M12 12a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zm0 2c-4.400 0-8 2.200-8 5v2h16v-2c0-2.800-3.600-5-8-5z",
};

/** App-style bottom tab bar for phones (hidden from md up). Plain links, so it works without extra data loading. */
export function MobileTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  const path = usePathname() ?? "";
  const [typing, setTyping] = useState(false);
  const [away, setAway] = useState(false);
  // Like native apps: the bar slides away while you scroll down for more room, and returns when you scroll up.
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 12) return;
      setAway(y > last && y > 160);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // Like a native tab bar: it steps aside while the on-screen keyboard is open.
  useEffect(() => {
    const field = (t: EventTarget | null) =>
      t instanceof HTMLElement &&
      t.matches("input:not([type=checkbox]):not([type=radio]):not([type=hidden]),textarea,select");
    const on = (e: FocusEvent) => field(e.target) && setTyping(true);
    const off = () => setTyping(false);
    document.addEventListener("focusin", on);
    document.addEventListener("focusout", off);
    return () => {
      document.removeEventListener("focusin", on);
      document.removeEventListener("focusout", off);
    };
  }, []);
  const bare = path.replace(/^\/[a-zA-Z-]+(?=\/|$)/, "") || "/";
  const active = (href: string) =>
    href === "/"
      ? bare === "/"
      : bare === href.split("?")[0] || bare.startsWith(`${href.split("?")[0]}/`);
  if (typing) return null;
  return (
    <nav
      aria-label={label}
      data-away={away || undefined}
      className="mobile-tabs glass fixed inset-x-0 bottom-0 z-50 border-t border-border pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgb(0_0_0/0.18)] lg:hidden"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {tabs.map((tab) => {
          const on = active(tab.href);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={on ? "page" : undefined}
                onClick={(e) => {
                  navigator.vibrate?.(8);
                  // Tapping the tab you are on scrolls back to the top, like a native app.
                  if (on) {
                    e.preventDefault();
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }
                }}
                className={`relative flex min-h-16 flex-col items-center justify-center gap-0 text-[0.7rem] font-medium transition-colors active:scale-95 ${on ? "text-primary" : "text-text-2"}`}
              >
                <span
                  aria-hidden
                  className={`grid h-8 w-14 place-items-center rounded-full transition-all duration-200 ${on ? "bg-primary/20" : "bg-transparent"}`}
                >
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    aria-hidden
                    fill={on ? "currentColor" : "none"}
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  >
                    <path d={PATHS[tab.icon]} />
                  </svg>
                </span>
                <span>{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
