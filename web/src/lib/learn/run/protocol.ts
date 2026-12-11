/** Messages between the page and the runner workers. Statuses match ProblemGrading.RUN_STATUSES on the API. */

export type Lang = "javascript" | "typescript" | "python";
export const LANGS: { id: Lang; label: string }[] = [
  { id: "javascript", label: "JavaScript" },
  { id: "typescript", label: "TypeScript" },
  { id: "python", label: "Python" },
];

export type RunStatus = "ok" | "compile_error" | "runtime_error" | "time_limit" | "output_limit";
export type RunOutcome = { status: RunStatus; stdout: string; stderr: string; timeMs: number };

export type RunRequest = { type: "run"; id: number; lang: Lang; code: string; input: string };
export type WorkerMessage = { type: "ready" } | { type: "load_error"; message: string } | ({ type: "result"; id: number } & RunOutcome);

/** Output above this many characters is an output-limit verdict (the API accepts up to 4 MB per test). */
export const MAX_OUTPUT = 4 * 1024 * 1024;
