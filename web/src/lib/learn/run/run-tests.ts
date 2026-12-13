"use client";

import { loadTests } from "../store";
import type { Problem, RunReport } from "../types";
import { outputHash } from "./hash";
import type { Lang, SqlSpec } from "./protocol";
import { prepare, run, TIME_FACTOR } from "./runner";

export type TestRun = {
  reports: RunReport[];
  /** stdout of the example tests, to show next to the expected output. */
  outputs: Record<number, string>;
  /** The first error message, if any test failed to run. */
  error: { test: number; text: string } | null;
  /** True when the run stopped early after two time-outs. */
  stoppedAfterTle: boolean;
};

export const sqlSpecOf = (p: Problem): SqlSpec | undefined =>
  p.sql ? { mode: p.sql.mode, schema: p.sql.schema, check: p.sql.check, ordered: p.sql.ordered } : undefined;

/**
 * Runs the learner's code on every test input in the browser and hashes each output. The server compares the
 * hashes with the hidden expected outputs. Stops after a compile error, or after two time-outs.
 */
export async function runAllTests(problem: Problem, lang: Lang, source: string, onNote: (note: string) => void): Promise<TestRun> {
  if (lang === "python" || lang === "sql") {
    onNote(lang === "python" ? "Loading Python. The first time takes a few seconds…" : "Loading PostgreSQL. The first time takes a few seconds…");
    await prepare(lang);
  }
  onNote("Getting the tests…");
  const tests = await loadTests(problem);
  const limitMs = problem.timeMs * TIME_FACTOR[lang];
  const sqlSpec = sqlSpecOf(problem);
  const reports: RunReport[] = [];
  const outputs: Record<number, string> = {};
  let error: { test: number; text: string } | null = null;
  let tle = 0;
  let stoppedAfterTle = false;
  for (const [i, t] of tests.entries()) {
    onNote(`Running test ${i + 1} of ${tests.length}…`);
    const o = await run(lang, source, t.input, limitMs, sqlSpec, problem.kind === "rest");
    const report: RunReport = { test: t.no, status: o.status, timeMs: o.timeMs };
    if (o.status === "ok") report.sha256 = await outputHash(o.stdout);
    reports.push(report);
    if (t.example) outputs[t.no] = o.stdout;
    if (!error && o.stderr && o.status !== "ok") error = { test: t.no, text: o.stderr };
    if (o.status === "compile_error") break;
    if (o.status === "time_limit" && ++tle >= 2 && i < tests.length - 1) {
      stoppedAfterTle = true;
      break;
    }
  }
  return { reports, outputs, error, stoppedAfterTle };
}
