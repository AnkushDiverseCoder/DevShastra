/**
 * Dashboard numbers (pure, unit-tested). Activity per day comes from GET /api/me/stats for signed-in
 * learners and from localStorage for guests; streaks, the heat-map, mastery and readiness are worked out
 * here the same way for both.
 */
import type { GuestData } from "./guest";
import { addDays, isoDay, parseDay } from "./plan";
import type { CheckpointStat, ItemStat, LessonStatus, LevelId, ProblemStat } from "./types";

export type Day = { date: string; attempts: number; correct: number; submissions: number; lessons: number; checkpoints: number; seconds: number };
export type TopicStat = { topic: string; tries: number; right: number };
/** Seconds per answered question, by topic (practice and mocks; flashcards and answers over 10 minutes left out). */
export type SpeedStat = { topic: string; answered: number; avgSeconds: number };
export type Stats = { timeZone: string; days: Day[]; topics: TopicStat[]; speed?: SpeedStat[] };

export const activity = (d: Day) => d.attempts + d.submissions + d.lessons + d.checkpoints;

/** Guests: the same numbers from this device. Lessons carry no date here, so they do not count as activity. */
export function guestStats(g: GuestData): Stats {
  const days = new Map<string, Day>();
  const day = (at: string) => {
    const date = isoDay(new Date(at));
    let d = days.get(date);
    if (!d) days.set(date, (d = { date, attempts: 0, correct: 0, submissions: 0, lessons: 0, checkpoints: 0, seconds: 0 }));
    return d;
  };
  const topics = new Map<string, TopicStat>();
  const speed = new Map<string, { n: number; ms: number }>();
  for (const a of g.attempts) {
    if (!("knew" in a.answer) && a.timeMs > 0 && a.timeMs <= 600_000) {
      const sp = speed.get(a.topic) ?? { n: 0, ms: 0 };
      sp.n++;
      sp.ms += a.timeMs;
      speed.set(a.topic, sp);
    }
    const d = day(a.at);
    d.attempts++;
    if (a.correct) d.correct++;
    d.seconds += Math.round(a.timeMs / 1000);
    const t = topics.get(a.topic) ?? { topic: a.topic, tries: 0, right: 0 };
    t.tries++;
    if (a.correct) t.right++;
    topics.set(a.topic, t);
  }
  for (const s of g.submissions) day(s.at).submissions++;
  for (const c of Object.values(g.checkpoints)) {
    const d = day(c.lastAt);
    d.checkpoints++;
    d.seconds += Math.round(c.timeMs / 1000);
  }
  return {
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
    topics: [...topics.values()].sort((a, b) => a.topic.localeCompare(b.topic)),
    speed: [...speed.entries()]
      .map(([topic, v]) => ({ topic, answered: v.n, avgSeconds: Math.round(v.ms / 1000 / v.n) }))
      .sort((a, b) => a.topic.localeCompare(b.topic)),
  };
}

export type SpeedRow = SpeedStat & { label: string; target: number | null; slow: boolean };

/**
 * Speed against the targets: topics with a target first, slowest against their target first, then the rest
 * by number of answers. A topic is slow when its average is over the target.
 */
export function speedRows(speed: SpeedStat[], targets: { topic: string; label: string; seconds: number }[]): SpeedRow[] {
  const byTopic = new Map(targets.map((t) => [t.topic, t]));
  const rows = speed.map((s) => {
    const t = byTopic.get(s.topic);
    return { ...s, label: t?.label ?? s.topic, target: t?.seconds ?? null, slow: t !== undefined && s.avgSeconds > t.seconds };
  });
  const ratio = (r: SpeedRow) => (r.target ? r.avgSeconds / r.target : 0);
  return rows.sort((a, b) => Number(b.target !== null) - Number(a.target !== null) || ratio(b) - ratio(a) || b.answered - a.answered);
}

/** Current streak counts back from today, or from yesterday when today has nothing yet. */
export function streaks(days: Day[], today: string): { current: number; longest: number } {
  const active = new Set(days.filter((d) => activity(d) > 0).map((d) => d.date));
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of [...active].sort()) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  let current = 0;
  let at = active.has(today) ? today : addDays(today, -1);
  while (active.has(at)) {
    current++;
    at = addDays(at, -1);
  }
  return { current, longest };
}

export const heatLevel = (n: number) => (n === 0 ? 0 : n < 5 ? 1 : n < 15 ? 2 : n < 30 ? 3 : 4);

/** 53 weeks of cells, Monday first, ending with the week of today. Days after today are null. */
export function heatGrid(days: Day[], today: string): ({ date: string; count: number; level: number } | null)[][] {
  const byDate = new Map(days.map((d) => [d.date, activity(d)]));
  const weekday = (parseDay(today).getDay() + 6) % 7; // Monday 0
  const start = addDays(today, -weekday - 52 * 7);
  const weeks: ({ date: string; count: number; level: number } | null)[][] = [];
  for (let w = 0; w < 53; w++) {
    const week: ({ date: string; count: number; level: number } | null)[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(start, w * 7 + i);
      const count = byDate.get(date) ?? 0;
      week.push(date > today ? null : { date, count, level: heatLevel(count) });
    }
    weeks.push(week);
  }
  return weeks;
}

export function secondsBetween(days: Day[], from: string, to: string) {
  return days.filter((d) => d.date >= from && d.date <= to).reduce((n, d) => n + d.seconds, 0);
}

/** Topics answered at least 3 times with under 60% right, weakest first. */
export function weakTopics(topics: TopicStat[], limit = 5): TopicStat[] {
  return topics
    .filter((t) => t.tries >= 3 && t.right / t.tries < 0.6)
    .sort((a, b) => a.right / a.tries - b.right / b.tries || b.tries - a.tries)
    .slice(0, limit);
}

// ---- Mastery and readiness ----

export type MasteryLevel = { level: LevelId; label: string; lessons: string[]; items: string[]; problems: string[]; checkpoint: string | null };
export type MasteryTrack = { slug: string; title: string; levels: MasteryLevel[] };
export type Learner = {
  progress: Record<string, LessonStatus>;
  items: Record<string, ItemStat>;
  problems: Record<string, ProblemStat>;
  checkpoints: Record<string, CheckpointStat>;
};
export type Target = { slug: string; title: string; summary: string; tracks: { track: string; upTo: LevelId; weight: number }[] };

const LEVEL_ORDER: LevelId[] = ["basic", "intermediate", "advanced", "interview"];

/**
 * Share (0 to 1) of a level mastered: the mean of lessons completed, questions whose latest answer is right,
 * problems solved and the checkpoint (passed = 1, else the best score). Null when the level has no content.
 */
export function levelMastery(l: MasteryLevel, s: Learner): number | null {
  const parts: number[] = [];
  const share = (keys: string[], ok: (k: string) => boolean) => keys.filter(ok).length / keys.length;
  if (l.lessons.length) parts.push(share(l.lessons, (k) => s.progress[k] === "completed"));
  if (l.items.length) parts.push(share(l.items, (k) => s.items[k]?.lastCorrect === true));
  if (l.problems.length) parts.push(share(l.problems, (k) => s.problems[k]?.solved === true));
  if (l.checkpoint) {
    const c = s.checkpoints[l.checkpoint];
    parts.push(c?.passed ? 1 : (c?.best ?? 0) / 100);
  }
  return parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null;
}

/**
 * Readiness: the weighted mean of each track's mastery over its levels up to "upTo". A level with no content
 * yet counts as 0, so readiness never runs ahead of what is written; `coverage` says how much is written.
 */
export function readiness(t: Target, tracks: MasteryTrack[], s: Learner): { score: number; coverage: number } {
  let total = 0;
  let score = 0;
  let coverage = 0;
  for (const w of t.tracks) {
    const track = tracks.find((x) => x.slug === w.track);
    const levels = LEVEL_ORDER.slice(0, LEVEL_ORDER.indexOf(w.upTo) + 1);
    const ms = levels.map((id) => {
      const l = track?.levels.find((x) => x.level === id);
      return l ? levelMastery(l, s) : null;
    });
    total += w.weight;
    score += (w.weight * ms.reduce<number>((n, m) => n + (m ?? 0), 0)) / levels.length;
    coverage += (w.weight * ms.filter((m) => m !== null).length) / levels.length;
  }
  return total ? { score: score / total, coverage: coverage / total } : { score: 0, coverage: 0 };
}
