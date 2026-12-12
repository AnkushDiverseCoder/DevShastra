import { transform } from "sucrase";

import { createApi, FixtureError, mockFetch, RequestLimit } from "../../../../public/runner/rest-mock.mjs";
import { MAX_OUTPUT, type RunOutcome } from "./protocol";

/**
 * Runs JavaScript or TypeScript the way a Node.js judge would, inside the browser (a Web Worker in the app).
 * Supported ways to read input: require("fs").readFileSync(0 | "/dev/stdin"), readline (events or for await),
 * and process.stdin.on("data" | "end"). Output: console.log and process.stdout.write.
 * For REST problems (rest = true) the input is the API fixture instead of stdin, and fetch() talks to the mock API
 * in public/runner/rest-mock.mjs.
 * The caller enforces the time limit; this function only measures.
 */

class OutputLimit extends Error {}
class Exit extends Error {
  constructor(readonly code: number) {
    super("exit");
  }
}

type Handler = (arg?: unknown) => unknown;
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (...args: string[]) => (...a: unknown[]) => Promise<unknown>;
/** new AsyncFunction adds two lines before the body; stack line numbers are shifted back by this much. */
const HEADER_LINES = 2;

export function inspect(v: unknown, nested = false): string {
  if (typeof v === "string") return nested ? `'${v}'` : v;
  if (typeof v === "bigint") return `${v}n`;
  if (v === null || typeof v !== "object") return String(v);
  if (Array.isArray(v)) return v.length === 0 ? "[]" : `[ ${v.map((x) => inspect(x, true)).join(", ")} ]`;
  if (v instanceof Map) return `Map(${v.size}) { ${[...v].map(([k, x]) => `${inspect(k, true)} => ${inspect(x, true)}`).join(", ")} }`;
  if (v instanceof Set) return `Set(${v.size}) { ${[...v].map((x) => inspect(x, true)).join(", ")} }`;
  if (v instanceof Error) return v.stack ?? String(v);
  const entries = Object.entries(v as Record<string, unknown>);
  return entries.length === 0 ? "{}" : `{ ${entries.map(([k, x]) => `${k}: ${inspect(x, true)}`).join(", ")} }`;
}

export function compile(code: string, typescript: boolean): string {
  const modules = /^\s*(import|export)\s/m.test(code);
  if (!typescript && !modules) return code;
  return transform(code, {
    transforms: [...(typescript ? (["typescript"] as const) : []), ...(modules ? (["imports"] as const) : [])],
    disableESTransforms: true,
  }).code;
}

function describe(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  const m = /<anonymous>:(\d+):(\d+)/.exec(e.stack ?? "");
  const where = m ? ` (line ${Math.max(1, Number(m[1]) - HEADER_LINES)})` : "";
  return `${e.name}: ${e.message}${where}`;
}

export async function execJs(source: string, input: string, typescript = false, rest = false): Promise<RunOutcome> {
  const started = performance.now();
  const out: string[] = [];
  const err: string[] = [];
  let size = 0;
  const write = (target: string[], s: string) => {
    size += s.length;
    if (size > MAX_OUTPUT) throw new OutputLimit();
    target.push(s);
  };
  const done = (status: RunOutcome["status"]): RunOutcome => ({
    status,
    stdout: out.join(""),
    stderr: err.join("").slice(0, 20_000),
    timeMs: Math.round(performance.now() - started),
  });

  let api: ReturnType<typeof createApi> | undefined;
  if (rest) {
    try {
      api = createApi(input);
    } catch (e) {
      err.push(e instanceof FixtureError ? e.message : String(e));
      return done("runtime_error");
    }
    input = "";
  }
  const fakeFetch = api ? mockFetch(api) : () => Promise.reject(new TypeError("fetch is only available in REST problems."));

  let fn: (...a: unknown[]) => Promise<unknown>;
  try {
    fn = new AsyncFunction("require", "console", "process", "module", "exports", "fetch", compile(source, typescript));
  } catch (e) {
    err.push(describe(e).replace(/ \(line \d+\)$/, ""));
    return done("compile_error");
  }

  const lines = input.length === 0 ? [] : input.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
  const later: Array<() => unknown> = [];
  const log = (...a: unknown[]) => write(out, a.map((x) => inspect(x)).join(" ") + "\n");
  const logErr = (...a: unknown[]) => write(err, a.map((x) => inspect(x)).join(" ") + "\n");
  const fakeConsole = { log, info: log, debug: log, warn: logErr, error: logErr, trace: logErr, table: log };

  const stdinHandlers: Record<string, Handler[]> = { data: [], end: [] };
  let stdinQueued = false;
  const stdin = {
    on(event: string, cb: Handler) {
      if (event === "data" || event === "end") stdinHandlers[event].push(cb);
      if (!stdinQueued) {
        stdinQueued = true;
        later.push(async () => {
          for (const h of stdinHandlers.data) await h(input);
          for (const h of stdinHandlers.end) await h();
        });
      }
      return stdin;
    },
    setEncoding: () => stdin,
    resume: () => stdin,
    fd: 0,
  };
  const fakeProcess = {
    stdin,
    stdout: { write: (s: unknown) => (write(out, String(s)), true) },
    stderr: { write: (s: unknown) => (write(err, String(s)), true) },
    argv: ["node", "solution.js"],
    env: {},
    platform: "browser",
    exit: (code = 0) => {
      throw new Exit(code);
    },
    hrtime: { bigint: () => BigInt(Math.round(performance.now() * 1e6)) },
  };
  const readline = {
    createInterface() {
      const handlers: Record<string, Handler[]> = { line: [], close: [] };
      let queued = false;
      const rl = {
        on(event: string, cb: Handler) {
          if (event === "line" || event === "close") handlers[event].push(cb);
          if (!queued) {
            queued = true;
            later.push(async () => {
              for (const l of lines) for (const h of handlers.line) await h(l);
              for (const h of handlers.close) await h();
            });
          }
          return rl;
        },
        close: () => undefined,
        question: () => {
          throw new Error("rl.question is not supported; read lines with rl.on('line') instead");
        },
        async *[Symbol.asyncIterator]() {
          yield* lines;
        },
      };
      return rl;
    },
  };
  const fs = {
    readFileSync(file: unknown, encoding?: unknown) {
      if (file !== 0 && file !== "/dev/stdin") throw new Error(`Only standard input can be read (got ${String(file)})`);
      return encoding ? input : { toString: () => input, length: input.length };
    },
  };
  const fakeRequire = (name: string) => {
    const bare = name.replace(/^node:/, "");
    if (bare === "fs") return fs;
    if (bare === "readline") return readline;
    throw new Error(`Module "${name}" is not available here. Use fs, readline or process.stdin.`);
  };
  const mod = { exports: {} };
  let unhandled: unknown;
  const onRejection = (e: PromiseRejectionEvent) => {
    e.preventDefault();
    unhandled ??= e.reason;
  };
  if (api && typeof self !== "undefined" && "addEventListener" in self) self.addEventListener("unhandledrejection", onRejection);

  try {
    await fn(fakeRequire, fakeConsole, fakeProcess, mod, mod.exports, fakeFetch);
    for (let i = 0; i < later.length; i++) await later[i]();
    if (api) {
      // Like Node, wait for requests the program started but did not await, until a few ticks pass with none.
      let seen = -1;
      while (api.count !== seen) {
        seen = api.count;
        for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 0));
      }
      if (unhandled) throw unhandled;
    }
  } catch (e) {
    if (e instanceof OutputLimit) return done("output_limit");
    if (e instanceof RequestLimit) {
      err.push(e.message);
      return done("runtime_error");
    }
    if (e instanceof Exit) return done(e.code === 0 ? "ok" : "runtime_error");
    err.push(describe(e));
    return done("runtime_error");
  } finally {
    if (api && typeof self !== "undefined" && "removeEventListener" in self) self.removeEventListener("unhandledrejection", onRejection);
  }
  return done("ok");
}
