import type { CSSProperties } from "react";

import { cn } from "./cn";

export type Segment = { label: string; value: number; display?: string };

/**
 * Proportional bar with a label, value and dashed leader above each part and its percentage
 * below. The first three parts use the violet scale; `hatchLast` draws the last part hatched.
 */
export function SegmentBar({ parts, hatchLast, label }: { parts: Segment[]; hatchLast?: boolean; label: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <figure className="segbar" aria-label={label}>
      <div className="segbar-cols">
        {parts.map((p, i) => {
          const pct = (p.value / total) * 100;
          return (
            <div
              key={p.label}
              className={cn("seg", hatchLast && i === parts.length - 1 && "hatched")}
              style={{ flex: `${Math.max(pct, 9)} 1 0`, "--i": i } as CSSProperties}
            >
              <span className="seg-label">{p.label}</span>
              <span className="seg-value">{p.display ?? p.value}</span>
              <span className="seg-leader" aria-hidden />
              <span className="seg-bar" aria-hidden />
              <span className="seg-pct">{Math.round(pct)}%</span>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
