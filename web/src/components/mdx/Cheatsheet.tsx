import type { ReactNode } from "react";

const COLORS = new Set(["saffron", "indigo", "sky", "green", "amber", "rose", "violet", "slate"]);

/** Grid wrapper for cheat sheet cards. */
export function Sheet({ children }: { children?: ReactNode }) {
  return <div className="sheet">{children}</div>;
}

/** One colour-coded cheat sheet card. */
export function Card({ title, color = "saffron", children }: { title?: string; color?: string; children?: ReactNode }) {
  const tone = COLORS.has(color) ? color : "saffron";
  return (
    <section className={`sheet-card tone-${tone}`}>
      {title ? <h3 className="sheet-card-title">{title}</h3> : null}
      <div className="sheet-card-body">{children}</div>
    </section>
  );
}
