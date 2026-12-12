import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { gateFor, isUnlocked, passedLevels } from "./gate";
import type { LevelId } from "./types";

type Case = { name: string; checkpoints: LevelId[]; passed: LevelId[]; level: LevelId; unlocked: boolean };
const vectors = JSON.parse(readFileSync(fileURLToPath(new URL("../../../../shared/gate-vectors.json", import.meta.url)), "utf8")) as { cases: Case[] };

describe("gate", () => {
  for (const c of vectors.cases) {
    it(c.name, () => expect(isUnlocked(c.checkpoints, c.passed, c.level)).toBe(c.unlocked));
  }

  it("names the gate and reads passed levels", () => {
    expect(gateFor(["basic", "intermediate"], "advanced")).toBe("intermediate");
    expect(gateFor(["basic"], "basic")).toBeNull();
    expect(passedLevels({ "db/basic": { passed: true }, "db/intermediate": { passed: false }, "x/advanced": { passed: true } }, "db")).toEqual(["basic"]);
  });
});
