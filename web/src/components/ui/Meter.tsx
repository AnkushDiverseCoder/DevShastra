import { cn } from "./cn";

/**
 * A row of rounded ticks, filled up to value/max. Used for progress and utilisation.
 * Ticks grow in one after another when the meter first appears.
 */
export function Meter({
  value,
  max = 100,
  ticks = 28,
  tone = "green",
  size = "md",
  label,
}: {
  value: number;
  max?: number;
  ticks?: number;
  tone?: "green" | "violet";
  size?: "md" | "lg";
  label: string;
}) {
  const ratio = max <= 0 ? 0 : Math.min(1, Math.max(0, value / max));
  const exact = ratio * ticks;
  const on = Math.floor(exact);
  const half = exact - on >= 0.5 ? 1 : 0;
  return (
    <div
      className={cn("meter", tone === "violet" && "violet", size === "lg" && "lg")}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      {Array.from({ length: ticks }, (_, i) => (
        <span
          key={i}
          className={cn("meter-tick", i < on && "on", i === on && half === 1 && "half")}
          style={i < on ? ({ "--i": i } as React.CSSProperties) : undefined}
        />
      ))}
    </div>
  );
}
