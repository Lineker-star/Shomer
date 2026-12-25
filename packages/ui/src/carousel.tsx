"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "./primitives";

export function ContentRail({
  title,
  items,
  prevLabel,
  nextLabel,
  scrollLabel,
  seeAll,
}: {
  title: string;
  items: ReactNode[];
  prevLabel: string;
  nextLabel: string;
  scrollLabel: string;
  seeAll?: ReactNode;
}) {
  const scroller = useRef<HTMLUListElement>(null);
  const scrollBy = (direction: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    // "next" always follows the reading direction: right in LTR, left in RTL.
    const rtl = getComputedStyle(el).direction === "rtl";
    el.scrollBy({ left: direction * (rtl ? -1 : 1) * el.clientWidth * 0.8, behavior: "smooth" });
  };
  return (
    <section aria-label={title} className="grid gap-3">
      <div className="flex items-center justify-between gap-4">
        <h2 className="rail-title text-fluid-lg font-semibold">{title}</h2>
        <div className="flex items-center gap-2">
          {seeAll}
          {/* Touch screens swipe; the arrows are for mouse and keyboard. */}
          <div className="hidden items-center gap-2 pointer-fine:flex">
            <Button
              variant="secondary"
              size="icon"
              onClick={() => scrollBy(-1)}
              aria-label={prevLabel}
            >
              <span aria-hidden className="rtl:rotate-180">
                ‹
              </span>
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={() => scrollBy(1)}
              aria-label={nextLabel}
            >
              <span aria-hidden className="rtl:rotate-180">
                ›
              </span>
            </Button>
          </div>
        </div>
      </div>
      <ul
        ref={scroller}
        tabIndex={0}
        aria-label={scrollLabel}
        className="rail-scroll -mx-2 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-2 pb-4 pt-3"
      >
        {items.map((item, i) => (
          <li key={i} className="w-36 shrink-0 snap-start sm:w-44 lg:w-48">
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}

export interface HeroSlide {
  id: string;
  title: string;
  tagline: string;
  badge?: ReactNode;
  actions?: ReactNode;
}

export function HeroBanner({
  slides,
  label,
  pauseLabel,
  playLabel,
  prevLabel,
  nextLabel,
  intervalMs = 7000,
}: {
  slides: HeroSlide[];
  label: string;
  pauseLabel: string;
  playLabel: string;
  prevLabel: string;
  nextLabel: string;
  intervalMs?: number;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const rotating = !paused && !reduced && slides.length > 1;
  useEffect(() => {
    if (!rotating) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % slides.length), intervalMs);
    return () => clearInterval(t);
  }, [rotating, slides.length, intervalMs]);

  const slide = slides[index];
  if (!slide) return null;
  const go = (d: number) => setIndex((i) => (i + d + slides.length) % slides.length);

  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      className="relative overflow-hidden rounded-lg border border-border bg-linear-to-br from-surface-2 via-surface to-bg"
    >
      <div aria-live={rotating ? "off" : "polite"} className="grid gap-4 p-6 sm:p-10">
        {slide.badge}
        <h2 className="text-fluid-hero font-semibold leading-tight">{slide.title}</h2>
        <p className="max-w-prose text-fluid-base text-text-2">{slide.tagline}</p>
        {slide.actions ? <div className="flex flex-wrap gap-2">{slide.actions}</div> : null}
      </div>
      {slides.length > 1 ? (
        <div className="flex items-center gap-2 border-t border-border bg-surface/80 p-3">
          <Button variant="ghost" size="icon" onClick={() => go(-1)} aria-label={prevLabel}>
            <span aria-hidden className="rtl:rotate-180">
              ‹
            </span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? playLabel : pauseLabel}
          >
            <span aria-hidden>{paused ? "▶" : "⏸"}</span>
          </Button>
          <Button variant="ghost" size="icon" onClick={() => go(1)} aria-label={nextLabel}>
            <span aria-hidden className="rtl:rotate-180">
              ›
            </span>
          </Button>
          <span className="ms-auto text-xs text-text-2" aria-hidden>
            {index + 1} / {slides.length}
          </span>
        </div>
      ) : null}
    </section>
  );
}
