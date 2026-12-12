/**
 * SM-2 spaced repetition, mirrored from Srs.java (both pass shared/srs-vectors.json). Source: P. A. Wozniak,
 * https://super-memory.com/english/ol/sm2.htm. Quality is 0 to 5; below 3 the intervals restart and the
 * E-Factor stays; otherwise EF' = EF + (0.1 - (5-q)(0.08 + (5-q)0.02)), at least 1.3, kept to 2 decimals,
 * and the interval is 1, then 6, then the previous interval × EF', rounded up.
 */
export type SrsCard = { ease: number; interval: number; reps: number; dueAt: string };

export const RIGHT = 4;
export const WRONG = 1;
const DAY = 86_400_000;

export function nextCard(card: SrsCard | undefined, q: number, now: Date): SrsCard {
  let ease = card?.ease ?? 2.5;
  let reps = card?.reps ?? 0;
  let interval: number;
  if (q < 3) {
    reps = 0;
    interval = 1;
  } else {
    const d = 5 - q;
    ease = Math.max(1.3, Math.round((ease + (0.1 - d * (0.08 + d * 0.02))) * 100) / 100);
    reps++;
    interval = reps === 1 ? 1 : reps === 2 ? 6 : Math.ceil((card?.interval ?? 1) * ease);
  }
  return { ease, interval, reps, dueAt: new Date(now.getTime() + interval * DAY).toISOString() };
}

/** A flashcard grade when there is one, else right 4 or wrong 1. */
export const quality = (correct: boolean, grade?: number) => grade ?? (correct ? RIGHT : WRONG);

/** Flashcard grades on the revision page. */
export const GRADES = [
  { grade: 1, label: "Forgot", hint: "again tomorrow" },
  { grade: 3, label: "Hard", hint: "remembered with effort" },
  { grade: 4, label: "Good", hint: "remembered" },
  { grade: 5, label: "Easy", hint: "instant" },
] as const;
