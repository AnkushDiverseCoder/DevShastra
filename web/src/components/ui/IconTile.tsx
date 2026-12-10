import type { ReactNode } from "react";

import { cn } from "./cn";

export type Tone = "violet" | "orange" | "amber" | "green" | "rose" | "sky" | "ink";

/** Tinted rounded square that holds an icon. */
export function IconTile({ tone = "violet", size = "md", children }: { tone?: Tone; size?: "sm" | "md" | "lg"; children: ReactNode }) {
  return (
    <span className={cn("icon-tile", tone !== "violet" && tone, size !== "md" && size)} aria-hidden>
      {children}
    </span>
  );
}
