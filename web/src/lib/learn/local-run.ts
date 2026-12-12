import type { RunReport } from "./types";

/**
 * The result line printed by the local runner (api/src/main/resources/local-runner/run.sh):
 * "DEVSHASTRA1:" + base64 of {"v":1,"problem","lang","code","results":[{test,status,sha256?,timeMs}]}.
 * The page submits it like a browser run; the API grades the hashes.
 */
export type LocalRun = { lang: "java" | "cpp"; code: string; results: RunReport[] };

const PREFIX = "DEVSHASTRA1:";
const STATUSES = new Set(["ok", "compile_error", "runtime_error", "time_limit", "output_limit"]);
const MAX_CODE = 100_000;

export class LocalRunError extends Error {}

export function parseLocalRun(text: string, problemKey: string): LocalRun {
  const line = text.trim().split(/\s+/).find((w) => w.startsWith(PREFIX));
  if (!line) throw new LocalRunError(`Paste the whole line that starts with ${PREFIX}`);
  let data: unknown;
  try {
    const bytes = Uint8Array.from(atob(line.slice(PREFIX.length)), (c) => c.charCodeAt(0));
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new LocalRunError("This line is cut off or changed. Copy it again from the terminal or build/result.txt.");
  }
  const d = data as { v?: unknown; problem?: unknown; lang?: unknown; code?: unknown; results?: unknown };
  if (d.v !== 1) throw new LocalRunError("This result comes from another version of the runner. Download it again.");
  if (d.problem !== problemKey) throw new LocalRunError(`This result is for another problem (${String(d.problem)}).`);
  if (d.lang !== "java" && d.lang !== "cpp") throw new LocalRunError("The runner supports Java and C++ only.");
  if (typeof d.code !== "string" || !d.code.trim() || d.code.length > MAX_CODE) throw new LocalRunError("The result has no code, or too much.");
  if (!Array.isArray(d.results) || d.results.length === 0) throw new LocalRunError("The result has no test runs.");
  const results = d.results.map((r: Record<string, unknown>): RunReport => {
    const ok =
      Number.isInteger(r.test) &&
      typeof r.status === "string" &&
      STATUSES.has(r.status) &&
      Number.isInteger(r.timeMs) &&
      (r.sha256 === undefined || (typeof r.sha256 === "string" && /^[0-9a-f]{64}$/.test(r.sha256)));
    if (!ok) throw new LocalRunError("A test result in this line is not valid.");
    return { test: r.test as number, status: r.status as RunReport["status"], timeMs: r.timeMs as number, ...(r.sha256 ? { sha256: r.sha256 as string } : {}) };
  });
  return { lang: d.lang, code: d.code, results };
}
