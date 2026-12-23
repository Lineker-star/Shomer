"use client";

import { useEffect, useState } from "react";

/** Light / dark switch. The choice is remembered in this browser (localStorage); the inline script in the layout applies it before first paint. */
export function ThemeToggle({
  toDark,
  toLight,
  className = "",
}: {
  toDark: string;
  toLight: string;
  className?: string;
}) {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark");
  }, []);

  function flip() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    // Keep the phone's status bar colour in step with the theme.
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((m) => m.setAttribute("content", next === "dark" ? "#0b1220" : "#ffffff"));
    try {
      localStorage.setItem("shomer-theme", next);
    } catch {
      /* private mode: the choice just lasts for this page */
    }
    setDark(!dark);
  }

  return (
    <button
      type="button"
      onClick={flip}
      aria-label={dark ? toLight : toDark}
      title={dark ? toLight : toDark}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text hover:border-primary ${className}`}
    >
      {dark ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
          <circle cx="12" cy="12" r="4.5" fill="currentColor" />
          <path
            d="M12 2v2.5M12 19.5V22M2 12h2.5M19.500 12H22M4.900 4.900l1.800 1.800M17.300 17.300l1.800 1.800M4.900 19.100l1.800-1.800M17.300 6.700l1.800-1.800"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path
            d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"
            fill="currentColor"
          />
        </svg>
      )}
    </button>
  );
}
