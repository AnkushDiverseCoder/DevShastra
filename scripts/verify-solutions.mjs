#!/usr/bin/env node
// Runs every reference solution on every test of every problem in content/tracks/*/*/problems/*/ and checks
// the output. Expected outputs that are missing are written with --write, but only when every runner agrees.
// CI runs it without --write.
//
//   kind code: Java, Python, JavaScript and C++ (needs JDK 21, python3, node, g++).
//   kind sql:  solution.sql on PGlite (what the browser runs, via web/public/runner/sql-core.mjs) and on
//              PostgreSQL 17 through psql (needs psql and a server; PGHOST, PGUSER… as usual). Both must agree.
//   The local runner (api/src/main/resources/local-runner/run.sh) also runs once, on the first code problem, with
//   the Java and C++ solutions: its output hashes must match the expected outputs, as the site would grade them.
//   kind rest: solution.js on Node with fetch() replaced by the REST sandbox (web/public/runner/rest-mock.mjs), and
//              solution.py on CPython with the sandbox's requests stand-in, which reaches the same mock through a
//              local HTTP bridge. Each test's .in is the sandbox data.
//
//   node scripts/verify-solutions.mjs [--write] [problem-folder-substring]
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const REPO = resolve(import.meta.dirname, "..");
const ROOT = join(REPO, "content", "tracks");
const args = process.argv.slice(2);
const write = args.includes("--write");
const filter = args.find((a) => !a.startsWith("--")) ?? "";
const PYTHON = process.env.PYTHON ?? "python3";

const normalize = (s) =>
  s.replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/[ \t]+$/, "")).join("\n").replace(/^\n+|\n+$/g, "");

function problemDirs() {
  const out = [];
  for (const track of readdirSync(ROOT)) {
    const t = join(ROOT, track);
    if (!statSync(t).isDirectory()) continue;
    for (const level of readdirSync(t)) {
      const p = join(t, level, "problems");
      if (!existsSync(p)) continue;
      for (const prob of readdirSync(p)) if (statSync(join(p, prob)).isDirectory()) out.push(join(p, prob));
    }
  }
  return out.filter((d) => d.includes(filter)).sort();
}

/** The few problem.yaml fields this script needs (the API's loader validates the rest). */
function meta(dir) {
  const y = readFileSync(join(dir, "problem.yaml"), "utf8");
  return {
    kind: /^kind:\s*(\w+)/m.exec(y)?.[1] ?? "code",
    mode: /^\s+mode:\s*(\w+)/m.exec(y)?.[1] ?? "query",
    ordered: /^\s+ordered:\s*true\b/m.test(y),
  };
}

let failures = 0;
const fail = (msg) => {
  console.error("✗ " + msg);
  failures++;
};

/** Compares outputs with tests/NN.out, or writes it when it is missing, --write is on and all runners agree. */
function settle(name, dir, t, outs) {
  const expectedFile = join(dir, "tests", t.replace(/\.in$/, ".out"));
  const distinct = new Set(Object.values(outs));
  if (existsSync(expectedFile)) {
    const expected = normalize(readFileSync(expectedFile, "utf8"));
    for (const [runner, out] of Object.entries(outs)) {
      if (out !== expected) fail(`${name} ${t} ${runner}: wrong output (got ${out.slice(0, 60)}…, expected ${expected.slice(0, 60)}…)`);
    }
  } else if (write && distinct.size === 1) {
    writeFileSync(expectedFile, [...distinct][0] + "\n");
    console.log(`  wrote ${t.replace(/\.in$/, ".out")}`);
  } else {
    fail(`${name} ${t}: no expected output${distinct.size > 1 ? " and the runners disagree" : " (run with --write)"}`);
  }
}

// ---- kind: code ----

function build(dir, work) {
  const sol = join(dir, "solutions");
  execFileSync("javac", ["-d", work, join(sol, "Main.java")], { stdio: "inherit" });
  execFileSync("g++", ["-O2", "-std=c++17", "-o", join(work, "cpp"), join(sol, "solution.cpp")], { stdio: "inherit" });
  return {
    java: ["java", ["-Xss64m", "-cp", work, "Main"]],
    python: [PYTHON, [join(sol, "solution.py")]],
    javascript: ["node", [join(sol, "solution.js")]],
    cpp: [join(work, "cpp"), []],
  };
}

function verifyCode(name, dir, tests) {
  const work = mkdtempSync(join(tmpdir(), "ds-verify-"));
  try {
    const runners = build(dir, work);
    const times = Object.fromEntries(Object.keys(runners).map((k) => [k, 0]));
    for (const t of tests) {
      const input = readFileSync(join(dir, "tests", t));
      const outs = {};
      for (const [lang, [cmd, argv]] of Object.entries(runners)) {
        const start = performance.now();
        const r = spawnSync(cmd, argv, { input, maxBuffer: 64 * 1024 * 1024, timeout: 20000 });
        times[lang] = Math.max(times[lang], performance.now() - start);
        if (r.status !== 0) fail(`${name} ${t} ${lang}: exit ${r.status}${r.signal ? " " + r.signal : ""}\n${String(r.stderr).slice(0, 500)}`);
        outs[lang] = normalize(String(r.stdout));
      }
      settle(name, dir, t, outs);
    }
    return Object.entries(times).map(([k, v]) => `${k} ${Math.round(v)}ms`).join(", ");
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

// ---- local runner (run.sh) ----

let localRunnerChecked = false;

function verifyLocalRunner(name, dir, tests) {
  localRunnerChecked = true;
  const work = mkdtempSync(join(tmpdir(), "ds-runner-"));
  try {
    const template = readFileSync(join(REPO, "api", "src", "main", "resources", "local-runner", "run.sh"), "utf8");
    writeFileSync(join(work, "run.sh"), template.replace("{{TITLE}}", name).replace("{{KEY}}", name).replace("{{TIME_MS}}", "10000"));
    mkdirSync(join(work, "tests"));
    for (const t of tests) cpSync(join(dir, "tests", t), join(work, "tests", t));
    cpSync(join(dir, "solutions", "Main.java"), join(work, "Main.java"));
    cpSync(join(dir, "solutions", "solution.cpp"), join(work, "solution.cpp"));
    for (const lang of ["java", "cpp"]) {
      const r = spawnSync("bash", ["run.sh", lang], { cwd: work, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 300000 });
      const line = r.status === 0 ? readFileSync(join(work, "build", "result.txt"), "utf8").trim() : "";
      if (!line.startsWith("DEVSHASTRA1:")) {
        fail(`local runner (${lang}) on ${name}: no result line\n${(r.stdout + r.stderr).slice(-800)}`);
        continue;
      }
      const result = JSON.parse(Buffer.from(line.slice("DEVSHASTRA1:".length), "base64").toString("utf8"));
      for (const t of tests) {
        const no = Number.parseInt(t, 10);
        const expected = createHash("sha256").update(normalize(readFileSync(join(dir, "tests", t.replace(/\.in$/, ".out")), "utf8"))).digest("hex");
        const got = result.results.find((x) => x.test === no);
        if (!got || got.status !== "ok" || got.sha256 !== expected) fail(`local runner (${lang}) on ${name} ${t}: ${got ? got.status : "missing"}, hash does not match`);
      }
    }
    console.log(`✓ local runner (run.sh) agrees with the site on ${name}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

// ---- kind: rest ----

const restMock = () => import(pathToFileURL(join(REPO, "web", "public", "runner", "rest-mock.mjs")).href);

function runAsync(cmd, argv, env) {
  return new Promise((done) => {
    const start = performance.now();
    execFile(cmd, argv, { env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024, timeout: 20000 }, (error, stdout, stderr) =>
      done({ status: error ? (error.code ?? 1) : 0, stdout, stderr, ms: performance.now() - start }),
    );
  });
}

async function verifyRest(name, dir, tests) {
  const { createApi, requestJson, REQUESTS_PY } = await restMock();
  const work = mkdtempSync(join(tmpdir(), "ds-verify-"));
  let api = null;
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const { method, url } = JSON.parse(body);
      res.end(requestJson(api, method, url));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const preload = join(work, "preload.mjs");
    writeFileSync(
      preload,
      `import { readFileSync } from "node:fs";\n` +
        `import { createApi, mockFetch } from ${JSON.stringify(pathToFileURL(join(REPO, "web", "public", "runner", "rest-mock.mjs")).href)};\n` +
        `globalThis.fetch = mockFetch(createApi(readFileSync(process.env.DS_REST_FIXTURE, "utf8")));\n`,
    );
    writeFileSync(
      join(work, "requests.py"),
      REQUESTS_PY +
        `\nimport os as _os, urllib.request as _urlrequest\n\n` +
        `def _bridge(method, url):\n` +
        `    req = _urlrequest.Request(_os.environ["DS_REST_BRIDGE"], data=_json.dumps({"method": method, "url": url}).encode(), method="POST")\n` +
        `    with _urlrequest.urlopen(req) as r:\n        return r.read().decode("utf-8")\n\n` +
        `_transport = _bridge\n`,
    );
    const bridge = `http://127.0.0.1:${server.address().port}/`;
    const sol = join(dir, "solutions");
    const times = { javascript: 0, python: 0 };
    for (const t of tests) {
      const fixture = join(dir, "tests", t);
      const outs = {};
      const js = await runAsync("node", ["--import", preload, join(sol, "solution.js")], { DS_REST_FIXTURE: fixture });
      api = createApi(readFileSync(fixture, "utf8"));
      const py = await runAsync(PYTHON, [join(sol, "solution.py")], { DS_REST_BRIDGE: bridge, PYTHONPATH: work });
      for (const [lang, r] of [["javascript", js], ["python", py]]) {
        times[lang] = Math.max(times[lang], r.ms);
        if (r.status !== 0) fail(`${name} ${t} ${lang}: exit ${r.status}\n${String(r.stderr).slice(0, 500)}`);
        outs[lang] = normalize(String(r.stdout));
      }
      settle(name, dir, t, outs);
    }
    return Object.entries(times).map(([k, v]) => `${k} ${Math.round(v)}ms`).join(", ");
  } finally {
    server.close();
    rmSync(work, { recursive: true, force: true });
  }
}

// ---- kind: sql ----

let pglite = null;
async function sqlRunner() {
  if (!pglite) {
    const dist = join(REPO, "web", "node_modules", "@electric-sql", "pglite", "dist", "index.js");
    if (!existsSync(dist)) throw new Error("PGlite is missing: run npm ci in web/ first");
    const { PGlite } = await import(pathToFileURL(dist).href);
    const { runSql } = await import(pathToFileURL(join(REPO, "web", "public", "runner", "sql-core.mjs")).href);
    pglite = { db: await PGlite.create(), runSql };
  }
  return pglite;
}

const PSQL_DB = `ds_verify_${process.pid}`;
let psqlReady = null;
function psqlSetup() {
  if (psqlReady === null) {
    const r = spawnSync("psql", ["-X", "-q", "-d", "postgres", "-c", `CREATE DATABASE ${PSQL_DB}`], { encoding: "utf8" });
    psqlReady = r.status === 0;
    if (!psqlReady) fail(`psql could not create a scratch database: ${(r.stderr || r.error?.message || "").trim()}`);
  }
  return psqlReady;
}
function psqlCleanup() {
  if (psqlReady) spawnSync("psql", ["-X", "-q", "-d", "postgres", "-c", `DROP DATABASE IF EXISTS ${PSQL_DB}`]);
}

/** Runs the solution on PostgreSQL through psql; returns the raw rows (tab-separated, NULL for null). */
function psqlRun({ schema, data, code, mode, check }) {
  const script = [
    "SET TimeZone = 'UTC';",
    "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;",
    schema,
    data,
    mode === "script" ? code : `BEGIN READ ONLY;\n${code.replace(/;\s*$/, "")};\nROLLBACK;`,
    mode === "script" ? check.replace(/;\s*$/, "") + ";" : "",
  ].join("\n");
  const r = spawnSync("psql", ["-X", "-q", "-A", "-t", "-F", "\t", "-P", "null=NULL", "-v", "ON_ERROR_STOP=1", "-d", PSQL_DB], {
    input: script,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return { ok: r.status === 0, out: r.stdout, err: r.stderr || r.error?.message || "" };
}

const rawLines = (text, ordered) => {
  const lines = text.replace(/\n$/, "").split("\n").filter((l, i, a) => !(a.length === 1 && l === ""));
  return (ordered ? lines : [...lines].sort()).join("\n");
};

async function verifySql(name, dir, tests, m) {
  const { db, runSql } = await sqlRunner();
  const read = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), "utf8") : "");
  const schema = read("schema.sql");
  const check = read("check.sql");
  const code = read(join("solutions", "solution.sql"));
  let slowest = 0;
  for (const t of tests) {
    const data = readFileSync(join(dir, "tests", t), "utf8");
    const r = await runSql(db, { code, schema, data, mode: m.mode, check, ordered: m.ordered });
    slowest = Math.max(slowest, r.timeMs);
    if (r.status !== "ok") {
      fail(`${name} ${t} pglite: ${r.status}\n${r.stderr}`);
      continue;
    }
    if (psqlSetup()) {
      const p = psqlRun({ schema, data, code, mode: m.mode, check });
      if (!p.ok) {
        fail(`${name} ${t} psql: ${p.err.trim()}`);
      } else {
        // PGlite's rows, raw (unescaped), against psql's: the same values in PostgreSQL's text form.
        const fromPglite = rawLines((r.table.total ? r.stdout.split("\n") : []).map((l) => l.replace(/\\(\\|t|n|r)/g, (_, c) => ({ "\\": "\\", t: "\t", n: "\n", r: "\r" })[c])).join("\n"), m.ordered);
        const fromPsql = rawLines(p.out, m.ordered);
        if (fromPglite !== fromPsql) fail(`${name} ${t}: PGlite and PostgreSQL disagree\n  pglite: ${fromPglite.slice(0, 200)}\n  psql:   ${fromPsql.slice(0, 200)}`);
      }
    }
    settle(name, dir, t, { pglite: normalize(r.stdout) });
  }
  // A "fix this query" starter must be wrong on at least one test, or there is nothing to fix.
  const starter = read("starter.sql");
  if (starter) {
    let wrong = false;
    for (const t of tests) {
      const expectedFile = join(dir, "tests", t.replace(/\.in$/, ".out"));
      if (!existsSync(expectedFile)) continue;
      const data = readFileSync(join(dir, "tests", t), "utf8");
      const r = await runSql(db, { code: starter, schema, data, mode: m.mode, check, ordered: m.ordered });
      if (r.status !== "ok" || normalize(r.stdout) !== normalize(readFileSync(expectedFile, "utf8"))) wrong = true;
    }
    if (!wrong) fail(`${name}: starter.sql passes every test, so there is nothing to fix`);
  }
  return `pglite ${slowest}ms`;
}

// ---- main ----

try {
  for (const dir of problemDirs()) {
    const name = dir.slice(ROOT.length + 1);
    const tests = readdirSync(join(dir, "tests")).filter((f) => f.endsWith(".in")).sort();
    const m = meta(dir);
    let timing;
    if (m.kind === "sql") timing = await verifySql(name, dir, tests, m);
    else if (m.kind === "code") {
      timing = verifyCode(name, dir, tests);
      if (!localRunnerChecked) verifyLocalRunner(name, dir, tests);
    }
    else if (m.kind === "rest") timing = await verifyRest(name, dir, tests);
    else {
      fail(`${name}: unknown kind ${m.kind}`);
      continue;
    }
    console.log(`✓ ${name}: ${tests.length} tests (${m.kind}), slowest: ${timing}`);
  }
} finally {
  psqlCleanup();
  await pglite?.db.close();
}
if (failures > 0) {
  console.error(`${failures} problem(s) found`);
  process.exit(1);
}
