/** Accessible bar chart (server-rendered SVG) with a visually hidden table for screen readers. */
export function StatsChart({
  points,
  label,
  valueLabel,
}: {
  points: { day: string; value: number }[];
  label: string;
  valueLabel: (v: number) => string;
}) {
  const max = Math.max(1, ...points.map((p) => p.value));
  const w = 600;
  const h = 140;
  const bw = w / points.length;
  return (
    <figure className="grid gap-2">
      <svg viewBox={`0 0 ${w} ${h + 4}`} role="img" aria-label={label} className="w-full">
        <defs>
          <linearGradient id="bar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7c3aed" />
            <stop offset="100%" stopColor="#1e3a8a" />
          </linearGradient>
        </defs>
        {points.map((p, i) => {
          const bh = Math.max(p.value > 0 ? 3 : 1, (p.value / max) * h);
          return (
            <rect
              key={p.day}
              x={i * bw + bw * 0.12}
              y={h - bh}
              width={bw * 0.76}
              height={bh}
              rx={2}
              fill={p.value > 0 ? "url(#bar)" : "#e2e8f0"}
            >
              <title>{`${p.day}: ${valueLabel(p.value)}`}</title>
            </rect>
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {points.map((p) => (
            <tr key={p.day}>
              <th scope="row">{p.day}</th>
              <td>{valueLabel(p.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
