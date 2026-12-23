/** Shown while a page streams in: skeleton rails instead of a blank screen. */
export default function Loading() {
  return (
    <div className="grid gap-6" role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">…</span>
      <div className="skeleton h-40 rounded-3xl sm:h-56" />
      {[0, 1].map((r) => (
        <div key={r} className="grid gap-3">
          <div className="skeleton h-6 w-40 rounded-md" />
          <div className="flex gap-3 overflow-hidden">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="skeleton aspect-[2/3] w-28 shrink-0 rounded-lg sm:w-36" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
