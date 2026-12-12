"use client";

import type { Lang, RunOutcome, RunRequest, SqlSpec, WorkerMessage } from "./protocol";

/**
 * Runs code in a Web Worker per language and enforces the time limit from the page: a run that does not answer
 * in time is a time-limit verdict and its worker is thrown away (the next run starts a fresh one).
 */

/** Python in WebAssembly is slower than native CPython, so it gets more time than the problem's base limit. */
export const TIME_FACTOR: Record<Lang, number> = { javascript: 1, typescript: 1, python: 3, sql: 1 };
const LOAD_TIMEOUT_MS = 90_000;

type HostKind = "js" | "py" | "sql";
type Host = { worker: Worker; ready: Promise<void> };
const hosts = new Map<HostKind, Host>();
let nextId = 1;

function kind(lang: Lang): HostKind {
  return lang === "python" ? "py" : lang === "sql" ? "sql" : "js";
}

function start(k: HostKind): Host {
  // The JS worker is bundled (it imports sucrase). The Python and SQL workers are plain modules in public/runner,
  // because Pyodide and PGlite need module workers and the bundler emits classic ones.
  let worker: Worker;
  if (k === "py") {
    worker = new Worker(/* turbopackIgnore: true */ "/runner/python.mjs", { type: "module", name: "python-runner" });
  } else if (k === "sql") {
    worker = new Worker(/* turbopackIgnore: true */ "/runner/sql.mjs", { type: "module", name: "sql-runner" });
  } else {
    worker = new Worker(new URL("./js-worker.ts", import.meta.url), { type: "module" });
  }
  const ready = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The runner took too long to load.")), LOAD_TIMEOUT_MS);
    const onMessage = (e: MessageEvent<WorkerMessage>) => {
      if (e.data.type === "ready" || e.data.type === "load_error") {
        clearTimeout(timer);
        worker.removeEventListener("message", onMessage);
        if (e.data.type === "ready") resolve();
        else reject(new Error(e.data.message));
      }
    };
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", () => reject(new Error("The runner could not start.")), { once: true });
  });
  const host = { worker, ready };
  hosts.set(k, host);
  ready.catch(() => stop(k));
  return host;
}

function stop(k: HostKind) {
  hosts.get(k)?.worker.terminate();
  hosts.delete(k);
}

/** Starts the worker early (e.g. when the learner picks Python) so the first run is not slowed by loading. */
export function prepare(lang: Lang): Promise<void> {
  return (hosts.get(kind(lang)) ?? start(kind(lang))).ready;
}

/** Throws away a worker that failed to load, so the next prepare() or run() starts a fresh one. */
export function discard(lang: Lang) {
  stop(kind(lang));
}

export async function run(lang: Lang, code: string, input: string, limitMs: number, sql?: SqlSpec, rest = false): Promise<RunOutcome> {
  const k = kind(lang);
  const host = hosts.get(k) ?? start(k);
  await host.ready;
  const id = nextId++;
  return new Promise<RunOutcome>((resolve) => {
    const timer = setTimeout(() => {
      host.worker.removeEventListener("message", onMessage);
      stop(k);
      resolve({ status: "time_limit", stdout: "", stderr: "", timeMs: limitMs });
    }, limitMs + 250); // a little slack for messaging; the worker's own timing decides below
    const onMessage = (e: MessageEvent<WorkerMessage>) => {
      if (e.data.type !== "result" || e.data.id !== id) return;
      clearTimeout(timer);
      host.worker.removeEventListener("message", onMessage);
      const { status, stdout, stderr, timeMs, table } = e.data;
      resolve(timeMs > limitMs ? { status: "time_limit", stdout: "", stderr: "", timeMs } : { status, stdout, stderr, timeMs, table });
    };
    host.worker.addEventListener("message", onMessage);
    const req: RunRequest = { type: "run", id, lang, code, input, sql, rest };
    host.worker.postMessage(req);
  });
}
