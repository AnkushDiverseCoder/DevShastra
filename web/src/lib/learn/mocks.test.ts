import { describe, expect, it } from "vitest";

import { advance, buildSubmission, clock, clockOf, entries, finishSection, toAnswer, type MockView, type RunSave } from "./mocks";

const q = (id: string) => ({ id, type: "mcq" as const, prompt: "p", options: ["a", "b"], topic: "t" });
const view = (timed: boolean): MockView => ({
  slug: "m",
  track: "t",
  trackTitle: "T",
  title: "M",
  summary: "",
  minutes: timed ? 3 : 10,
  negative: 0.25,
  timed,
  maxScore: 3,
  sections: [
    { title: "A", minutes: timed ? 1 : null, questionMarks: 1, targetSeconds: 30, questions: [q("a1"), q("a2")], problems: [], problemMarks: 10 },
    { title: "B", minutes: timed ? 2 : null, questionMarks: 1, targetSeconds: 60, questions: [q("b1")], problems: [], problemMarks: 10 },
  ],
});
const save = (over: Partial<RunSave> = {}): RunSave => ({
  v: 1,
  slug: "m",
  attemptId: null,
  startedAt: 0,
  section: 0,
  sectionStartedAt: 0,
  sectionMs: [0, 0],
  drafts: {},
  timesMs: {},
  marked: [],
  visited: [],
  current: 0,
  problems: {},
  ...over,
});

describe("mock timer", () => {
  it("opens the next timed section when time is up, at the moment the last one ended", () => {
    const r = advance(view(true), save(), 61_000);
    expect(r.finished).toBe(false);
    expect(r.save.section).toBe(1);
    expect(r.save.sectionStartedAt).toBe(60_000);
    expect(r.save.sectionMs).toEqual([60_000, 0]);
    expect(r.save.current).toBe(2);
    expect(clockOf(view(true), r.save, 61_000)).toEqual({ leftMs: 119_000, totalLeftMs: 119_000 });
  });

  it("finishes when the last section's time is up, even after time away", () => {
    const r = advance(view(true), save(), 500_000);
    expect(r.finished).toBe(true);
    expect(r.save.sectionMs).toEqual([60_000, 120_000]);
  });

  it("closes a section early and starts the next one now", () => {
    const r = finishSection(view(true), save(), 20_000);
    expect(r.finished).toBe(false);
    expect(r.save).toMatchObject({ section: 1, sectionStartedAt: 20_000, sectionMs: [20_000, 0] });
    expect(clockOf(view(true), save(), 20_000)).toEqual({ leftMs: 40_000, totalLeftMs: 160_000 });
  });

  it("runs one clock for an untimed mock", () => {
    expect(advance(view(false), save(), 599_000).finished).toBe(false);
    expect(advance(view(false), save(), 600_000).finished).toBe(true);
    expect(clockOf(view(false), save(), 1_000).leftMs).toBe(599_000);
  });

  it("lists entries in order and formats clocks", () => {
    expect(entries(view(true)).map((e) => e.no)).toEqual([1, 2, 3]);
    expect(clock(61_000)).toBe("1:01");
    expect(clock(3_600_000)).toBe("1:00:00");
    expect(clock(500)).toBe("0:01");
  });
});

describe("mock answers", () => {
  it("leaves blanks out of the submission", () => {
    const v = view(false);
    const s = save({ drafts: { a1: { choice: 1 }, a2: {} }, timesMs: { a1: 5000 } });
    const sub = buildSubmission(v, s, 9000, true);
    expect(sub.answers).toEqual({ a1: { choice: 1 } });
    expect(sub.totalMs).toBe(9000);
    expect(sub.autoSubmitted).toBe(true);
    expect(sub.sectionMs).toEqual([5000, 0]);
  });

  it("treats empty fill-blank and output answers as blank", () => {
    expect(toAnswer({ ...q("x"), type: "fill_blank", blanks: 2 }, { blanks: [" ", ""] })).toBeNull();
    expect(toAnswer({ ...q("x"), type: "fill_blank", blanks: 2 }, { blanks: ["a"] })).toEqual({ blanks: ["a", ""] });
    expect(toAnswer({ ...q("x"), type: "output_prediction" }, { text: "  " })).toBeNull();
    expect(toAnswer({ ...q("x"), type: "multi_select" }, { choices: [] })).toBeNull();
  });
});
