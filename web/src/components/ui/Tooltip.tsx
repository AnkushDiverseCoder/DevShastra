import type { CSSProperties, ReactNode } from "react";

export type TipRow = { text: ReactNode; color?: string };

/** Ink tooltip shown on hover or keyboard focus. Rows get a coloured bar, like a chart legend. */
export function Tooltip({ rows, foot, children }: { rows: TipRow[]; foot?: ReactNode; children: ReactNode }) {
  return (
    <span className="tip">
      {children}
      <span className="tip-bubble" role="tooltip">
        {rows.map((r, i) => (
          <span key={i} className="tip-row" style={r.color ? ({ "--tip-color": r.color } as CSSProperties) : undefined}>
            {r.text}
          </span>
        ))}
        {foot ? <span className="tip-foot block">{foot}</span> : null}
      </span>
    </span>
  );
}
