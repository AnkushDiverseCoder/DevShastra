"use client";

import { Download, Lightbulb, Play, RefreshCw, RotateCcw, Send, Unlock } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { normalizeOutput } from "@/lib/learn/grading";
import { parseLocalRun } from "@/lib/learn/local-run";
import { outputHash } from "@/lib/learn/run/hash";
import { LANGS, type Lang, type RunOutcome, type SqlSpec } from "@/lib/learn/run/protocol";
import { discard, prepare, run, TIME_FACTOR } from "@/lib/learn/run/runner";
import { loadSolutions, loadTests, recordHint, submitSolution, useLearn } from "@/lib/learn/store";
import type { Problem, ProblemResult, RunReport, Verdict } from "@/lib/learn/types";

import { CodeEditor } from "./CodeEditor";
import { parseResultText, SqlResultTable } from "./SqlResultTable";

const STARTER: Record<Exclude<Lang, "sql">, string> = {
  javascript: `const input = require("fs").readFileSync(0, "utf8");
const lines = input.trim().split("\\n");

// Write your solution here. Print the answer with console.log.
`,
  typescript: `import { readFileSync } from "fs";

const input: string = readFileSync(0, "utf8");
const lines: string[] = input.trim().split("\\n");

// Write your solution here. Print the answer with console.log.
`,
  python: `import sys

data = sys.stdin.read().split()

# Write your solution here. Print the answer with print().
`,
};

export const VERDICT_LABEL: Record<Verdict, string> = {
  accepted: "Passed",
  wrong_answer: "Wrong answer",
  compile_error: "Compile error",
  runtime_error: "Runtime error",
  time_limit: "Time limit exceeded",
  output_limit: "Output too large",
  not_run: "Not run",
};
const STATUS_LABEL: Record<RunOutcome["status"], string> = {
  ok: "Finished",
  compile_error: "Compile error",
  runtime_error: "Runtime error",
  time_limit: "Time limit exceeded",
  output_limit: "Output too large",
};
const SOLUTION_LANGS: [string, string][] = [
  ["sql", "SQL"],
  ["java", "Java"],
  ["python", "Python"],
  ["javascript", "JavaScript"],
  ["cpp", "C++"],
];

// ---- Language preference and drafts (this device only) ----

const LANG_KEY = "devshastra:code:lang";
const langListeners = new Set<() => void>();
function readLang(): Lang {
  try {
    const v = window.localStorage.getItem(LANG_KEY);
    return LANGS.some((l) => l.id === v) ? (v as Lang) : "javascript";
  } catch {
    return "javascript";
  }
}
function subscribeLang(l: () => void) {
  langListeners.add(l);
  return () => langListeners.delete(l);
}
function saveLang(lang: Lang) {
  try {
    window.localStorage.setItem(LANG_KEY, lang);
  } catch {
    // ignore
  }
  langListeners.forEach((l) => l());
}
const draftKey = (problemKey: string, lang: Lang) => `devshastra:code:${problemKey}:${lang}`;

/** The editor's starting text: the problem's own starter (e.g. a query to fix), else a template per language. */
function starterFor(problem: Problem, lang: Lang): string {
  if (problem.starter) return problem.starter;
  if (problem.rest) {
    const url = problem.rest.base + problem.rest.start;
    return lang === "python"
      ? `import requests\n\n# Lists come back as {"data": [...], "next": <URL of the next page> or None}.\nres = requests.get("${url}")\npage = res.json()\nprint(len(page["data"]))\n`
      : `// Lists come back as { data: [...], next: <URL of the next page> | null }.\nconst res = await fetch("${url}");\nconst page = await res.json();\nconsole.log(page.data.length);\n`;
  }
  if (lang === "sql") return problem.sql?.mode === "script" ? "-- Write your statements here.\n" : "-- Write one query here.\nSELECT\n";
  return STARTER[lang];
}
function readDraft(problemKey: string, lang: Lang) {
  try {
    return window.localStorage.getItem(draftKey(problemKey, lang));
  } catch {
    return null;
  }
}
function writeDraft(problem: Problem, lang: Lang, code: string | null) {
  try {
    if (code === null || code === starterFor(problem, lang)) window.localStorage.removeItem(draftKey(problem.key, lang));
    else window.localStorage.setItem(draftKey(problem.key, lang), code);
  } catch {
    // Storage full or blocked: the code still runs.
  }
}

type RunState =
  | { phase: "idle" }
  | { phase: "running"; note: string }
  | { phase: "done"; outcome: RunOutcome; example: { test: number; ok: boolean } | null }
  | { phase: "error"; message: string; retry: () => void };
type SubmitState =
  | { phase: "idle" }
  | { phase: "running"; note: string }
  | { phase: "done"; result: ProblemResult; outputs: Record<number, string>; error: { test: number; text: string } | null; stoppedAfterTle: boolean }
  | { phase: "error"; message: string; retry: () => void };

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
const seconds = (ms: number) => `${(ms / 1000).toLocaleString("en", { maximumFractionDigits: 1 })} s`;

export function ProblemWorkspace({ problem, hints, approach }: { problem: Problem; hints: ReactNode[]; approach: ReactNode }) {
  const s = useLearn();
  const stat = s?.problems[problem.key];
  const isSql = problem.kind === "sql";
  const isRest = problem.kind === "rest";
  const savedLang = useSyncExternalStore(subscribeLang, readLang, () => "javascript" as Lang);
  const lang: Lang = isSql ? "sql" : savedLang;
  const sqlSpec: SqlSpec | undefined = problem.sql
    ? { mode: problem.sql.mode, schema: problem.sql.schema, check: problem.sql.check, ordered: problem.sql.ordered }
    : undefined;
  const [resets, setResets] = useState(0);
  const code = useRef("");
  const [input, setInput] = useState(problem.examples[0]?.input ?? "");
  const [runState, setRunState] = useState<RunState>({ phase: "idle" });
  const [submitState, setSubmitState] = useState<SubmitState>({ phase: "idle" });
  const [hintsOpen, setHintsOpen] = useState(0);
  const [solutions, setSolutions] = useState<Record<string, string> | null>(null);
  const [solutionLang, setSolutionLang] = useState(isSql ? "sql" : problem.kind === "rest" ? "javascript" : "java");
  const [solutionError, setSolutionError] = useState<string | null>(null);
  const id = useId();
  const busy = runState.phase === "running" || submitState.phase === "running";
  const limitMs = problem.timeMs * TIME_FACTOR[lang];
  const shownHints = Math.max(hintsOpen, stat?.hints ?? 0);
  const [localLine, setLocalLine] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [localState, setLocalState] = useState<SubmitState>({ phase: "idle" });
  const unlocked = (stat?.submissions ?? 0) > 0 || submitState.phase === "done" || localState.phase === "done";

  useEffect(() => {
    if (lang === "python" || lang === "sql") prepare(lang).catch(() => undefined); // warm up; errors show on Run
  }, [lang]);

  const slowLoad = lang === "python" || lang === "sql";
  const loadNote =
    lang === "python"
      ? "Loading Python. The first time takes a few seconds…"
      : lang === "sql"
        ? "Loading PostgreSQL. The first time takes a few seconds…"
        : "Running…";

  /** A runner that failed to load is thrown away, so trying again starts a fresh one. */
  function failed(e: unknown, again: () => void) {
    return { phase: "error" as const, message: errorText(e), retry: () => {
      discard(lang);
      again();
    } };
  }

  async function runCustom() {
    if (busy) return;
    const source = code.current;
    setRunState({ phase: "running", note: loadNote });
    try {
      if (slowLoad) await prepare(lang);
      setRunState({ phase: "running", note: "Running…" });
      const outcome = await run(lang, source, input, limitMs, sqlSpec, isRest);
      const ex = problem.examples.find((e) => normalizeOutput(e.input) === normalizeOutput(input));
      setRunState({
        phase: "done",
        outcome,
        example: ex && outcome.status === "ok" ? { test: ex.test, ok: normalizeOutput(outcome.stdout) === normalizeOutput(ex.output) } : null,
      });
    } catch (e) {
      setRunState(failed(e, () => void runCustom()));
    }
  }

  async function submit() {
    if (busy) return;
    const source = code.current;
    if (!source.trim()) return;
    setSubmitState({ phase: "running", note: slowLoad ? loadNote : "Getting the tests…" });
    try {
      if (slowLoad) await prepare(lang);
      const tests = await loadTests(problem);
      const reports: RunReport[] = [];
      const outputs: Record<number, string> = {};
      let error: { test: number; text: string } | null = null;
      let tle = 0;
      let stoppedAfterTle = false;
      for (const [i, t] of tests.entries()) {
        setSubmitState({ phase: "running", note: `Running test ${i + 1} of ${tests.length}…` });
        const o = await run(lang, source, t.input, limitMs, sqlSpec, isRest);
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
      setSubmitState({ phase: "running", note: "Checking your answers…" });
      const result = await submitSolution(problem, lang, source, reports);
      setSubmitState({ phase: "done", result, outputs, error, stoppedAfterTle });
    } catch (e) {
      setSubmitState(failed(e, () => void submit()));
    }
  }

  /** Submits the result line printed by the local runner (Java or C++): the API grades its hashes. */
  async function submitLocal() {
    if (localState.phase === "running") return;
    setLocalError(null);
    let local;
    try {
      local = parseLocalRun(localLine, problem.key);
    } catch (e) {
      setLocalError(errorText(e));
      return;
    }
    setLocalState({ phase: "running", note: "Checking your answers…" });
    try {
      const result = await submitSolution(problem, local.lang, local.code, local.results);
      const stoppedAfterTle = local.results.length < problem.tests && local.results.some((r) => r.status === "time_limit");
      setLocalState({ phase: "done", result, outputs: {}, error: null, stoppedAfterTle });
    } catch (e) {
      setLocalState({ phase: "error", message: errorText(e), retry: () => void submitLocal() });
    }
  }

  function openHint(n: number) {
    setHintsOpen(Math.max(hintsOpen, n));
    recordHint(problem.key, n).catch(() => undefined);
  }

  async function showSolutions() {
    setSolutionError(null);
    try {
      setSolutions(await loadSolutions(problem));
    } catch (e) {
      setSolutionError(errorText(e));
    }
  }

  return (
    <section className="problem-workspace" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="sr-only">
        Your solution
      </h2>
      <div className="workspace-bar">
        {isSql ? (
          <span className="text-sm">
            <strong>SQL</strong> <span className="text-muted">· PostgreSQL 17 in your browser</span>
          </span>
        ) : (
          <label className="workspace-field">
            <span>Language</span>
            <select className="select" value={lang} disabled={busy} onChange={(e) => saveLang(e.target.value as Lang)}>
              {LANGS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <span className="text-muted text-sm">Time limit {seconds(limitMs)}</span>
        <button
          type="button"
          className="btn btn-ghost btn-sm ml-auto"
          disabled={busy}
          onClick={() => {
            writeDraft(problem, lang, null);
            setResets(resets + 1);
          }}
        >
          <RotateCcw size={15} aria-hidden /> Reset code
        </button>
      </div>

      <p id={`${id}-editor-label`} className="sr-only">
        Code editor, {isSql ? "SQL" : LANGS.find((l) => l.id === lang)?.label}
      </p>
      <CodeEditor
        lang={lang}
        docId={`${problem.key}:${lang}:${resets}`}
        load={() => readDraft(problem.key, lang) ?? starterFor(problem, lang)}
        onChange={(c) => {
          code.current = c;
          writeDraft(problem, lang, c);
        }}
        onRun={() => void runCustom()}
        labelledBy={`${id}-editor-label`}
        describedBy={`${id}-editor-help`}
      />
      <p id={`${id}-editor-help`} className="text-muted text-sm mt-2">
        {isSql
          ? problem.sql?.mode === "script"
            ? "Your statements run on the tables above, then the check query shows the result. Ctrl+Enter runs. Esc then Tab leaves the editor."
            : "Write one query that only reads data. It runs on the tables above with the test data below. Ctrl+Enter runs. Esc then Tab leaves the editor."
          : isRest
            ? "Call the sandbox API with fetch (JavaScript) or requests (Python), then print your answer. The API data below decides what the API returns. Ctrl+Enter runs. Esc then Tab leaves the editor."
            : "Read from standard input, print to standard output. Ctrl+Enter runs. Esc then Tab leaves the editor. Java and C++ run locally; their reference solutions unlock after a submission."}
      </p>

      <label className="workspace-field mt-4" htmlFor={`${id}-input`}>
        <span>{isSql ? "Test data (SQL)" : isRest ? "API data (JSON)" : "Custom input"}</span>
      </label>
      <textarea id={`${id}-input`} className="textarea code-input" rows={isRest ? 8 : 4} value={input} spellCheck={false} onChange={(e) => setInput(e.target.value)} />

      <div className="workspace-actions">
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void runCustom()}>
          <Play size={16} aria-hidden /> Run
        </button>
        <button type="button" className="btn btn-dark" disabled={busy} onClick={() => void submit()}>
          <Send size={16} aria-hidden /> Submit
        </button>
        {s?.mode === "guest" ? (
          <span className="text-muted text-sm">
            Saved on this device. <Link href={`/signin?next=/learn/${problem.track}/${problem.level}/problems/${problem.slug}`}>Sign in</Link> to keep it.
          </span>
        ) : null}
      </div>

      <div aria-live="polite">
        <RunPanel state={runState} problem={problem} />
        <SubmitPanel state={submitState} problem={problem} />
      </div>

      {problem.kind === "code" ? (
        <section className="workspace-section" aria-labelledby={`${id}-local`}>
          <h3 id={`${id}-local`} className="workspace-heading">
            <Download size={17} aria-hidden /> Java or C++ on your computer
          </h3>
          <ol className="local-steps text-sm">
            <li>
              <a href={`/api/tracks/${encodeURIComponent(problem.track)}/${problem.level}/problems/${encodeURIComponent(problem.slug)}/local-runner.zip`} download>
                Download the local runner
              </a>
              : every test input, the examples&apos; outputs, and a starting <code>Main.java</code> and <code>solution.cpp</code>.
            </li>
            <li>
              Write your solution, then run <code>bash run.sh java</code> or <code>bash run.sh cpp</code>. It needs bash and perl, which macOS and Linux have. On Windows, use Git Bash.
            </li>
            <li>Paste the line it prints, starting with <code>DEVSHASTRA1:</code>, below.</li>
          </ol>
          <label className="workspace-field mt-2" htmlFor={`${id}-local-line`}>
            <span>Result line</span>
          </label>
          <textarea
            id={`${id}-local-line`}
            className="textarea code-input"
            rows={3}
            value={localLine}
            spellCheck={false}
            aria-invalid={localError ? true : undefined}
            aria-describedby={localError ? `${id}-local-error` : undefined}
            onChange={(e) => setLocalLine(e.target.value)}
          />
          {localError ? (
            <p id={`${id}-local-error`} className="verdict-bad text-sm mt-2" role="alert">
              {localError}
            </p>
          ) : null}
          <div className="workspace-actions">
            <button type="button" className="btn btn-dark" disabled={localState.phase === "running" || !localLine.trim()} onClick={() => void submitLocal()}>
              <Send size={16} aria-hidden /> Submit local run
            </button>
          </div>
          <div aria-live="polite">
            <SubmitPanel state={localState} problem={problem} />
          </div>
        </section>
      ) : null}

      <section className="workspace-section" aria-labelledby={`${id}-hints`}>
        <h3 id={`${id}-hints`} className="workspace-heading">
          <Lightbulb size={17} aria-hidden /> Hints
        </h3>
        {shownHints > 0 ? (
          <ol className="hint-list">
            {hints.slice(0, shownHints).map((h, i) => (
              <li key={i} className="prose-ds">
                {h}
              </li>
            ))}
          </ol>
        ) : null}
        {shownHints < hints.length ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => openHint(shownHints + 1)}>
            Show hint {shownHints + 1} of {hints.length}
          </button>
        ) : null}
      </section>

      <section className="workspace-section" aria-labelledby={`${id}-solutions`}>
        <h3 id={`${id}-solutions`} className="workspace-heading">
          <Unlock size={17} aria-hidden /> Solution
        </h3>
        {!unlocked ? (
          <p className="text-muted text-sm">Submit once to unlock the approach and reference solutions.</p>
        ) : solutions ? (
          <>
            <div className="prose-ds">{approach}</div>
            <p className="text-sm mt-2">
              <strong>Time:</strong> {problem.complexity.time}. <strong>Space:</strong> {problem.complexity.space}.
            </p>
            <div className="solution-tabs" role="group" aria-label="Solution language">
              {SOLUTION_LANGS.filter(([k]) => solutions[k]).map(([k, label]) => (
                <button key={k} type="button" className="btn btn-ghost btn-sm" aria-pressed={solutionLang === k} onClick={() => setSolutionLang(k)}>
                  {label}
                </button>
              ))}
            </div>
            <div className="code-block">
              <pre tabIndex={0} aria-label={`Reference solution in ${SOLUTION_LANGS.find(([k]) => k === solutionLang)?.[1]}`}>
                <code>{solutions[solutionLang]}</code>
              </pre>
            </div>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void showSolutions()}>
              Show the solution
            </button>
            {solutionError ? <p className="text-sm verdict-bad mt-2">{solutionError}</p> : null}
          </>
        )}
      </section>
    </section>
  );
}

function ErrorNote({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="run-note">
      <p className="verdict-bad">{message}</p>
      <button type="button" className="btn btn-secondary btn-sm mt-2" onClick={retry}>
        <RefreshCw size={15} aria-hidden /> Try again
      </button>
    </div>
  );
}

function RunPanel({ state, problem }: { state: RunState; problem: Problem }) {
  if (state.phase === "idle") return null;
  if (state.phase === "running") return <p className="run-note">{state.note}</p>;
  if (state.phase === "error") return <ErrorNote message={state.message} retry={state.retry} />;
  const { outcome, example } = state;
  return (
    <div className="run-panel">
      <p className="run-summary">
        <span className={outcome.status === "ok" ? "verdict-ok" : "verdict-bad"}>{STATUS_LABEL[outcome.status]}</span>
        <span className="text-muted"> in {outcome.timeMs} ms</span>
        {example ? (
          <span className={example.ok ? "verdict-ok" : "verdict-bad"}>
            {" "}
            · {example.ok ? "matches" : "does not match"} the expected output of the example
          </span>
        ) : null}
      </p>
      <p className="run-label">{outcome.table ? "Result" : "Output"}</p>
      {outcome.table ? (
        <SqlResultTable
          columns={outcome.table.columns}
          rows={outcome.table.rows}
          total={outcome.table.total}
          label={problem.sql?.mode === "script" ? "Result of the check query" : "Result of your query"}
        />
      ) : (
        <pre className="run-output" tabIndex={0}>
          {outcome.stdout || <span className="text-muted">(no output)</span>}
        </pre>
      )}
      {outcome.stderr ? (
        <>
          <p className="run-label">Errors</p>
          <pre className="run-output run-error" tabIndex={0}>
            {outcome.stderr}
          </pre>
        </>
      ) : null}
    </div>
  );
}

function SubmitPanel({ state, problem }: { state: SubmitState; problem: Problem }) {
  if (state.phase === "idle") return null;
  if (state.phase === "running") return <p className="run-note">{state.note}</p>;
  if (state.phase === "error") return <ErrorNote message={state.message} retry={state.retry} />;
  const { result, outputs, error, stoppedAfterTle } = state;
  const firstBad = result.tests.find((t) => t.verdict !== "accepted");
  const accepted = result.verdict === "accepted";
  const failedExamples = result.tests.filter((t) => t.example && t.verdict === "wrong_answer");
  return (
    <div className={`submit-panel ${accepted ? "ok" : "bad"}`}>
      <p className="submit-title">
        {accepted
          ? `Accepted: all ${result.total} tests passed${result.timeMs !== null ? `, slowest ${result.timeMs} ms` : ""}.`
          : `${VERDICT_LABEL[result.verdict]}${firstBad ? ` on test ${firstBad.no}` : ""}: ${result.passed} of ${result.total} tests passed.`}
      </p>
      {stoppedAfterTle ? <p className="text-sm">Stopped after two tests ran out of time. Make the solution faster, then submit again.</p> : null}
      {error ? (
        <>
          <p className="run-label">
            {VERDICT_LABEL[result.tests.find((t) => t.no === error.test)?.verdict ?? "runtime_error"]} on test {error.test}
          </p>
          <pre className="run-output run-error" tabIndex={0}>
            {error.text}
          </pre>
        </>
      ) : null}
      {failedExamples.map((t) => {
        const ex = problem.examples.find((e) => e.test === t.no);
        if (!ex || !(t.no in outputs)) return null; // a local run sends hashes only
        return (
          <div key={t.no} className="example-diff">
            <p className="run-label">Example (test {t.no}): expected</p>
            {problem.sql ? (
              <SqlResultTable columns={problem.sql.columns} rows={parseResultText(ex.output)} label={`Expected result of test ${t.no}`} />
            ) : (
              <pre className="run-output" tabIndex={0}>
                {ex.output}
              </pre>
            )}
            <p className="run-label">Your output</p>
            {problem.sql ? (
              <SqlResultTable columns={problem.sql.columns} rows={parseResultText(outputs[t.no] ?? "")} label={`Your result on test ${t.no}`} />
            ) : (
              <pre className="run-output" tabIndex={0}>
                {outputs[t.no] || "(no output)"}
              </pre>
            )}
          </div>
        );
      })}
      <table className="verdict-table">
        <caption className="sr-only">Result of each test</caption>
        <thead>
          <tr>
            <th scope="col">Test</th>
            <th scope="col">Result</th>
            <th scope="col">Time</th>
          </tr>
        </thead>
        <tbody>
          {result.tests.map((t) => (
            <tr key={t.no}>
              <td>
                {t.no}
                {t.example ? <span className="text-muted"> (example)</span> : null}
              </td>
              <td className={t.verdict === "accepted" ? "verdict-ok" : t.verdict === "not_run" ? "text-muted" : "verdict-bad"}>{VERDICT_LABEL[t.verdict]}</td>
              <td className="text-muted">{t.timeMs === null ? "–" : `${t.timeMs} ms`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!accepted ? <p className="text-sm text-muted">Hidden tests show only their result. Examples show the expected output.</p> : null}
    </div>
  );
}
