import { describe, expect, it } from "vitest";

import { addDays, generatePlan, isoDay, moveTask, removeTask, studyDates, today, type PlanSettings, type PlanTask } from "./plan";

const task = (track: string, n: number, minutes: number): PlanTask => ({
  id: `${track}-${n}`,
  kind: "lesson",
  track,
  level: "basic",
  title: `${track} ${n}`,
  href: `/learn/${track}`,
  minutes,
});
const s = (over: Partial<PlanSettings> = {}): PlanSettings => ({
  tracks: ["a", "b"],
  minutesPerDay: 70,
  studyDays: [0, 1, 2, 3, 4, 5, 6],
  start: "2026-12-14",
  target: "2026-12-20",
  ...over,
});
const now = new Date("2026-12-12T10:00:00Z");

describe("study plan", () => {
  it("counts study days and crosses months", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(isoDay(new Date(2026, 1, 3))).toBe("2026-02-03");
    // 14 Dec 2026 is a Monday; weekdays only.
    expect(studyDates(s({ studyDays: [1, 2, 3, 4, 5] }))).toEqual(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]);
  });

  it("takes turns between tracks, keeps order and fills the budget", () => {
    const tasks = { a: [task("a", 1, 20), task("a", 2, 20), task("a", 3, 20)], b: [task("b", 1, 30), task("b", 2, 10)] };
    const p = generatePlan(s(), tasks, () => false, now);
    // 70 minutes: 15 revision, 55 for tasks.
    expect(p.days[0]).toMatchObject({ date: "2026-12-14", revision: 15 });
    expect(p.days[0].tasks.map((t) => t.id)).toEqual(["a-1", "b-1"]);
    expect(p.days[1].tasks.map((t) => t.id)).toEqual(["a-2", "b-2", "a-3"]);
    expect(p.leftover).toEqual([]);
  });

  it("skips done tasks, gives a long task its own day and reports what does not fit", () => {
    const tasks = { a: [task("a", 1, 10), task("a", 2, 90), task("a", 3, 10)], b: [] };
    const p = generatePlan(s({ target: "2026-12-15", minutesPerDay: 30 }), tasks, (t) => t.id === "a-1", now);
    expect(p.days.map((d) => d.tasks.map((t) => t.id))).toEqual([["a-2"], ["a-3"]]);
    const short = generatePlan(s({ target: "2026-12-14", minutesPerDay: 30 }), tasks, () => false, now);
    expect(short.leftover.map((t) => t.id)).toEqual(["a-2", "a-3"]);
  });

  it("moves and removes tasks without changing the input", () => {
    const p = generatePlan(s({ tracks: ["a"] }), { a: [task("a", 1, 50), task("a", 2, 50)] }, () => false, now);
    const moved = moveTask(p, "a-1", 1);
    expect(moved.days[0].tasks).toEqual([]);
    expect(moved.days[1].tasks.map((t) => t.id)).toEqual(["a-1", "a-2"]);
    expect(p.days[0].tasks.map((t) => t.id)).toEqual(["a-1"]);
    expect(moveTask(p, "a-1", -1)).toBe(p);
    expect(removeTask(p, "a-2").days[1].tasks).toEqual([]);
  });

  it("finds today, overdue work and the next study day", () => {
    const p = generatePlan(s({ tracks: ["a"], studyDays: [1, 3] }), { a: [task("a", 1, 50), task("a", 2, 50), task("a", 3, 50)] }, () => false, now);
    expect(p.days.map((d) => d.date)).toEqual(["2026-12-14", "2026-12-16"]);
    const t = today(p, "2026-12-16", (x) => x.id === "a-2");
    expect(t.day?.tasks.map((x) => x.id)).toEqual(["a-2"]);
    expect(t.overdue.map((x) => x.id)).toEqual(["a-1"]);
    expect(today(p, "2026-12-15", () => false).next?.date).toBe("2026-12-16");
  });
});
