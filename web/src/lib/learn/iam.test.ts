import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { evaluate, IamInvalid } from "./iam";

type Case = { name: string; scenario: never; expect?: { decision: string; reason: string; by: string | null }; error?: string };
const vectors = JSON.parse(readFileSync(fileURLToPath(new URL("../../../../shared/iam-vectors.json", import.meta.url)), "utf8")) as { cases: Case[] };

describe("IAM policy evaluation", () => {
  for (const c of vectors.cases) {
    it(c.name, () => {
      if (c.error) {
        expect(() => evaluate(c.scenario)).toThrow(IamInvalid);
        expect(() => evaluate(c.scenario)).toThrow(c.error);
      } else expect(evaluate(c.scenario)).toEqual(c.expect);
    });
  }
});
