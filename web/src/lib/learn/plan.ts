/**
 * The daily study plan: a pure generator (unit-tested) over the content of the chosen tracks. It walks each
 * track in order (lessons, practice sets, problems, then the checkpoint, level by level), skips what is done,
 * and fills each study day up to the minutes chosen, taking turns between tracks. Every day starts with a
 * revision slot. The learner can move or remove tasks afterwards; the plan is stored as JSON.
 */
import type { LevelId, TrackDetail } from "./types";

export type TaskKind = "lesson" | "practice" | "problem" | "checkpoint";
export type PlanTask = {
  id: string;
  kind: TaskKind;
  track: string;
  level: LevelId;
  title: string;
  href: string;
  minutes: number;
  /** For practice: the set's items; the set is done when each has an answer. */
  itemKeys?: string[];
};
export type PlanDay = { date: string; revision: number; tasks: PlanTask[] };
export type PlanSettings = {
  tracks: string[];
  minutesPerDay: number;
  /** 0 = Sunday … 6 = Saturday. */
  studyDays: number[];
  start: string;
  target: string;
};
export type StudyPlan = { version: 1; createdAt: string; settings: PlanSettings; days: PlanDay[]; leftover: PlanTask[] };

export const MINUTES_PER_ITEM = 1.5;
export const PROBLEM_MINUTES = { easy: 25, medium: 40, hard: 60 } as const;
export const MAX_DAYS = 366;

/** Local calendar date, YYYY-MM-DD. */
export function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/** Noon local time, so adding days never trips over a daylight-saving change. */
export const parseDay = (s: string) => new Date(`${s}T12:00:00`);
export function addDays(s: string, n: number): string {
  const d = parseDay(s);
  d.setDate(d.getDate() + n);
  return isoDay(d);
}

/** Every unit of a track, in study order. */
export function trackTasks(t: TrackDetail): PlanTask[] {
  const out: PlanTask[] = [];
  for (const l of t.levels) {
    const base = `/learn/${t.slug}/${l.level}`;
    const common = { track: t.slug, level: l.level };
    for (const x of l.lessons) out.push({ ...common, id: `lesson:${x.key}`, kind: "lesson", title: x.title, href: `${base}/${x.slug}`, minutes: x.minutes });
    for (const x of l.sets)
      out.push({
        ...common,
        id: `practice:${x.key}`,
        kind: "practice",
        title: x.title,
        href: `${base}/practice/${x.slug}`,
        minutes: Math.max(5, Math.ceil(x.items * MINUTES_PER_ITEM)),
        itemKeys: x.itemKeys,
      });
    for (const x of l.problems)
      out.push({ ...common, id: `problem:${x.key}`, kind: "problem", title: x.title, href: `${base}/problems/${x.slug}`, minutes: PROBLEM_MINUTES[x.difficulty] });
    if (l.checkpoint)
      out.push({ ...common, id: `checkpoint:${t.slug}/${l.level}`, kind: "checkpoint", title: l.checkpoint.title, href: `${base}/checkpoint`, minutes: l.checkpoint.minutes });
  }
  return out;
}

/** Minutes kept for revision at the start of each day. */
export const revisionMinutes = (perDay: number) => (perDay >= 60 ? 15 : 10);

export function studyDates(s: PlanSettings): string[] {
  const out: string[] = [];
  for (let d = s.start; d <= s.target && out.length < MAX_DAYS; d = addDays(d, 1)) if (s.studyDays.includes(parseDay(d).getDay())) out.push(d);
  return out;
}

export function generatePlan(s: PlanSettings, tasksByTrack: Record<string, PlanTask[]>, isDone: (t: PlanTask) => boolean, now: Date): StudyPlan {
  const queues = s.tracks.map((t) => (tasksByTrack[t] ?? []).filter((x) => !isDone(x)));
  const revision = revisionMinutes(s.minutesPerDay);
  const budget = Math.max(0, s.minutesPerDay - revision);
  const days: PlanDay[] = [];
  let turn = 0;
  for (const date of studyDates(s)) {
    const tasks: PlanTask[] = [];
    let left = budget;
    // Take turns between tracks; a track whose next task does not fit waits for tomorrow, keeping its order.
    const blocked = new Set<number>();
    while (blocked.size < queues.length) {
      const i = turn % queues.length;
      turn++;
      if (blocked.has(i)) continue;
      const next = queues[i][0];
      if (!next) {
        blocked.add(i);
        continue;
      }
      // A task longer than the whole budget gets a day of its own.
      if (next.minutes <= left || tasks.length === 0) {
        tasks.push(queues[i].shift()!);
        left -= next.minutes;
        if (left <= 0) break;
      } else blocked.add(i);
    }
    days.push({ date, revision, tasks });
  }
  return { version: 1, createdAt: now.toISOString(), settings: s, days, leftover: queues.flat() };
}

/** Moves a task to the next (+1) or previous (-1) day of the plan. Returns a new plan. */
export function moveTask(p: StudyPlan, taskId: string, by: 1 | -1): StudyPlan {
  const from = p.days.findIndex((d) => d.tasks.some((t) => t.id === taskId));
  const to = from + by;
  if (from < 0 || to < 0 || to >= p.days.length) return p;
  const task = p.days[from].tasks.find((t) => t.id === taskId)!;
  const days = p.days.map((d, i) =>
    i === from ? { ...d, tasks: d.tasks.filter((t) => t.id !== taskId) } : i === to ? { ...d, tasks: by === 1 ? [task, ...d.tasks] : [...d.tasks, task] } : d,
  );
  return { ...p, days };
}

export function removeTask(p: StudyPlan, taskId: string): StudyPlan {
  return { ...p, days: p.days.map((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== taskId) })), leftover: p.leftover.filter((t) => t.id !== taskId) };
}

/** Today's tasks, and earlier tasks that are not done yet (oldest first). */
export function today(p: StudyPlan, date: string, isDone: (t: PlanTask) => boolean) {
  const day = p.days.find((d) => d.date === date) ?? null;
  const overdue = p.days.filter((d) => d.date < date).flatMap((d) => d.tasks.filter((t) => !isDone(t)));
  const next = day ? null : (p.days.find((d) => d.date > date) ?? null);
  return { day, overdue, next };
}

/** Rough check of a stored plan before it is used. */
export function isPlan(x: unknown): x is StudyPlan {
  const p = x as StudyPlan;
  return !!p && p.version === 1 && Array.isArray(p.days) && Array.isArray(p.leftover) && !!p.settings && Array.isArray(p.settings.tracks);
}
