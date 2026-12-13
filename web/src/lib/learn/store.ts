"use client";

import { useSyncExternalStore } from "react";

import { learnApi, LearnApiError } from "./client";
import { isCorrect, mistakeTopic } from "./grading";
import { readLocalReviews } from "./mocks";
import { isPlan, type PlanTask, type StudyPlan } from "./plan";
import { guestStats, type Stats } from "./stats";
import {
  addGuestAttempt,
  addGuestCheckpoint,
  addGuestHint,
  addGuestSubmission,
  clearGuest,
  guestProblemStats,
  hasGuestData,
  mergeBody,
  readGuest,
  writeGuest,
  type GuestData,
} from "./guest";
import type {
  Answer,
  CheckpointResult,
  CheckpointStat,
  CheckpointView,
  ItemStat,
  Revision,
  ItemWithLocation,
  LessonStatus,
  Mistake,
  Note,
  PracticeItem,
  Problem,
  ProblemResult,
  ProblemStat,
  Profile,
  RunReport,
  ServerState,
  TestInput,
} from "./types";

/**
 * One store for learner state, whether signed in (server) or a guest (this browser).
 * Pages are static; this store fills in progress, bookmarks and stats on the client.
 * On sign-in, guest data is merged into the account and then cleared from the browser.
 */

export type Mode = "loading" | "guest" | "signed-in";
export type LearnSnapshot = {
  mode: Mode;
  profile: Profile | null;
  progress: Record<string, LessonStatus>;
  bookmarks: string[];
  noteKeys: string[];
  items: Record<string, ItemStat>;
  openMistakes: number;
  problems: Record<string, ProblemStat>;
  /** Keyed "track/level". */
  checkpoints: Record<string, CheckpointStat>;
  /** Revision cards due now. */
  revisionDue: number;
  notice: string | null;
};

const LOADING: LearnSnapshot = {
  mode: "loading",
  profile: null,
  progress: {},
  bookmarks: [],
  noteKeys: [],
  items: {},
  openMistakes: 0,
  problems: {},
  checkpoints: {},
  revisionDue: 0,
  notice: null,
};

let snapshot: LearnSnapshot = LOADING;
let started = false;
const listeners = new Set<() => void>();

function emit(next: LearnSnapshot) {
  snapshot = next;
  listeners.forEach((l) => l());
}

function fromGuest(d: GuestData, notice: string | null = null): LearnSnapshot {
  const items: Record<string, ItemStat> = {};
  for (const a of d.attempts) {
    const s = items[a.itemKey] ?? { tries: 0, lastCorrect: false };
    items[a.itemKey] = { tries: s.tries + 1, lastCorrect: a.correct };
  }
  return {
    mode: "guest",
    profile: null,
    progress: d.lessons,
    bookmarks: d.bookmarks,
    noteKeys: Object.keys(d.notes),
    items,
    openMistakes: Object.values(d.mistakes).filter((m) => !m.resolved).length,
    problems: guestProblemStats(d),
    checkpoints: Object.fromEntries(Object.entries(d.checkpoints).map(([k, { best, passed, tries, lastAt }]) => [k, { best, passed, tries, lastAt }])),
    revisionDue: guestDue(d, new Date()).length,
    notice,
  };
}

function fromServer(s: ServerState, notice: string | null = null): LearnSnapshot {
  return {
    mode: "signed-in",
    profile: s.profile,
    progress: s.progress,
    bookmarks: s.bookmarks,
    noteKeys: s.noteKeys,
    items: s.items,
    openMistakes: s.openMistakes,
    problems: s.problems ?? {},
    checkpoints: s.checkpoints ?? {},
    revisionDue: s.revisionDue ?? 0,
    notice,
  };
}

/** Loads the session; merges guest data into the account when there is any. */
export async function refresh(): Promise<void> {
  let state: ServerState | undefined;
  try {
    state = await learnApi<ServerState | undefined>("/me"); // 204 (undefined) means a guest
  } catch (e) {
    emit(fromGuest(readGuest(), e instanceof LearnApiError && e.status === 0 ? "Offline: showing progress saved on this device." : null));
    return;
  }
  if (!state) {
    emit(fromGuest(readGuest(), null));
    return;
  }
  const guest = readGuest();
  if (hasGuestData(guest)) {
    try {
      const r = await learnApi<{ lessons: number; attempts: number; submissions: number }>("/me/merge", { json: mergeBody(guest) });
      clearGuest();
      state = await learnApi<ServerState>("/me");
      const subs = r.submissions ? `, ${r.submissions} code submissions` : "";
      emit(fromServer(state, `Added ${r.lessons} lessons, ${r.attempts} answers${subs} from this device to your account.`));
      return;
    } catch {
      emit(fromServer(state, "Progress saved on this device could not be added yet. It will be tried again."));
      return;
    }
  }
  emit(fromServer(state));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    void refresh();
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith("devshastra:learn") && snapshot.mode === "guest") emit(fromGuest(readGuest()));
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Null on the server and during hydration, so static HTML never depends on the learner. */
export function useLearn(): LearnSnapshot | null {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => null,
  );
}

export function dismissNotice() {
  emit({ ...snapshot, notice: null });
}

// ---- Lessons ----

export async function setLessonStatus(key: string, status: LessonStatus | null) {
  if (snapshot.mode === "signed-in") {
    const progress = await learnApi<Record<string, LessonStatus>>("/me/progress", {
      method: "PUT",
      json: { lessonKey: key, status },
    });
    emit({ ...snapshot, progress });
    return;
  }
  const d = readGuest();
  if (status) d.lessons[key] = status;
  else delete d.lessons[key];
  writeGuest(d);
  emit(fromGuest(d));
}

export async function setBookmark(key: string, on: boolean) {
  if (snapshot.mode === "signed-in") {
    const bookmarks = await learnApi<string[]>("/me/bookmarks", { method: "PUT", json: { lessonKey: key, on } });
    emit({ ...snapshot, bookmarks });
    return;
  }
  const d = readGuest();
  d.bookmarks = on ? [key, ...d.bookmarks.filter((k) => k !== key)] : d.bookmarks.filter((k) => k !== key);
  writeGuest(d);
  emit(fromGuest(d));
}

export async function loadNote(key: string): Promise<string> {
  if (snapshot.mode === "signed-in") {
    const notes = await learnApi<Note[]>(`/me/notes?lesson=${encodeURIComponent(key)}`);
    return notes[0]?.body ?? "";
  }
  return readGuest().notes[key] ?? "";
}

export async function saveNote(key: string, body: string) {
  const text = body.trim();
  if (snapshot.mode === "signed-in") {
    await learnApi<void>("/me/notes", { method: "PUT", json: { lessonKey: key, body: text } });
    const noteKeys = text ? [...new Set([key, ...snapshot.noteKeys])] : snapshot.noteKeys.filter((k) => k !== key);
    emit({ ...snapshot, noteKeys });
    return;
  }
  const d = readGuest();
  if (text) d.notes[key] = text;
  else delete d.notes[key];
  writeGuest(d);
  emit(fromGuest(d));
}

export async function listNotes(): Promise<Note[]> {
  if (snapshot.mode === "signed-in") return learnApi<Note[]>("/me/notes");
  return Object.entries(readGuest().notes).map(([lessonKey, body]) => ({ lessonKey, body, updatedAt: "" }));
}

// ---- Practice ----

/**
 * Grades in the browser for instant feedback. Signed in: the server grades again and its verdict wins.
 * If the server cannot be reached, the attempt is kept on this device and merged on the next visit.
 */
export async function recordAttempt(item: PracticeItem, answer: Answer, timeMs: number, grade?: number): Promise<boolean> {
  const local = isCorrect(item, answer);
  const at = new Date().toISOString();
  if (snapshot.mode === "signed-in") {
    try {
      const r = await learnApi<{ correct: boolean }>("/me/attempts", { json: { itemKey: item.id, answer, timeMs, ...(grade ? { grade } : {}) } });
      const prev = snapshot.items[item.id];
      const wasOpen = prev !== undefined && !prev.lastCorrect;
      emit({
        ...snapshot,
        items: { ...snapshot.items, [item.id]: { tries: (prev?.tries ?? 0) + 1, lastCorrect: r.correct } },
        openMistakes: snapshot.openMistakes + (!r.correct && !wasOpen ? 1 : 0),
      });
      return r.correct;
    } catch (e) {
      if (!(e instanceof LearnApiError) || e.status !== 0) throw e;
      // Offline: fall through and keep it on this device.
    }
  }
  const d = addGuestAttempt(
    readGuest(),
    { itemKey: item.id, answer, correct: local, timeMs, at, topic: mistakeTopic(item), ...(grade ? { grade } : {}) },
    item.type === "flashcard",
  );
  writeGuest(d);
  if (snapshot.mode !== "signed-in") emit(fromGuest(d));
  return local;
}

// ---- Dashboard ----

export async function loadStats(): Promise<Stats> {
  if (snapshot.mode === "signed-in") {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    return learnApi<Stats>(`/me/stats?tz=${encodeURIComponent(tz)}`);
  }
  return guestStats(readGuest());
}

// ---- Study plan ----

/** Done means: lesson completed, every question of the set answered, problem solved, checkpoint passed. */
export function taskDone(t: PlanTask, s: LearnSnapshot): boolean {
  const key = t.id.slice(t.id.indexOf(":") + 1);
  switch (t.kind) {
    case "lesson":
      return s.progress[key] === "completed";
    case "practice":
      return (t.itemKeys ?? []).every((k) => s.items[k]);
    case "problem":
      return s.problems[key]?.solved === true;
    case "checkpoint":
      return s.checkpoints[key]?.passed === true;
  }
}

export async function loadPlan(): Promise<StudyPlan | null> {
  if (snapshot.mode === "signed-in") {
    const p = await learnApi<unknown>("/me/plan");
    return isPlan(p) ? p : null;
  }
  return readGuest().plan;
}

export async function savePlan(plan: StudyPlan | null): Promise<void> {
  if (snapshot.mode === "signed-in") {
    await (plan ? learnApi<void>("/me/plan", { method: "PUT", json: plan }) : learnApi<void>("/me/plan", { method: "DELETE" }));
    return;
  }
  writeGuest({ ...readGuest(), plan });
}

// ---- Revision (SM-2) ----

function guestDue(d: GuestData, now: Date): string[] {
  return Object.entries(d.srs)
    .filter(([, c]) => new Date(c.dueAt) <= now)
    .sort(([ka, a], [kb, b]) => a.dueAt.localeCompare(b.dueAt) || ka.localeCompare(kb))
    .map(([k]) => k);
}

/** Cards due now, oldest first (at most 50), with their items. */
export async function loadRevision(): Promise<Revision> {
  if (snapshot.mode === "signed-in") {
    const r = await learnApi<Revision>("/me/revision");
    if (r.due !== snapshot.revisionDue) emit({ ...snapshot, revisionDue: r.due });
    return r;
  }
  const d = readGuest();
  const now = new Date();
  const due = guestDue(d, now);
  const later = Object.values(d.srs).map((c) => c.dueAt).filter((t) => new Date(t) > now).sort();
  const keys = due.slice(0, 50);
  const items = keys.length ? await learnApi<ItemWithLocation[]>(`/practice/items?keys=${keys.map(encodeURIComponent).join(",")}`) : [];
  const byKey = new Map(items.map((i) => [i.item.id, i]));
  return {
    due: due.length,
    total: Object.keys(d.srs).length,
    nextDueAt: later[0] ?? null,
    cards: keys.flatMap((k) => {
      const c = d.srs[k];
      const item = byKey.get(k);
      return item ? [{ itemKey: k, intervalDays: c.interval, reps: c.reps, dueAt: c.dueAt, lastQuality: 0, item }] : [];
    }),
  };
}

export async function listMistakes(includeResolved = false): Promise<Mistake[]> {
  if (snapshot.mode === "signed-in") return learnApi<Mistake[]>(`/me/mistakes?open=${!includeResolved}`);
  const d = readGuest();
  const keys = Object.keys(d.mistakes).filter((k) => includeResolved || !d.mistakes[k].resolved);
  if (keys.length === 0) return [];
  const items = await learnApi<ItemWithLocation[]>(`/practice/items?keys=${keys.slice(0, 200).map(encodeURIComponent).join(",")}`);
  const byKey = new Map(items.map((i) => [i.item.id, i]));
  return keys
    .map((k) => {
      const m = d.mistakes[k];
      return {
        itemKey: k,
        topic: m.topic,
        wrongCount: m.wrongCount,
        firstWrongAt: m.lastWrongAt,
        lastWrongAt: m.lastWrongAt,
        lastRightAt: m.lastRightAt,
        note: m.note,
        resolvedAt: m.resolved ? m.lastWrongAt : null,
        item: byKey.get(k) ?? null,
      };
    })
    .sort((a, b) => b.lastWrongAt.localeCompare(a.lastWrongAt));
}

export async function updateMistake(itemKey: string, change: { note?: string; resolved?: boolean }) {
  if (snapshot.mode === "signed-in") {
    await learnApi<void>("/me/mistakes", { method: "PATCH", json: { itemKey, ...change } });
    if (change.resolved !== undefined) {
      emit({ ...snapshot, openMistakes: Math.max(0, snapshot.openMistakes + (change.resolved ? -1 : 1)) });
    }
    return;
  }
  const d = readGuest();
  const m = d.mistakes[itemKey];
  if (!m) return;
  d.mistakes[itemKey] = { ...m, note: change.note ?? m.note, resolved: change.resolved ?? m.resolved };
  writeGuest(d);
  emit(fromGuest(d));
}

// ---- Coding problems ----

// ---- Checkpoints ----

/**
 * The server grades every checkpoint. Signed in, it is stored there (and opens the next level when passed);
 * as a guest, the best try is kept on this device with its answers, and graded again on sign-in.
 */
export async function submitCheckpoint(
  cp: CheckpointView,
  answers: Record<string, Answer>,
  timeMs: number,
): Promise<{ result: CheckpointResult; skipped: boolean }> {
  const key = `${cp.track}/${cp.level}`;
  if (snapshot.mode === "signed-in") {
    const r = await learnApi<{ result: CheckpointResult; skipped: boolean }>("/me/checkpoints", {
      json: { track: cp.track, level: cp.level, answers, timeMs },
    });
    const prev = snapshot.checkpoints[key];
    emit({
      ...snapshot,
      checkpoints: {
        ...snapshot.checkpoints,
        [key]: {
          best: Math.max(prev?.best ?? 0, r.result.score),
          passed: (prev?.passed ?? false) || r.result.passed,
          tries: (prev?.tries ?? 0) + 1,
          lastAt: new Date().toISOString(),
        },
      },
    });
    return r;
  }
  const result = await learnApi<CheckpointResult>(`/tracks/${encodeURIComponent(cp.track)}/${cp.level}/checkpoint/grade`, { json: { answers } });
  const d = addGuestCheckpoint(readGuest(), key, { score: result.score, passed: result.passed, answers, timeMs, at: new Date().toISOString() });
  writeGuest(d);
  emit(fromGuest(d));
  return { result, skipped: false };
}

const problemPath = (p: Problem) => `/tracks/${encodeURIComponent(p.track)}/${p.level}/problems/${encodeURIComponent(p.slug)}`;

/** Every test input. Fetched at submit time; expected outputs stay on the server. */
export function loadTests(p: Problem): Promise<TestInput[]> {
  return learnApi<TestInput[]>(`${problemPath(p)}/tests`);
}

export function loadSolutions(p: Problem): Promise<Record<string, string>> {
  return learnApi<Record<string, string>>(`${problemPath(p)}/solutions`);
}

/** The server grades every submission. Signed in, it is stored there; as a guest, on this device. */
export async function submitSolution(p: Problem, lang: string, code: string, results: RunReport[]): Promise<ProblemResult> {
  if (snapshot.mode === "signed-in") {
    const r = await learnApi<ProblemResult>("/me/submissions", { json: { problemKey: p.key, lang, code, results } });
    const prev = snapshot.problems[p.key] ?? { submissions: 0, solved: false, lastVerdict: null, hints: 0 };
    emit({
      ...snapshot,
      problems: {
        ...snapshot.problems,
        [p.key]: { ...prev, submissions: prev.submissions + 1, solved: prev.solved || r.verdict === "accepted", lastVerdict: r.verdict },
      },
    });
    return r;
  }
  const r = await learnApi<ProblemResult>(`${problemPath(p)}/check`, { json: { results } });
  const d = addGuestSubmission(readGuest(), {
    problemKey: p.key,
    lang,
    code: code.slice(0, 64 * 1024),
    results,
    verdict: r.verdict,
    passed: r.passed,
    total: r.total,
    at: new Date().toISOString(),
  });
  writeGuest(d);
  emit(fromGuest(d));
  return r;
}

export async function recordHint(problemKey: string, hint: number) {
  const prev = snapshot.problems[problemKey] ?? { submissions: 0, solved: false, lastVerdict: null, hints: 0 };
  if (hint <= prev.hints) return;
  if (snapshot.mode === "signed-in") {
    emit({ ...snapshot, problems: { ...snapshot.problems, [problemKey]: { ...prev, hints: hint } } });
    await learnApi<void>("/me/hints", { json: { problemKey, hint } });
    return;
  }
  const d = addGuestHint(readGuest(), problemKey, hint);
  writeGuest(d);
  emit(fromGuest(d));
}

// ---- Account ----

export async function signOut() {
  await learnApi<void>("/auth/signout", { method: "POST" });
  emit(fromGuest(readGuest()));
}

export async function renameAccount(displayName: string) {
  const profile = await learnApi<Profile>("/me", { method: "PATCH", json: { displayName } });
  emit({ ...snapshot, profile });
}

export async function deleteAccount() {
  await learnApi<void>("/me", { method: "DELETE" });
  emit(fromGuest(readGuest(), "Your account and all its data were deleted."));
}

/** Guest export: everything kept on this device, as JSON. */
export function exportGuest(): string {
  return JSON.stringify(
    { app: "devshastra", version: 1, guest: true, ...readGuest(), mockReviews: readLocalReviews() },
    null,
    2,
  );
}
