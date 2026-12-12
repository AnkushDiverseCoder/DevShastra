import type { LevelId } from "./types";
import { LEVELS } from "./types";

/**
 * The hard gate, mirrored from Checkpoints.java (both pass shared/gate-vectors.json).
 * A level is open when no earlier level has a checkpoint. Otherwise the nearest earlier level with one is the
 * gate, and passing that checkpoint, or any later one, opens the level. The API enforces it; this copy only
 * decides what the page shows. Guests are never gated.
 */
export function gateFor(withCheckpoint: LevelId[], level: LevelId): LevelId | null {
  const at = LEVELS.indexOf(level);
  let gate: LevelId | null = null;
  for (const c of withCheckpoint) if (LEVELS.indexOf(c) < at && (gate === null || LEVELS.indexOf(c) > LEVELS.indexOf(gate))) gate = c;
  return gate;
}

export function isUnlocked(withCheckpoint: LevelId[], passed: LevelId[], level: LevelId): boolean {
  const gate = gateFor(withCheckpoint, level);
  return gate === null || passed.some((p) => LEVELS.indexOf(p) >= LEVELS.indexOf(gate));
}

/** Levels of a track whose checkpoint is passed, from the learner's "track/level" checkpoint stats. */
export function passedLevels(checkpoints: Record<string, { passed: boolean }>, track: string): LevelId[] {
  return LEVELS.filter((l) => checkpoints[`${track}/${l}`]?.passed);
}
