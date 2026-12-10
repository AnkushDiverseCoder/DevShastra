import type { CSSProperties, ReactNode } from "react";

/** Chart legend entry: a short coloured bar and a label. */
export function Legend({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="legend" style={{ "--legend": color } as CSSProperties}>
      {children}
    </span>
  );
}
