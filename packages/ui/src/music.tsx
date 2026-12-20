import { Button, ProgressBar } from "./primitives";

export interface MiniPlayerLabels {
  region: string;
  play: string;
  pause: string;
  previous: string;
  next: string;
  progress: string;
  disabledReason: string;
}

/** Presentational mini-player. Queue/shuffle/repeat and real audio arrive in Phase 6; skip buttons stay disabled with a reason. */
export function MusicMiniPlayer({
  title,
  artist,
  playing,
  progress,
  labels,
  onToggle,
  canSkip = false,
}: {
  title: string;
  artist: string;
  playing: boolean;
  progress: number;
  labels: MiniPlayerLabels;
  onToggle?: () => void;
  canSkip?: boolean;
}) {
  return (
    <section
      aria-label={labels.region}
      className="grid gap-2 rounded-lg border border-border bg-surface-2 p-3"
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{title}</p>
          <p className="truncate text-xs text-text-2">{artist}</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          disabled={!canSkip}
          reason={labels.disabledReason}
          aria-label={labels.previous}
        >
          <span aria-hidden className="rtl:rotate-0">
            ⏮
          </span>
        </Button>
        <Button
          size="icon"
          onClick={onToggle}
          disabled={!onToggle}
          reason={labels.disabledReason}
          aria-label={playing ? labels.pause : labels.play}
        >
          <span aria-hidden>{playing ? "⏸" : "▶"}</span>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          disabled={!canSkip}
          reason={labels.disabledReason}
          aria-label={labels.next}
        >
          <span aria-hidden>⏭</span>
        </Button>
      </div>
      {/* The progress bar keeps its left-to-right direction in RTL (SPEC 7.4). */}
      <div dir="ltr">
        <ProgressBar value={progress} label={labels.progress} />
      </div>
    </section>
  );
}
