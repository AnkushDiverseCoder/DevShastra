import { describe, expect, it } from "vitest";

import { emptyGuest } from "./guest";
import { guestStats, heatGrid, levelMastery, readiness, speedRows, streaks, weakTopics, type Day, type Learner, type MasteryTrack } from "./stats";

const day = (date: string, attempts = 1): Day => ({ date, attempts, correct: 0, submissions: 0, lessons: 0, checkpoints: 0, seconds: 0 });
const empty: Learner = { progress: {}, items: {}, problems: {}, checkpoints: {} };

describe("dashboard stats", () => {
  it("counts streaks across months and keeps yesterday's streak alive today", () => {
    const days = [day("2026-11-28"), day("2026-11-30"), day("2026-12-01"), day("2026-12-02"), day("2026-12-05", 0)];
    expect(streaks(days, "2026-12-02")).toEqual({ current: 3, longest: 3 });
    expect(streaks(days, "2026-12-03")).toEqual({ current: 3, longest: 3 });
    expect(streaks(days, "2026-12-04")).toEqual({ current: 0, longest: 3 });
  });

  it("lays out 53 Monday-first weeks ending with today", () => {
    const g = heatGrid([day("2026-12-12", 20), day("2026-12-07", 3)], "2026-12-12"); // a Saturday
    expect(g).toHaveLength(53);
    const last = g[52];
    expect(last[0]).toEqual({ date: "2026-12-07", count: 3, level: 1 });
    expect(last[5]).toEqual({ date: "2026-12-12", count: 20, level: 3 });
    expect(last[6]).toBeNull();
    expect(g[0][0]?.date).toBe("2025-12-08");
  });

  it("finds weak topics", () => {
    const t = weakTopics([
      { topic: "joins", tries: 5, right: 1 },
      { topic: "nulls", tries: 2, right: 0 },
      { topic: "sorting", tries: 10, right: 5 },
      { topic: "grouping", tries: 4, right: 3 },
    ]);
    expect(t.map((x) => x.topic)).toEqual(["joins", "sorting"]);
  });

  it("works out mastery and readiness that never runs ahead of the content", () => {
    const tracks: MasteryTrack[] = [
      {
        slug: "db",
        title: "DB",
        levels: [
          { level: "basic", label: "Basic", lessons: ["l1", "l2"], items: ["i1", "i2"], problems: [], checkpoint: "db/basic" },
          { level: "intermediate", label: "Intermediate", lessons: [], items: [], problems: [], checkpoint: null },
        ],
      },
    ];
    const s: Learner = { ...empty, progress: { l1: "completed" }, items: { i1: { tries: 1, lastCorrect: true }, i2: { tries: 2, lastCorrect: false } }, checkpoints: { "db/basic": { best: 60, passed: false, tries: 1, lastAt: "" } } };
    expect(levelMastery(tracks[0].levels[0], s)).toBeCloseTo((0.5 + 0.5 + 0.6) / 3);
    expect(levelMastery(tracks[0].levels[1], s)).toBeNull();
    const r = readiness({ slug: "x", title: "X", summary: "", tracks: [{ track: "db", upTo: "intermediate", weight: 2 }] }, tracks, s);
    expect(r.score).toBeCloseTo((0.5 + 0.5 + 0.6) / 3 / 2);
    expect(r.coverage).toBeCloseTo(0.5);
  });

  it("builds guest activity from this device", () => {
    const g = emptyGuest();
    g.attempts.push({ itemKey: "a", answer: { choice: 0 }, correct: true, timeMs: 4000, at: new Date(2026, 11, 12, 9).toISOString(), topic: "joins" });
    g.attempts.push({ itemKey: "b", answer: { choice: 0 }, correct: false, timeMs: 2000, at: new Date(2026, 11, 12, 10).toISOString(), topic: "joins" });
    const s = guestStats(g);
    expect(s.days).toEqual([{ date: "2026-12-12", attempts: 2, correct: 1, submissions: 0, lessons: 0, checkpoints: 0, seconds: 6 }]);
    expect(s.topics).toEqual([{ topic: "joins", tries: 2, right: 1 }]);
  });
});

describe("speed", () => {
  it("puts topics with a target first, slowest against the target first", () => {
    const rows = speedRows(
      [
        { topic: "a", answered: 9, avgSeconds: 30 },
        { topic: "b", answered: 2, avgSeconds: 90 },
        { topic: "c", answered: 5, avgSeconds: 20 },
      ],
      [
        { topic: "b", label: "B", seconds: 60 },
        { topic: "c", label: "C", seconds: 40 },
      ],
    );
    expect(rows.map((r) => [r.label, r.slow])).toEqual([
      ["B", true],
      ["C", false],
      ["a", false],
    ]);
  });

  it("counts guest answers with a time, but not flashcards", () => {
    const g = {
      ...emptyGuest(),
      attempts: [
        { itemKey: "x", answer: { choice: 1 }, correct: true, timeMs: 10_000, at: "2026-12-01T10:00:00Z", topic: "ratio" },
        { itemKey: "y", answer: { choice: 0 }, correct: false, timeMs: 20_000, at: "2026-12-01T10:01:00Z", topic: "ratio" },
        { itemKey: "z", answer: { knew: true }, correct: true, timeMs: 5_000, at: "2026-12-01T10:02:00Z", topic: "ratio" },
        { itemKey: "w", answer: { choice: 0 }, correct: true, timeMs: 900_000, at: "2026-12-01T10:03:00Z", topic: "ratio" },
      ],
    };
    expect(guestStats(g).speed).toEqual([{ topic: "ratio", answered: 2, avgSeconds: 15 }]);
  });
});
