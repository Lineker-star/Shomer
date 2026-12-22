/** Original Shomerr mark: a watchtower lamp with a flame (the watchman's light). */
export function LogoMark({ size = 48, title }: { size?: number; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      fill="none"
    >
      <path
        d="M24 3c4 6 10 10 10 18 0 6-4.5 10-10 10s-10-4-10-10c0-4 2.5-6.5 4.500-9 .5 3 2.500 4 3.500 4-1-4 0-9 2-13z"
        fill="#7c3aed"
      />
      <path
        d="M24 15c2 3 5 5 5 9 0 3-2.200 5-5 5s-5-2-5-5c0-2 1.200-3.300 2.200-4.500.3 1.500 1.300 2 1.800 2-.5-2 0-5 1-6.500z"
        fill="#a78bfa"
      />
      <path
        d="M17 33h14l-2 11H19z"
        fill="#0b1f4d"
        stroke="#a78bfa"
        strokeWidth="1.500"
        strokeLinejoin="round"
      />
      <path d="M15 33h18" stroke="#a78bfa" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-semibold uppercase tracking-[0.35em] ${className}`} dir="ltr">
      Shomerr
    </span>
  );
}
