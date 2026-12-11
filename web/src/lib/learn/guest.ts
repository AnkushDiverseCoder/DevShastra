"use client";

import type { Answer, LessonStatus } from "./types";

/**
 * Guest data, kept only in this browser until the learner signs in (then merged with POST /api/me/merge).
 * Attempts are capped so storage stays small.
 */

export const GUEST_KEY = "devshastra:learn:v1";
export const MAX_GUEST_ATTEMPTS = 1500;

export type GuestAttempt = { itemKey: string; answer: Answer; correct: boolean; timeMs: number; at: string; topic: string };
export type GuestMistake = { topic: string; wrongCount: number; lastWrongAt: string; lastRightAt: string | null; note: string; resolved: boolean };
export type GuestData = {
  lessons: Record<string, LessonStatus>;
  bookmarks: string[];
  notes: Record<string, string>;
  attempts: GuestAttempt[];
  mistakes: Record<string, GuestMistake>;
};

export const emptyGuest = (): GuestData => ({ lessons: {}, bookmarks: [], notes: {}, attempts: [], mistakes: {} });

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
    Object.keys(d.lessons).length > 0 || d.bookmarks.length > 0 || Object.keys(d.notes).length > 0 || d.attempts.length > 0
  );
}

/** Pure update for a graded guest attempt (unit-tested). */
export function addGuestAttempt(d: GuestData, a: GuestAttempt): GuestData {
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
  return { ...d, attempts, mistakes };
}

/** Body for POST /api/me/merge. */
export function mergeBody(d: GuestData) {
  return {
    lessons: d.lessons,
    bookmarks: d.bookmarks,
    notes: d.notes,
    attempts: d.attempts.map(({ itemKey, answer, timeMs, at }) => ({ itemKey, answer, timeMs, at })),
  };
}
