import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { countBlanks, isCorrect, mistakeTopic, normalizeOutput } from "./grading";
import type { Answer, PracticeItem } from "./types";

type Case = { note: string; item: PracticeItem; answer: Answer; correct: boolean };
const vectors = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../../../shared/grading-vectors.json", import.meta.url)), "utf8"),
) as { cases: Case[] };

describe("grading matches the shared vectors (same file as GradingTest.java)", () => {
  it.each(vectors.cases.map((c) => [c.note, c] as const))("%s", (_note, c) => {
    expect(isCorrect(c.item, c.answer)).toBe(c.correct);
  });
});

describe("helpers", () => {
  it("normalises output like the server", () => {
    expect(normalizeOutput("\r\n a  \r\nb\t\n\n")).toBe(" a\nb");
  });
  it("counts blanks", () => {
    expect(countBlanks("___ and ___")).toBe(2);
    expect(countBlanks("none")).toBe(0);
  });
  it("picks the mistake topic", () => {
    const base = { id: "x", type: "mcq", prompt: "p", docs: "https://x", review: "verified" } as PracticeItem;
    expect(mistakeTopic({ ...base, topic: "joins", tags: ["a"] })).toBe("joins");
    expect(mistakeTopic({ ...base, tags: ["null"] })).toBe("null");
    expect(mistakeTopic(base)).toBe("general");
  });
});
