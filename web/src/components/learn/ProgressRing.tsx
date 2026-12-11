/** A circular progress ring. Pure and server-safe; pass value/max. */
export function ProgressRing({
  value,
  max,
  size = 52,
  stroke = 5,
  label,
  showText = true,
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  label: string;
  showText?: boolean;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max <= 0 ? 0 : Math.min(1, value / max);
  return (
    <span
      className="progress-ring"
      role="img"
      aria-label={`${label}: ${value} of ${max} (${Math.round(pct * 100)}%)`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} aria-hidden>
        <circle className="progress-ring-track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
        <circle
          className="progress-ring-arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
        />
      </svg>
      {showText ? <span className="progress-ring-label" aria-hidden>{Math.round(pct * 100)}%</span> : null}
    </span>
  );
}
