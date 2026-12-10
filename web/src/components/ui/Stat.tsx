import { TrendingDown, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";

/** A grey band of stats separated by dividers. */
export function StatStrip({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <section className="stat-strip stagger" aria-label={label}>
      {children}
    </section>
  );
}

/**
 * One stat. The value is shown two-tone: `value` in full colour and `rest` faded,
 * like "1 248,320" or "3 / 30".
 */
export function Stat({
  label,
  value,
  rest,
  foot,
  trend,
}: {
  label: ReactNode;
  value: ReactNode;
  rest?: ReactNode;
  foot?: ReactNode;
  trend?: { text: string; down?: boolean };
}) {
  return (
    <div className="stat">
      <p className="stat-label">{label}</p>
      <p className="stat-value">
        {value}
        {rest !== undefined ? <span className="rest">{rest}</span> : null}
      </p>
      {foot || trend ? (
        <p className="stat-foot">
          {foot ? <span>{foot}</span> : null}
          {trend ? (
            <span className={trend.down ? "trend down" : "trend"}>
              {trend.down ? <TrendingDown size={15} aria-hidden /> : <TrendingUp size={15} aria-hidden />}
              {trend.text}
            </span>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
