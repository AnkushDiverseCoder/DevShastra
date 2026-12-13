/**
 * Mock tests on the client: types (Mock.java), the timer rules, and storage.
 * The server grades every mock. Signed in, attempts are stored there; a guest's reviews stay on this device.
 */

import type { Answer, PracticeItem, Problem, RunReport } from "./types";

// ---- Types (Mock.java) ----

export type MockSectionSummary = { title: string; minutes: number | null; questions: number; problems: number; marks: number };
export type MockSummary = {
  slug: string;
  track: string;
  trackTitle: string;
  title: string;
  summary: string;
  minutes: number;
  negative: number;
  timed: boolean;
  questions: number;
  problems: number;
  maxScore: number;
  sections: MockSectionSummary[];
};
export type MockQuestion = {
  id: string;
  type: "mcq" | "multi_select" | "output_prediction" | "fill_blank";
  prompt: string;
  code?: string;
  codeLang?: string;
  options?: string[];
  blanks?: number;
  topic: string;
};
export type MockSectionView = {
  title: string;
  minutes: number | null;
  questionMarks: number;
  targetSeconds: number;
  questions: MockQuestion[];
  problems: Problem[];
  problemMarks: number;
};
export type MockView = {
  slug: string;
  track: string;
  trackTitle: string;
  title: string;
  summary: string;
  minutes: number;
  negative: number;
  timed: boolean;
  maxScore: number;
  sections: MockSectionView[];
};
export type ProblemRun = { lang: string; results: RunReport[] };
export type MockSubmission = {
  answers: Record<string, Answer>;
  timesMs: Record<string, number>;
  problems: Record<string, ProblemRun>;
  sectionMs: number[];
  totalMs: number;
  autoSubmitted: boolean;
};
export type QuestionVerdict = "right" | "wrong" | "skipped";
export type QuestionReview = {
  section: number;
  item: PracticeItem;
  answer?: Answer;
  verdict: QuestionVerdict;
  marks: number;
  maxMarks: number;
  timeMs?: number;
  targetSeconds: number;
};
export type ProblemReview = {
  section: number;
  key: string;
  title: string;
  kind: string;
  verdict: string;
  passed: number;
  total: number;
  marks: number;
  maxMarks: number;
};
export type SectionReview = {
  title: string;
  score: number;
  maxScore: number;
  correct: number;
  wrong: number;
  skipped: number;
  timeMs: number | null;
  limitMs: number | null;
};
export type TopicReview = { topic: string; questions: number; correct: number; avgSeconds: number | null; targetSeconds: number };
export type MockReview = {
  slug: string;
  title: string;
  track: string;
  negative: number;
  score: number;
  maxScore: number;
  correct: number;
  wrong: number;
  skipped: number;
  autoSubmitted: boolean;
  late: boolean;
  totalMs?: number;
  limitMs: number;
  sections: SectionReview[];
  questions: QuestionReview[];
  problems: ProblemReview[];
  topics: TopicReview[];
  attemptId?: number;
};
export type MockAttemptSummary = {
  id: number;
  slug: string;
  title: string;
  startedAt: string;
  submittedAt: string;
  autoSubmitted: boolean;
  late: boolean;
  score: number | null;
  maxScore: number | null;
};
export type SpeedTarget = { topic: string; label: string; seconds: number };
export type ComposeSection = { title?: string; track: string; level: string; questions: number; problems: number; minutes?: number };
export type ComposeSpec = { seed: number; negative: number; minutes?: number; sections: ComposeSection[] };

// ---- Timer rules (pure) ----

/** What the runner saves after every change, so a reload carries on with the same clock. */
export type RunSave = {
  v: 1;
  slug: string;
  attemptId: number | null;
  startedAt: number;
  /** Timed mocks: the open section and when it opened. Untimed mocks keep section 0. */
  section: number;
  sectionStartedAt: number;
  sectionMs: number[];
  drafts: Record<string, Draft>;
  timesMs: Record<string, number>;
  marked: string[];
  visited: string[];
  current: number;
  problems: Record<string, ProblemRun & { passed: number; total: number }>;
};
export type Draft = { choice?: number; choices?: number[]; text?: string; blanks?: string[] };

export type Clock = {
  /** Time left in the open section (timed) or in the mock (untimed). */
  leftMs: number;
  /** Time left in the whole mock. */
  totalLeftMs: number;
};

export const sectionLimitMs = (view: MockView, i: number) => (view.sections[i].minutes ?? 0) * 60_000;

/**
 * Moves a saved run forward to `now`: a timed section whose time is up closes, and the next one opens at the
 * moment the last one ended (so time spent away still counts). `finished` means the mock's time is up.
 */
export function advance(view: MockView, save: RunSave, now: number): { save: RunSave; finished: boolean } {
  if (!view.timed) {
    const finished = now - save.startedAt >= view.minutes * 60_000;
    return { save: finished ? { ...save, sectionMs: [now - save.startedAt] } : save, finished };
  }
  let s = save;
  while (now - s.sectionStartedAt >= sectionLimitMs(view, s.section)) {
    const limit = sectionLimitMs(view, s.section);
    const sectionMs = [...s.sectionMs];
    sectionMs[s.section] = limit;
    if (s.section === view.sections.length - 1) return { save: { ...s, sectionMs }, finished: true };
    s = { ...s, sectionMs, section: s.section + 1, sectionStartedAt: s.sectionStartedAt + limit, current: firstEntry(view, s.section + 1) };
  }
  return { save: s, finished: false };
}

/** Closes the open timed section early and opens the next. */
export function finishSection(view: MockView, save: RunSave, now: number): { save: RunSave; finished: boolean } {
  const sectionMs = [...save.sectionMs];
  sectionMs[save.section] = Math.min(now - save.sectionStartedAt, sectionLimitMs(view, save.section));
  if (!view.timed || save.section === view.sections.length - 1) return { save: { ...save, sectionMs }, finished: true };
  return { save: { ...save, sectionMs, section: save.section + 1, sectionStartedAt: now, current: firstEntry(view, save.section + 1) }, finished: false };
}

export function clockOf(view: MockView, save: RunSave, now: number): Clock {
  if (!view.timed) {
    const left = Math.max(0, view.minutes * 60_000 - (now - save.startedAt));
    return { leftMs: left, totalLeftMs: left };
  }
  const left = Math.max(0, sectionLimitMs(view, save.section) - (now - save.sectionStartedAt));
  let later = 0;
  for (let i = save.section + 1; i < view.sections.length; i++) later += sectionLimitMs(view, i);
  return { leftMs: left, totalLeftMs: left + later };
}

/** Every question and problem in order, as the palette shows them. */
export type Entry = { section: number; kind: "q"; q: MockQuestion; no: number } | { section: number; kind: "p"; p: Problem; no: number };

export function entries(view: MockView): Entry[] {
  const out: Entry[] = [];
  view.sections.forEach((s, section) => {
    s.questions.forEach((q) => out.push({ section, kind: "q", q, no: out.length + 1 }));
    s.problems.forEach((p) => out.push({ section, kind: "p", p, no: out.length + 1 }));
  });
  return out;
}

export function firstEntry(view: MockView, section: number): number {
  return entries(view).findIndex((e) => e.section === section);
}

export const entryId = (e: Entry) => (e.kind === "q" ? e.q.id : e.p.key);

/** A draft as an answer, or null when it is blank (blank answers lose no marks). */
export function toAnswer(q: MockQuestion, d: Draft | undefined): Answer | null {
  if (!d) return null;
  switch (q.type) {
    case "mcq":
      return d.choice === undefined ? null : { choice: d.choice };
    case "multi_select":
      return d.choices && d.choices.length > 0 ? { choices: d.choices } : null;
    case "output_prediction":
      return d.text && d.text.trim() ? { text: d.text } : null;
    case "fill_blank":
      return d.blanks && d.blanks.some((b) => b && b.trim())
        ? { blanks: Array.from({ length: q.blanks ?? 0 }, (_, i) => d.blanks?.[i] ?? "") }
        : null;
  }
}

export function buildSubmission(view: MockView, save: RunSave, now: number, autoSubmitted: boolean): MockSubmission {
  const answers: Record<string, Answer> = {};
  for (const s of view.sections) {
    for (const q of s.questions) {
      const a = toAnswer(q, save.drafts[q.id]);
      if (a) answers[q.id] = a;
    }
  }
  const problems: Record<string, ProblemRun> = {};
  for (const [k, r] of Object.entries(save.problems)) problems[k] = { lang: r.lang, results: r.results };
  // Timed sections have their own clock; with one clock, a section's time is the time on its questions.
  const list = entries(view);
  const sectionMs = view.sections.map((_, i) =>
    Math.max(0, Math.round(view.timed ? (save.sectionMs[i] ?? 0) : list.filter((e) => e.section === i).reduce((n, e) => n + (save.timesMs[entryId(e)] ?? 0), 0))),
  );
  return { answers, timesMs: save.timesMs, problems, sectionMs, totalMs: Math.max(0, now - save.startedAt), autoSubmitted };
}

export const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

export const marksText = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ""));

// ---- Storage on this device ----

const RUN_PREFIX = "devshastra:mock-run:";
const REVIEWS_KEY = "devshastra:mocks:v1";
const MAX_LOCAL_REVIEWS = 10;

export function readRun(slug: string): RunSave | null {
  try {
    const raw = window.localStorage.getItem(RUN_PREFIX + slug);
    const s = raw ? (JSON.parse(raw) as RunSave) : null;
    return s && s.v === 1 && s.slug === slug ? s : null;
  } catch {
    return null;
  }
}

export function writeRun(save: RunSave | null, slug: string) {
  try {
    if (save) window.localStorage.setItem(RUN_PREFIX + slug, JSON.stringify(save));
    else window.localStorage.removeItem(RUN_PREFIX + slug);
  } catch {
    // Storage full or blocked: the mock still runs in this tab.
  }
}

export type LocalReview = { id: string; at: string; review: MockReview };

export function readLocalReviews(): LocalReview[] {
  try {
    const raw = window.localStorage.getItem(REVIEWS_KEY);
    const list = raw ? (JSON.parse(raw) as LocalReview[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function addLocalReview(review: MockReview, at: Date): string {
  const id = `g${at.getTime().toString(36)}`;
  const list = [{ id, at: at.toISOString(), review }, ...readLocalReviews()].slice(0, MAX_LOCAL_REVIEWS);
  try {
    window.localStorage.setItem(REVIEWS_KEY, JSON.stringify(list));
  } catch {
    // Too big for storage: keep the newest only.
    try {
      window.localStorage.setItem(REVIEWS_KEY, JSON.stringify(list.slice(0, 1)));
    } catch {
      // The review still shows on screen.
    }
  }
  return id;
}
