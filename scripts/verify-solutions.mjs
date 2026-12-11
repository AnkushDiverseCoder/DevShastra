#!/usr/bin/env node
// Runs every reference solution (Java, Python, JavaScript, C++) on every test of every problem in
// content/tracks/*/*/problems/*/ and checks the output. Expected outputs that are missing are written
// with --write, but only when all four languages agree. CI runs it without --write.
//
//   node scripts/verify-solutions.mjs [--write] [problem-folder-substring]
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..", "content", "tracks");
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

let failures = 0;
for (const dir of problemDirs()) {
  const name = dir.slice(ROOT.length + 1);
  const work = mkdtempSync(join(tmpdir(), "ds-verify-"));
  try {
    const runners = build(dir, work);
    const tests = readdirSync(join(dir, "tests")).filter((f) => f.endsWith(".in")).sort();
    const times = Object.fromEntries(Object.keys(runners).map((k) => [k, 0]));
    for (const t of tests) {
      const input = readFileSync(join(dir, "tests", t));
      const outs = {};
      for (const [lang, [cmd, argv]] of Object.entries(runners)) {
        const start = performance.now();
        const r = spawnSync(cmd, argv, { input, maxBuffer: 64 * 1024 * 1024, timeout: 20000 });
        times[lang] = Math.max(times[lang], performance.now() - start);
        if (r.status !== 0) {
          console.error(`✗ ${name} ${t} ${lang}: exit ${r.status}${r.signal ? " " + r.signal : ""}\n${String(r.stderr).slice(0, 500)}`);
          failures++;
        }
        outs[lang] = normalize(String(r.stdout));
      }
      const expectedFile = join(dir, "tests", t.replace(/\.in$/, ".out"));
      const distinct = new Set(Object.values(outs));
      if (existsSync(expectedFile)) {
        const expected = normalize(readFileSync(expectedFile, "utf8"));
        for (const [lang, out] of Object.entries(outs)) {
          if (out !== expected) {
            console.error(`✗ ${name} ${t} ${lang}: wrong output (got ${out.slice(0, 60)}…, expected ${expected.slice(0, 60)}…)`);
            failures++;
          }
        }
      } else if (write && distinct.size === 1) {
        writeFileSync(expectedFile, outs.java + "\n");
        console.log(`  wrote ${t.replace(/\.in$/, ".out")}`);
      } else {
        console.error(`✗ ${name} ${t}: no expected output${distinct.size > 1 ? " and the languages disagree" : " (run with --write)"}`);
        failures++;
      }
    }
    const slowest = Object.entries(times).map(([k, v]) => `${k} ${Math.round(v)}ms`).join(", ");
    console.log(`✓ ${name}: ${tests.length} tests, slowest per language: ${slowest}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
if (failures > 0) {
  console.error(`${failures} problem(s) found`);
  process.exit(1);
}
