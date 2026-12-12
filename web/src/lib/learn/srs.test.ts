import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { nextCard, quality, type SrsCard } from "./srs";

type Case = { name: string; qualities: number[]; after: { ease: number; interval: number; reps: number }[] };
const vectors = JSON.parse(readFileSync(fileURLToPath(new URL("../../../../shared/srs-vectors.json", import.meta.url)), "utf8")) as { cases: Case[] };

describe("SM-2", () => {
  for (const c of vectors.cases) {
    it(c.name, () => {
      let now = new Date("2026-12-12T09:00:00Z");
      let card: SrsCard | undefined;
      c.qualities.forEach((q, i) => {
        card = nextCard(card, q, now);
        expect({ ease: card.ease, interval: card.interval, reps: card.reps }).toEqual(c.after[i]);
        expect(new Date(card.dueAt).getTime() - now.getTime()).toBe(card.interval * 86_400_000);
        now = new Date(now.getTime() + 86_400_000);
      });
    });
  }

  it("turns answers into qualities", () => {
    expect(quality(true)).toBe(4);
    expect(quality(false)).toBe(1);
    expect(quality(true, 5)).toBe(5);
  });
});
