"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const KEY = "shomer-recent-searches";
const read = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 8) : [];
  } catch {
    return [];
  }
};

/** Remembers searches in this browser only (never sent anywhere). `remember` saves the current query; otherwise it lists them. */
export function RecentSearches({
  remember,
  title,
  clearLabel,
  locale,
}: {
  remember?: string;
  title: string;
  clearLabel: string;
  locale: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState<string[]>([]);
  useEffect(() => {
    if (remember) {
      const next = [remember, ...read().filter((x) => x.toLowerCase() !== remember.toLowerCase())];
      try {
        localStorage.setItem(KEY, JSON.stringify(next.slice(0, 8)));
      } catch {
        /* storage blocked */
      }
      return;
    }
    setItems(read());
  }, [remember]);
  if (remember || items.length === 0) return null;
  return (
    <section aria-labelledby="recent-s" className="grid gap-2">
      <div className="flex items-center justify-between gap-3">
        <h2 id="recent-s" className="text-fluid-lg font-semibold">
          {title}
        </h2>
        <button
          type="button"
          className="min-h-11 px-2 text-sm text-primary underline underline-offset-4"
          onClick={() => {
            try {
              localStorage.removeItem(KEY);
            } catch {
              /* ignore */
            }
            setItems([]);
          }}
        >
          {clearLabel}
        </button>
      </div>
      <ul className="flex flex-wrap gap-2">
        {items.map((q) => (
          <li key={q}>
            <button
              type="button"
              onClick={() => router.push(`/${locale}/search?q=${encodeURIComponent(q)}`)}
              className="inline-flex min-h-11 items-center rounded-full border border-border bg-surface px-4 text-sm hover:border-primary"
            >
              {q}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
