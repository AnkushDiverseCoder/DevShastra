"use client";

import type { Lang, RunOutcome, RunRequest, WorkerMessage } from "./protocol";

/**
 * Runs code in a Web Worker per language and enforces the time limit from the page: a run that does not answer
 * in time is a time-limit verdict and its worker is thrown away (the next run starts a fresh one).
 */

/** Python in WebAssembly is slower than native CPython, so it gets more time than the problem's base limit. */
export const TIME_FACTOR: Record<Lang, number> = { javascript: 1, typescript: 1, python: 3 };
const LOAD_TIMEOUT_MS = 90_000;

type Host = { worker: Worker; ready: Promise<void> };
const hosts = new Map<"js" | "py", Host>();
let nextId = 1;

function kind(lang: Lang) {
  return lang === "python" ? "py" : "js";
}

function start(k: "js" | "py"): Host {
  // The JS worker is bundled (it imports sucrase). The Python worker is a plain module in public/runner,
  // because Pyodide needs a module worker and the bundler emits classic ones.
  let worker: Worker;
  if (k === "py") {
    worker = new Worker(/* turbopackIgnore: true */ "/runner/python.mjs", { type: "module", name: "python-runner" });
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

function stop(k: "js" | "py") {
  hosts.get(k)?.worker.terminate();
  hosts.delete(k);
}

/** Starts the worker early (e.g. when the learner picks Python) so the first run is not slowed by loading. */
export function prepare(lang: Lang): Promise<void> {
  return (hosts.get(kind(lang)) ?? start(kind(lang))).ready;
}

export async function run(lang: Lang, code: string, input: string, limitMs: number): Promise<RunOutcome> {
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
      const { status, stdout, stderr, timeMs } = e.data;
      resolve(timeMs > limitMs ? { status: "time_limit", stdout: "", stderr: "", timeMs } : { status, stdout, stderr, timeMs });
    };
    host.worker.addEventListener("message", onMessage);
    const req: RunRequest = { type: "run", id, lang, code, input };
    host.worker.postMessage(req);
  });
}
