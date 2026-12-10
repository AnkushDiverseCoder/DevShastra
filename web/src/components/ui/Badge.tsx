import type { ReactNode } from "react";

import type { Level } from "@/lib/types";

import { cn } from "./cn";

const LEVEL_LABEL: Record<Level, string> = { MEDIUM: "Medium", HARD: "Hard", ADVANCED: "Advanced" };

/** Uppercase pill. Tones: medium, hard, advanced, type, draft, published, soon. */
export function Badge({ tone, children, className }: { tone?: string; children: ReactNode; className?: string }) {
  return <span className={cn("badge", tone && `badge-${tone}`, className)}>{children}</span>;
}

export function LevelBadge({ level }: { level: Level }) {
  return <Badge tone={level.toLowerCase()}>{LEVEL_LABEL[level]}</Badge>;
}

type PillTone = "green" | "amber" | "violet" | "rose" | "muted";

/** "● On duty" style status: tinted pill with a dot. `live` makes the dot breathe. */
export function StatusPill({ tone = "green", live, children }: { tone?: PillTone; live?: boolean; children: ReactNode }) {
  return <span className={cn("status-pill", tone !== "green" && tone, live && "live")}>{children}</span>;
}
