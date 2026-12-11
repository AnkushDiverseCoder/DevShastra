// SQL runner: a module Web Worker that runs SQL problems on PGlite (PostgreSQL 17 in WebAssembly), served from
// /pglite/ (copied by scripts/copy-pglite.mjs). It lives in public/ as plain JavaScript for the same reason as
// the Python runner: the bundler builds its own workers as classic scripts. Protocol: src/lib/learn/run/protocol.ts.
// The run logic is in sql-core.mjs, which the reference-solution checker uses too.

import { runSql } from "./sql-core.mjs";

async function load() {
  const { PGlite } = await import("/pglite/index.js");
  return PGlite.create();
}

const ready = load();
ready.then(
  () => self.postMessage({ type: "ready" }),
  (e) => self.postMessage({ type: "load_error", message: e instanceof Error ? e.message : String(e) }),
);

// One run at a time: PGlite has a single connection, and every run resets the database first.
let queue = Promise.resolve();

self.onmessage = (e) => {
  const { id, code, input, sql } = e.data;
  queue = queue.then(async () => {
    const db = await ready;
    let r;
    try {
      r = await runSql(db, { code, schema: sql?.schema, data: input, mode: sql?.mode, check: sql?.check, ordered: sql?.ordered });
    } catch (err) {
      r = { status: "runtime_error", stdout: "", stderr: String(err?.message ?? err), timeMs: 0 };
    }
    self.postMessage({ type: "result", id, ...r });
  });
};
