/** Messages between the page and the runner workers. Statuses match ProblemGrading.RUN_STATUSES on the API. */

export type Lang = "javascript" | "typescript" | "python" | "sql";
/** Languages a code problem can be solved in, in the browser. SQL problems use "sql" only. */
export const LANGS: { id: Lang; label: string }[] = [
  { id: "javascript", label: "JavaScript" },
  { id: "typescript", label: "TypeScript" },
  { id: "python", label: "Python" },
];

export type RunStatus = "ok" | "compile_error" | "runtime_error" | "time_limit" | "output_limit";
/** Rows to show for an SQL run (display only; grading uses stdout). */
export type ResultTable = { columns: string[]; rows: (string | null)[][]; total: number };
export type RunOutcome = { status: RunStatus; stdout: string; stderr: string; timeMs: number; table?: ResultTable };

/** How an SQL problem runs: see public/runner/sql-core.mjs. */
export type SqlSpec = { mode: "query" | "script"; schema: string; check?: string; ordered: boolean };

/** rest: the input is a REST sandbox fixture (public/runner/rest-mock.mjs), not stdin. */
export type RunRequest = { type: "run"; id: number; lang: Lang; code: string; input: string; sql?: SqlSpec; rest?: boolean };
export type WorkerMessage = { type: "ready" } | { type: "load_error"; message: string } | ({ type: "result"; id: number } & RunOutcome);

/** Output above this many characters is an output-limit verdict (the API accepts up to 4 MB per test). */
export const MAX_OUTPUT = 4 * 1024 * 1024;
