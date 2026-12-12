import { describe, expect, it } from "vitest";

import { LocalRunError, parseLocalRun } from "./local-run";

const encode = (o: object) => "DEVSHASTRA1:" + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o))));
const good = { v: 1, problem: "dsa/basic/doubler", lang: "java", code: "class Main { /* é */ }", results: [{ test: 1, status: "ok", sha256: "a".repeat(64), timeMs: 30 }, { test: 2, status: "time_limit", timeMs: 4001 }] };

describe("parseLocalRun", () => {
  it("decodes a result line, even with text around it", () => {
    const r = parseLocalRun(`To submit, paste this line:\n\n${encode(good)}\n`, "dsa/basic/doubler");
    expect(r.lang).toBe("java");
    expect(r.code).toBe("class Main { /* é */ }");
    expect(r.results).toEqual([{ test: 1, status: "ok", sha256: "a".repeat(64), timeMs: 30 }, { test: 2, status: "time_limit", timeMs: 4001 }]);
  });

  it("rejects other problems, languages, cut lines and bad results", () => {
    const bad = (o: object | string, msg: RegExp) =>
      expect(() => parseLocalRun(typeof o === "string" ? o : encode(o), "dsa/basic/doubler")).toThrow(msg);
    bad("hello", /starts with DEVSHASTRA1:/);
    bad(encode(good).slice(0, 40), /cut off/);
    bad({ ...good, problem: "dsa/basic/other" }, /another problem/);
    bad({ ...good, lang: "python" }, /Java and C\+\+/);
    bad({ ...good, results: [{ test: 1, status: "accepted", timeMs: 1 }] }, /not valid/);
    bad({ ...good, results: [{ test: 1, status: "ok", sha256: "XYZ", timeMs: 1 }] }, /not valid/);
    expect(() => parseLocalRun("x", "k")).toThrow(LocalRunError);
  });
});
