"use client";

import { useMusic, type Track } from "./MusicPlayer";

const btn =
  "inline-flex min-h-11 items-center rounded-md border border-border bg-surface-2 px-4 text-sm font-semibold hover:border-primary";

export function QueueButtons({
  tracks,
  labels,
  single = false,
}: {
  tracks: Track[];
  labels: { playAll: string; shuffle: string; addToQueue: string; added: string };
  single?: boolean;
}) {
  const music = useMusic();
  if (!music || tracks.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {single ? null : (
        <>
          <button type="button" className={btn} onClick={() => music.play(tracks)}>
            {labels.playAll}
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => music.play(tracks, { shuffle: true })}
          >
            {labels.shuffle}
          </button>
        </>
      )}
      <button type="button" className={btn} onClick={() => music.enqueue(tracks)}>
        {labels.addToQueue}
      </button>
    </div>
  );
}
