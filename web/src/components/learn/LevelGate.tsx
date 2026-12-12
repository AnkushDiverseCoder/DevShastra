"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { gateFor, isUnlocked, passedLevels } from "@/lib/learn/gate";
import { useLearn } from "@/lib/learn/store";
import { LEVELS, type LevelId } from "@/lib/learn/types";

const LABEL: Record<LevelId, string> = { basic: "Basic", intermediate: "Intermediate", advanced: "Advanced", interview: "Interview-ready" };

/** True when this level is locked for the signed-in learner. Guests, and the page before hydration, see it open. */
export function useLevelLocked(track: string, level: LevelId, checkpointLevels: LevelId[]): boolean {
  const s = useLearn();
  if (s?.mode !== "signed-in") return false;
  return !isUnlocked(checkpointLevels, passedLevels(s.checkpoints, track), level);
}

/**
 * The hard gate on a page: a signed-in learner below the level sees a lock panel instead of the children.
 * The API refuses the same actions, so this is only what the page shows.
 */
export function LevelGate({
  track,
  level,
  checkpointLevels,
  children,
}: {
  track: string;
  level: LevelId;
  checkpointLevels: LevelId[];
  children: ReactNode;
}) {
  const locked = useLevelLocked(track, level, checkpointLevels);
  if (!locked) return <>{children}</>;
  return <LockPanel track={track} level={level} checkpointLevels={checkpointLevels} />;
}

export function LockPanel({ track, level, checkpointLevels }: { track: string; level: LevelId; checkpointLevels: LevelId[] }) {
  const gate = gateFor(checkpointLevels, level) ?? LEVELS[0];
  const own = checkpointLevels.includes(level);
  return (
    <div className="lock-panel" role="region" aria-label="Level locked">
      <p className="lock-title">
        <Lock size={18} aria-hidden /> {LABEL[level]} is locked
      </p>
      <p className="text-sm">
        Pass the {LABEL[gate]} checkpoint to open it. Your account keeps every level you open.
        {own ? ` Already know this level? Pass its own checkpoint to skip ahead.` : null}
      </p>
      <div className="flex flex-wrap gap-2 mt-3">
        <Link href={`/learn/${track}/${gate}/checkpoint`} className="btn btn-dark btn-sm">
          {LABEL[gate]} checkpoint
        </Link>
        {own ? (
          <Link href={`/learn/${track}/${level}/checkpoint`} className="btn btn-secondary btn-sm">
            {LABEL[level]} checkpoint
          </Link>
        ) : null}
      </div>
    </div>
  );
}

/** Level page: a lock notice above the lists (they stay visible so learners see what is ahead). */
export function LevelLockNotice({ track, level, checkpointLevels }: { track: string; level: LevelId; checkpointLevels: LevelId[] }) {
  const locked = useLevelLocked(track, level, checkpointLevels);
  return locked ? <LockPanel track={track} level={level} checkpointLevels={checkpointLevels} /> : null;
}

/** "Passed, best 86%" / "Best 60%" / "Not taken" for a level's checkpoint. */
export function CheckpointStatusCell({ track, level }: { track: string; level: LevelId }) {
  const s = useLearn();
  if (!s) return <span className="learn-row-status" />;
  const c = s.checkpoints[`${track}/${level}`];
  if (!c) return <span className="learn-row-status">Not taken</span>;
  return (
    <span className={`learn-row-status ${c.passed ? "done" : "going"}`}>
      {c.passed ? `Passed, best ${c.best}%` : `Best ${c.best}%`}
    </span>
  );
}
