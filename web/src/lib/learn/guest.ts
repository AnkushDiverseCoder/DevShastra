"use client";

import { isPlan, type StudyPlan } from "./plan";
import { nextCard, quality, type SrsCard } from "./srs";
import type { Answer, CheckpointStat, LessonStatus, ProblemStat, RunReport, Verdict } from "./types";

/**
 * Guest data, kept only in this browser until the learner signs in (then merged with POST /api/me/merge).
 * Attempts are capped so storage stays small.
 */

export const GUEST_KEY = "devshastra:learn:v1";
export const MAX_GUEST_ATTEMPTS = 1500;
export const MAX_GUEST_SUBMISSIONS = 60;

/** grade: a flashcard's SM-2 grade from the revision page (1 to 5). */
export type GuestAttempt = { itemKey: string; answer: Answer; correct: boolean; timeMs: number; at: string; topic: string; grade?: number };
export type GuestMistake = { topic: string; wrongCount: number; lastWrongAt: string; lastRightAt: string | null; note: string; resolved: boolean };
/** Outputs are kept as hashes only, so a guest submission stays small and can be graded again on merge. */
export type GuestSubmission = {
  problemKey: string;
  lang: string;
  code: string;
  results: RunReport[];
  verdict: Verdict;
  passed: number;
  total: number;
  at: string;
};
export type GuestData = {
  lessons: Record<string, LessonStatus>;
  bookmarks: string[];
  notes: Record<string, string>;
  attempts: GuestAttempt[];
  mistakes: Record<string, GuestMistake>;
  submissions: GuestSubmission[];
  /** Highest hint opened per problem (1 to 3). */
  hints: Record<string, number>;
  /** Per "track/level": the best try, kept with its answers so the API can grade it again on merge. */
  checkpoints: Record<string, GuestCheckpoint>;
  /** SM-2 revision cards by item key (see srs.ts). */
  srs: Record<string, SrsCard>;
  plan: StudyPlan | null;
};
export type GuestCheckpoint = CheckpointStat & { answers: Record<string, Answer>; timeMs: number };

export const emptyGuest = (): GuestData => ({ lessons: {}, bookmarks: [], notes: {}, attempts: [], mistakes: {}, submissions: [], hints: {}, checkpoints: {}, srs: {}, plan: null });

export function readGuest(): GuestData {
  try {
    const raw = window.localStorage.getItem(GUEST_KEY);
    if (!raw) return emptyGuest();
    const d = JSON.parse(raw) as Partial<GuestData>;
    return {
      lessons: d.lessons && typeof d.lessons === "object" ? d.lessons : {},
      bookmarks: Array.isArray(d.bookmarks) ? d.bookmarks.filter((x) => typeof x === "string") : [],
      notes: d.notes && typeof d.notes === "object" ? d.notes : {},
      attempts: Array.isArray(d.attempts) ? d.attempts : [],
      mistakes: d.mistakes && typeof d.mistakes === "object" ? d.mistakes : {},
      submissions: Array.isArray(d.submissions) ? d.submissions : [],
      hints: d.hints && typeof d.hints === "object" ? d.hints : {},
      checkpoints: d.checkpoints && typeof d.checkpoints === "object" ? d.checkpoints : {},
      srs: d.srs && typeof d.srs === "object" ? d.srs : {},
      plan: isPlan(d.plan) ? d.plan : null,
    };
  } catch {
    return emptyGuest();
  }
}

export function writeGuest(d: GuestData) {
  try {
    window.localStorage.setItem(GUEST_KEY, JSON.stringify(d));
  } catch {
    // Storage full or blocked: keep working for this tab.
  }
}

export function clearGuest() {
  try {
    window.localStorage.removeItem(GUEST_KEY);
  } catch {
    // ignore
  }
}

export function hasGuestData(d: GuestData) {
  return (
    Object.keys(d.lessons).length > 0 ||
    d.bookmarks.length > 0 ||
    Object.keys(d.notes).length > 0 ||
    d.attempts.length > 0 ||
    d.submissions.length > 0 ||
    Object.keys(d.hints).length > 0 ||
    Object.keys(d.checkpoints).length > 0 ||
    d.plan !== null
  );
}

/**
 * Pure update for a graded guest attempt (unit-tested). It also updates the item's revision card, creating one
 * for a flashcard or a wrong answer, like the API does.
 */
export function addGuestAttempt(d: GuestData, a: GuestAttempt, flashcard = false): GuestData {
  const attempts = [...d.attempts, a].slice(-MAX_GUEST_ATTEMPTS);
  const mistakes = { ...d.mistakes };
  const m = mistakes[a.itemKey];
  if (!a.correct) {
    mistakes[a.itemKey] = {
      topic: a.topic,
      wrongCount: (m?.wrongCount ?? 0) + 1,
      lastWrongAt: a.at,
      lastRightAt: m?.lastRightAt ?? null,
      note: m?.note ?? "",
      resolved: false,
    };
  } else if (m) {
    mistakes[a.itemKey] = { ...m, lastRightAt: a.at };
  }
  const card = d.srs[a.itemKey];
  const srs = card || flashcard || !a.correct ? { ...d.srs, [a.itemKey]: nextCard(card, quality(a.correct, a.grade), new Date(a.at)) } : d.srs;
  return { ...d, attempts, mistakes, srs };
}

export function addGuestSubmission(d: GuestData, s: GuestSubmission): GuestData {
  return { ...d, submissions: [...d.submissions, s].slice(-MAX_GUEST_SUBMISSIONS) };
}

export function addGuestHint(d: GuestData, problemKey: string, hint: number): GuestData {
  return { ...d, hints: { ...d.hints, [problemKey]: Math.max(d.hints[problemKey] ?? 0, hint) } };
}

/** Keeps the best try per checkpoint (a pass beats a higher-scoring fail cannot happen: pass = score ≥ mark). */
export function addGuestCheckpoint(
  d: GuestData,
  key: string,
  t: { score: number; passed: boolean; answers: Record<string, Answer>; timeMs: number; at: string },
): GuestData {
  const old = d.checkpoints[key];
  const tries = (old?.tries ?? 0) + 1;
  const better = !old || t.score > old.best;
  const next: GuestCheckpoint = better
    ? { best: t.score, passed: t.passed || (old?.passed ?? false), tries, lastAt: t.at, answers: t.answers, timeMs: t.timeMs }
    : { ...old, tries, lastAt: t.at };
  return { ...d, checkpoints: { ...d.checkpoints, [key]: next } };
}

/** Same shape as the API's per-problem stats. */
export function guestProblemStats(d: GuestData): Record<string, ProblemStat> {
  const out: Record<string, ProblemStat> = {};
  const stat = (k: string) => (out[k] ??= { submissions: 0, solved: false, lastVerdict: null, hints: 0 });
  for (const s of d.submissions) {
    const p = stat(s.problemKey);
    p.submissions++;
    p.solved ||= s.verdict === "accepted";
    p.lastVerdict = s.verdict;
  }
  for (const [k, n] of Object.entries(d.hints)) stat(k).hints = n;
  return out;
}

/** Body for POST /api/me/merge. Submissions are graded again there; the stored verdict is not trusted. */
export function mergeBody(d: GuestData) {
  return {
    lessons: d.lessons,
    bookmarks: d.bookmarks,
    notes: d.notes,
    attempts: d.attempts.map(({ itemKey, answer, timeMs, at, grade }) => ({ itemKey, answer, timeMs, at, ...(grade ? { grade } : {}) })),
    submissions: d.submissions.map(({ problemKey, lang, code, results, at }) => ({ problemKey, lang, code, results, at })),
    hints: d.hints,
    checkpoints: Object.entries(d.checkpoints).map(([key, c]) => {
      const [track, level] = key.split("/");
      return { track, level, answers: c.answers, timeMs: c.timeMs, at: c.lastAt };
    }),
    ...(d.plan ? { plan: d.plan } : {}),
  };
}
