"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Makes long pages feel alive: sections below the fold glide in as they scroll into view.
 * Sections already on screen are untouched (no flash), and people who prefer reduced motion get nothing.
 */
export function ScrollReveal() {
  const path = usePathname();
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) return;
    const targets = [
      ...document.querySelectorAll<HTMLElement>("main section[aria-label], main [data-reveal]"),
    ];
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).classList.add("reveal-in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
    for (const el of targets) {
      if (el.getBoundingClientRect().top < window.innerHeight) continue;
      el.classList.add("reveal");
      io.observe(el);
    }
    return () => io.disconnect();
  }, [path]);
  return null;
}
