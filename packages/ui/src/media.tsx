import type { ReactNode } from "react";
import { cn } from "./cn";
import { ProgressBar } from "./primitives";

export type CardVariant = "film" | "series" | "episode" | "music" | "kids";

const aspect: Record<CardVariant, string> = {
  film: "aspect-[2/3]",
  series: "aspect-[2/3]",
  episode: "aspect-video",
  music: "aspect-square",
  kids: "aspect-[4/3]",
};

export interface TitleCardProps {
  variant: CardVariant;
  title: string;
  subtitle?: string;
  /** When absent the card is not interactive (no dead links). */
  href?: string;
  imageSrc?: string;
  /** 0–100; shows a progress bar for continue-watching. */
  progress?: number;
  progressLabel?: string;
  badges?: ReactNode;
  /** Shown when the viewer lacks access, e.g. "Included in Family plan". */
  lockedLabel?: string;
}

export function TitleCard({
  variant,
  title,
  subtitle,
  href,
  imageSrc,
  progress,
  progressLabel,
  badges,
  lockedLabel,
}: TitleCardProps) {
  const initial = [...title][0] ?? "";
  const body = (
    <>
      <div
        className={cn(
          "relative w-full overflow-hidden rounded-lg border border-border shadow-md",
          variant === "kids" ? "bg-kids-bg" : "bg-surface-2",
          aspect[variant],
        )}
      >
        {imageSrc ? (
          <img
            src={imageSrc}
            alt=""
            className="size-full object-cover transition-transform duration-500 group-hover:scale-110"
            loading="lazy"
          />
        ) : (
          <div
            aria-hidden
            className="grid size-full place-items-center bg-linear-to-br from-surface-2 to-bg text-fluid-xl font-semibold text-accent"
          >
            {initial}
          </div>
        )}
        <div
          aria-hidden
          hidden={!href}
          className="pointer-events-none absolute inset-0 grid place-items-center bg-linear-to-t from-black/75 via-black/10 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          <span className="grid size-12 place-items-center rounded-full bg-white/90 text-lg text-violet-800 shadow-lg transition-transform duration-300 group-hover:scale-110 rtl:-scale-x-100">
            ▶
          </span>
        </div>
        {badges ? (
          <div className="absolute start-2 top-2 flex flex-wrap gap-1">{badges}</div>
        ) : null}
        {lockedLabel ? (
          <div className="absolute inset-x-0 bottom-0 bg-bg/90 px-2 py-1 text-xs text-text">
            <span aria-hidden>🔒 </span>
            {lockedLabel}
          </div>
        ) : null}
      </div>
      {progress !== undefined ? (
        <ProgressBar value={progress} label={progressLabel ?? title} className="mt-2" />
      ) : null}
      <div className="mt-2 text-start">
        <p className="line-clamp-2 text-sm font-medium text-text">{title}</p>
        {subtitle ? <p className="line-clamp-1 text-xs text-text-2">{subtitle}</p> : null}
      </div>
    </>
  );
  const shared = "group card-lift block w-full min-w-0";
  return href ? (
    <a href={href} className={cn(shared, "rounded-md focus-visible:outline-2")}>
      {body}
    </a>
  ) : (
    <article className={shared}>{body}</article>
  );
}

export interface EpisodeItem {
  id: string;
  number: number;
  title: string;
  synopsis?: string;
  durationLabel: string;
  progress?: number;
  progressLabel?: string;
  current?: boolean;
  /** When set, the title is a link (e.g. to the watch page). */
  href?: string;
  /** Visible only to screen readers, e.g. "Play". */
  actionLabel?: string;
  /** When set, a "save to device" link is shown beside the duration. */
  downloadHref?: string;
  downloadLabel?: string;
}

export function EpisodeList({ episodes, label }: { episodes: EpisodeItem[]; label: string }) {
  return (
    <ol
      aria-label={label}
      className="divide-y divide-border rounded-lg border border-border bg-surface"
    >
      {episodes.map((e) => (
        <li
          key={e.id}
          aria-current={e.current ? "true" : undefined}
          className={cn("flex items-center gap-4 p-3", e.current && "bg-surface-2")}
        >
          <span className="w-8 text-center text-fluid-base font-semibold text-accent">
            {e.number}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">
              {e.href ? (
                <a href={e.href} className="text-primary underline underline-offset-4">
                  {e.actionLabel ? <span className="sr-only">{e.actionLabel}: </span> : null}
                  {e.title}
                </a>
              ) : (
                e.title
              )}
            </p>
            {e.synopsis ? (
              <p className="mt-1 line-clamp-3 text-xs text-text-2">{e.synopsis}</p>
            ) : null}
            {e.progress !== undefined ? (
              <ProgressBar value={e.progress} label={e.progressLabel ?? e.title} className="mt-2" />
            ) : null}
          </div>
          <span className="text-xs text-text-2">{e.durationLabel}</span>
          {e.downloadHref ? (
            <a
              href={e.downloadHref}
              className="inline-flex min-h-11 items-center gap-1 rounded-md border border-border px-3 text-xs font-medium hover:bg-surface-2"
            >
              <span aria-hidden>⬇</span>
              {e.downloadLabel}
            </a>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

export interface PlayerShellLabels {
  region: string;
  subtitles: string;
  quality: string;
  fullscreen: string;
  play: string;
  /** Why the controls are disabled until Phase 6. */
  disabledReason: string;
}

/** Frame for the Phase 6 player. Controls are visibly disabled with a reason until playback exists. */
export function PlayerShell({
  title,
  labels,
  children,
  footer,
}: {
  title: string;
  labels: PlayerShellLabels;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const control =
    "inline-flex min-h-11 min-w-11 cursor-not-allowed items-center justify-center rounded-md bg-surface-2 px-3 text-sm text-text opacity-70";
  return (
    <section
      aria-label={labels.region}
      className="overflow-hidden rounded-lg border border-border bg-black"
    >
      <div className="relative grid aspect-video place-items-center bg-linear-to-br from-surface to-bg">
        {children}
        <p className="absolute start-4 top-4 rounded-sm bg-bg/80 px-2 py-1 text-sm font-medium">
          {title}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 bg-surface p-3">
        {[labels.play, labels.subtitles, labels.quality, labels.fullscreen].map((l) => (
          <button key={l} type="button" disabled title={labels.disabledReason} className={control}>
            {l}
          </button>
        ))}
        <span className="text-xs text-text-2">{labels.disabledReason}</span>
        <div className="ms-auto">{footer}</div>
      </div>
    </section>
  );
}

export interface DownloadItemProps {
  title: string;
  statusLabel: string;
  progress?: number;
  progressLabel: string;
  detail?: string;
  actions?: ReactNode;
}

export function DownloadItem({
  title,
  statusLabel,
  progress,
  progressLabel,
  detail,
  actions,
}: DownloadItemProps) {
  return (
    <div className="flex items-center gap-4 rounded-lg border border-border bg-surface p-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{title}</p>
        <p className="text-xs text-text-2">
          {statusLabel}
          {detail ? ` · ${detail}` : ""}
        </p>
        {progress !== undefined ? (
          <ProgressBar value={progress} label={progressLabel} className="mt-2" />
        ) : null}
      </div>
      {actions}
    </div>
  );
}
