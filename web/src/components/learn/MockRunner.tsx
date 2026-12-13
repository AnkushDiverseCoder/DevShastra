"use client";

import { Bookmark, ChevronLeft, ChevronRight, Eraser, Flag, Play, Timer } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { checkProblem, startAttempt, submitMock } from "@/lib/learn/mock-client";
import {
  advance,
  buildSubmission,
  clock,
  clockOf,
  entries as entriesOf,
  entryId,
  finishSection,
  firstEntry,
  marksText,
  readRun,
  toAnswer,
  writeRun,
  type Draft,
  type Entry,
  type MockQuestion,
  type MockReview,
  type MockView,
  type RunSave,
} from "@/lib/learn/mocks";
import { LANGS, type Lang } from "@/lib/learn/run/protocol";
import { runAllTests } from "@/lib/learn/run/run-tests";
import { useLearn } from "@/lib/learn/store";
import type { Problem } from "@/lib/learn/types";

import { CodeEditor } from "./CodeEditor";
import { MiniMarkdown } from "./MiniMarkdown";
import { MockReviewView } from "./MockReview";
import { FillText } from "./PracticeRunner";
import { starterFor } from "./ProblemWorkspace";

/** Wall-clock time, read only from event handlers and effects. */
const wallClock = () => Date.now();

const TYPE_LABEL: Record<MockQuestion["type"], string> = {
  mcq: "Choose one",
  multi_select: "Choose all that apply",
  output_prediction: "Predict the output",
  fill_blank: "Fill in the blanks",
};

const fence = (code: string, lang = "text") => "```" + lang + "\n" + code.replace(/\n+$/, "") + "\n```";
const noSubscribe = () => () => undefined;

type Phase = { name: "intro" } | { name: "running" } | { name: "submitting" } | { name: "done"; review: MockReview; href: string } | { name: "error"; message: string };

/**
 * A timed mock, one question at a time with a palette. Timed sections open one after another and close when
 * their time is up; an untimed mock has one clock and free navigation. At zero the mock submits itself.
 * Every change is saved on this device, so a reload carries on with the same clock.
 */
export function MockRunner({ view }: { view: MockView }) {
  const learn = useLearn();
  const list = useMemo(() => entriesOf(view), [view]);
  const runKey = `devshastra:mock-run:${view.slug}`;
  const hasSaved = useSyncExternalStore(
    noSubscribe,
    () => {
      try {
        return window.localStorage.getItem(runKey) !== null;
      } catch {
        return false;
      }
    },
    () => false,
  );
  const [phase, setPhase] = useState<Phase>({ name: "intro" });
  const [save, setSave] = useState<RunSave | null>(null);
  const [now, setNow] = useState(0);
  const [shownAt, setShownAt] = useState(0);
  const [confirm, setConfirm] = useState<"submit" | "section" | null>(null);
  const finishRef = useRef<HTMLButtonElement>(null);
  // Closing the confirm puts the finish button back, so focus goes back to it.
  const cancelConfirm = () => {
    setConfirm(null);
    requestAnimationFrame(() => finishRef.current?.focus());
  };
  const [announce, setAnnounce] = useState("");
  const saveRef = useRef<RunSave | null>(null);
  const shownRef = useRef(0);
  const submitting = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = useId();

  const commit = useCallback(
    (next: RunSave | null) => {
      saveRef.current = next;
      setSave(next);
      writeRun(next, view.slug);
    },
    [view.slug],
  );

  /** Adds the time since the current entry was shown to that entry. */
  const account = useCallback(
    (s: RunSave, at: number): RunSave => {
      const e = list[s.current];
      if (!e) return s;
      const key = entryId(e);
      const spent = Math.max(0, at - shownRef.current);
      shownRef.current = at;
      setShownAt(at);
      return { ...s, timesMs: { ...s.timesMs, [key]: (s.timesMs[key] ?? 0) + spent } };
    },
    [list],
  );

  const submit = useCallback(
    async (auto: boolean) => {
      const s0 = saveRef.current;
      if (!s0 || submitting.current) return;
      submitting.current = true;
      const at = wallClock();
      let s = account(s0, at);
      if (view.timed && (s.sectionMs[s.section] ?? 0) === 0) s = finishSection(view, s, at).save;
      commit(s);
      setConfirm(null);
      setPhase({ name: "submitting" });
      try {
        const out = await submitMock(view.slug, s.attemptId, buildSubmission(view, s, at, auto));
        commit(null);
        setPhase({ name: "done", review: out.review, href: out.href });
      } catch (e) {
        setPhase({ name: "error", message: e instanceof Error ? e.message : "Could not submit the mock." });
      } finally {
        submitting.current = false;
      }
    },
    [account, commit, view],
  );

  // The clock: closes sections and submits when time is up.
  useEffect(() => {
    if (phase.name !== "running") return;
    let last = wallClock();
    let ticks = 0;
    const tick = () => {
      const s = saveRef.current;
      if (!s) return;
      const t = wallClock();
      setNow(t);
      const before = clockOf(view, s, last).leftMs;
      last = t;
      const { save: next, finished } = advance(view, s, t);
      if (finished) {
        setAnnounce("Time is up. Submitting your answers.");
        void submit(true);
        return;
      }
      if (next.section !== s.section) {
        const moved = account(s, t);
        const key = entryId(list[next.current]);
        commit({ ...next, timesMs: moved.timesMs, visited: next.visited.includes(key) ? next.visited : [...next.visited, key] });
        setAnnounce(`Time is up for ${view.sections[s.section].title}. ${view.sections[next.section].title} is open.`);
        return;
      }
      // Save the time on the current question now and then, so a reload loses at most a few seconds.
      if (++ticks % 5 === 0) commit(account(next, t));
      const left = clockOf(view, next, t).leftMs;
      for (const mark of [300_000, 60_000]) {
        if (before > mark && left <= mark) setAnnounce(`${mark / 60_000} minute${mark > 60_000 ? "s" : ""} left${view.timed ? " in this section" : ""}.`);
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [phase.name, view, list, account, commit, submit]);

  const currentIndex = save?.current ?? -1;
  useEffect(() => {
    if (phase.name === "running" || phase.name === "done") headingRef.current?.focus();
  }, [phase.name, currentIndex]);

  async function begin(resume: boolean) {
    const t = wallClock();
    const old = resume ? readRun(view.slug) : null;
    if (old) {
      shownRef.current = t;
      setShownAt(t);
      const { save: next, finished } = advance(view, old, t);
      commit(next);
      setNow(t);
      setPhase({ name: "running" });
      if (finished) void submit(true);
      return;
    }
    let attemptId: number | null = null;
    if (learn?.mode === "signed-in") {
      try {
        attemptId = (await startAttempt(view.slug)).attemptId;
      } catch (e) {
        setPhase({ name: "error", message: e instanceof Error ? e.message : "Could not start the mock." });
        return;
      }
    }
    const fresh: RunSave = {
      v: 1,
      slug: view.slug,
      attemptId,
      startedAt: t,
      section: 0,
      sectionStartedAt: t,
      sectionMs: view.sections.map(() => 0),
      drafts: {},
      timesMs: {},
      marked: [],
      visited: list[0] ? [entryId(list[0])] : [],
      current: 0,
      problems: {},
    };
    shownRef.current = t;
    setShownAt(t);
    commit(fresh);
    setNow(t);
    setPhase({ name: "running" });
  }

  function go(index: number) {
    const s = saveRef.current;
    if (!s || index < 0 || index >= list.length) return;
    if (view.timed && list[index].section !== s.section) return;
    const next = account(s, wallClock());
    const key = entryId(list[index]);
    commit({ ...next, current: index, visited: next.visited.includes(key) ? next.visited : [...next.visited, key] });
    setConfirm(null);
  }

  function setDraft(qid: string, d: Draft | null) {
    const s = saveRef.current;
    if (!s) return;
    const drafts = { ...s.drafts };
    if (d) drafts[qid] = { ...drafts[qid], ...d };
    else delete drafts[qid];
    commit({ ...s, drafts });
  }

  function toggleMark(key: string) {
    const s = saveRef.current;
    if (!s) return;
    commit({ ...s, marked: s.marked.includes(key) ? s.marked.filter((k) => k !== key) : [...s.marked, key] });
  }

  function closeSection() {
    const s = saveRef.current;
    if (!s) return;
    const t = wallClock();
    const { save: next, finished } = finishSection(view, account(s, t), t);
    if (finished) {
      commit(next);
      void submit(false);
      return;
    }
    const key = entryId(list[next.current]);
    commit({ ...next, visited: next.visited.includes(key) ? next.visited : [...next.visited, key] });
    setConfirm(null);
    setAnnounce(`${view.sections[next.section].title} is open.`);
  }

  // ---- Views ----

  if (phase.name === "done") {
    return <MockReviewView review={phase.review} href={phase.href} headingRef={headingRef} justSubmitted />;
  }

  if (phase.name === "intro" || (phase.name === "error" && !save)) {
    return (
      <div className="practice">
        <div className="practice-card">
          <h2 className="text-lg font-semibold">Before you start</h2>
          <ul className="mock-rules mt-3">
            <li>
              {view.timed
                ? `${view.sections.length} sections, each with its own timer. A section closes when its time is up, and you cannot go back to it.`
                : `One timer of ${view.minutes} minutes. You can move between all questions.`}
            </li>
            <li>
              {view.negative > 0
                ? `A wrong answer loses ${marksText(view.negative)} of the question's marks. A blank answer loses nothing.`
                : "There is no negative marking."}
            </li>
            <li>The mock submits itself when the time is up. Your answers are saved on this device as you go.</li>
            {list.some((e) => e.kind === "p") ? <li>Coding and SQL problems run in your browser. They earn marks for each test passed.</li> : null}
          </ul>
          <table className="topic-table mt-3">
            <caption className="sr-only">Sections</caption>
            <thead>
              <tr>
                <th scope="col">Section</th>
                <th scope="col">Questions</th>
                <th scope="col">Marks</th>
                <th scope="col">Time</th>
              </tr>
            </thead>
            <tbody>
              {view.sections.map((s) => (
                <tr key={s.title}>
                  <td>{s.title}</td>
                  <td>
                    {s.questions.length}
                    {s.problems.length ? ` + ${s.problems.length} problem${s.problems.length > 1 ? "s" : ""}` : ""}
                  </td>
                  <td>{marksText(s.questions.length * s.questionMarks + s.problems.length * s.problemMarks)}</td>
                  <td>{s.minutes ? `${s.minutes} min` : "shared"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {phase.name === "error" ? (
            <p className="form-error" role="alert">
              {phase.message}
            </p>
          ) : null}
          <p className="mt-3 text-sm text-muted">
            {learn?.mode === "signed-in" ? "Your result is saved on your account." : "As a guest, your result is kept on this device."}
          </p>
          <div className="practice-nav">
            {hasSaved ? (
              <button type="button" className="btn btn-secondary" onClick={() => void begin(false)}>
                Start over
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="btn btn-dark" onClick={() => void begin(hasSaved)} disabled={learn?.mode === "loading" || !learn}>
              <Play size={16} aria-hidden /> {hasSaved ? "Resume the mock" : `Start · ${view.minutes} min`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!save) return null;
  const current = list[save.current] ?? list[0];
  const c = clockOf(view, save, now);
  const section = view.sections[current.section];
  const currentKey = entryId(current);
  const spentHere = (save.timesMs[currentKey] ?? 0) + Math.max(0, now - shownAt);
  const sectionEntries = list.filter((e) => e.section === save.section);
  const lastInScope = view.timed ? list.indexOf(sectionEntries[sectionEntries.length - 1]) : list.length - 1;
  const firstInScope = view.timed ? firstEntry(view, save.section) : 0;
  const answered = (e: Entry) => (e.kind === "q" ? toAnswer(e.q, save.drafts[e.q.id]) !== null : (save.problems[e.p.key]?.results.length ?? 0) > 0);
  const unanswered = (view.timed ? sectionEntries : list).filter((e) => !answered(e)).length;
  const lowTime = c.leftMs <= 60_000;

  return (
    <div className="mock">
      <div className={`mock-bar ${lowTime ? "is-low" : ""}`}>
        <div className="min-w-0">
          <p className="mock-bar-title">{view.title}</p>
          <p className="text-sm text-muted">
            {view.timed ? `Section ${save.section + 1} of ${view.sections.length} · ` : ""}
            {view.sections[save.section]?.title && view.timed ? view.sections[save.section].title : `${list.filter(answered).length} of ${list.length} answered`}
          </p>
        </div>
        <div className="mock-clocks">
          <span className="mock-clock" role="timer" aria-live="off">
            <Timer size={16} aria-hidden />
            <span className="sr-only">{view.timed ? "Time left in this section:" : "Time left:"}</span> {clock(c.leftMs)}
          </span>
          {view.timed && view.sections.length > 1 ? (
            <span className="text-sm text-muted">
              <span className="sr-only">Time left in the mock:</span>
              <span aria-hidden>Total </span>
              {clock(c.totalLeftMs)}
            </span>
          ) : null}
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      <div className="mock-layout">
        <section className="practice-card mock-question" aria-labelledby={`${id}-q`}>
          <h2 id={`${id}-q`} className="practice-type" tabIndex={-1} ref={headingRef}>
            {current.kind === "q" ? `Question ${current.no} · ${TYPE_LABEL[current.q.type]}` : `Problem ${current.no} · ${current.p.title}`}
          </h2>
          <p className="mock-meta">
            <span>{section.title}</span>
            {current.kind === "q" ? (
              <span>
                +{marksText(section.questionMarks)}
                {view.negative > 0 ? ` / −${marksText(section.questionMarks * view.negative)}` : ""}
              </span>
            ) : (
              <span>up to {marksText(section.problemMarks)} marks</span>
            )}
            {current.kind === "q" ? (
              <span className={spentHere > section.targetSeconds * 1000 ? "pace-slow" : "pace-ok"}>
                {clock(spentHere)} <span className="text-muted">/ target {section.targetSeconds} s</span>
              </span>
            ) : null}
          </p>

          {current.kind === "q" ? (
            <QuestionInput q={current.q} draft={save.drafts[current.q.id]} onChange={(d) => setDraft(current.q.id, d)} />
          ) : (
            <MockProblem
              key={current.p.key}
              slug={view.slug}
              problem={current.p}
              run={save.problems[current.p.key]}
              onRun={(r) => {
                const s = saveRef.current;
                if (s) commit({ ...s, problems: { ...s.problems, [current.p.key]: r } });
              }}
            />
          )}

          <div className="mock-actions">
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-secondary" onClick={() => toggleMark(currentKey)} aria-pressed={save.marked.includes(currentKey)}>
                <Bookmark size={16} aria-hidden /> {save.marked.includes(currentKey) ? "Marked for review" : "Mark for review"}
              </button>
              {current.kind === "q" ? (
                <button type="button" className="btn btn-secondary" onClick={() => setDraft(current.q.id, null)} disabled={!answered(current)}>
                  <Eraser size={16} aria-hidden /> Clear answer
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-secondary" onClick={() => go(save.current - 1)} disabled={save.current <= firstInScope}>
                <ChevronLeft size={16} aria-hidden /> Previous
              </button>
              <button type="button" className="btn btn-dark" onClick={() => go(save.current + 1)} disabled={save.current >= lastInScope}>
                Next <ChevronRight size={16} aria-hidden />
              </button>
            </div>
          </div>
        </section>

        <aside className="mock-side" aria-label="Question palette">
          {view.sections.map((s, si) => {
            const open = !view.timed || si === save.section;
            return (
              <div key={s.title + si} className="palette-group">
                <p className="palette-title">
                  {s.title}
                  {view.timed && si < save.section ? <span className="text-muted"> · closed</span> : null}
                  {view.timed && si > save.section ? <span className="text-muted"> · not open yet</span> : null}
                </p>
                <ol className="palette">
                  {list
                    .map((e, i) => ({ e, i }))
                    .filter(({ e }) => e.section === si)
                    .map(({ e, i }) => {
                      const key = entryId(e);
                      const isAnswered = answered(e);
                      const isMarked = save.marked.includes(key);
                      const seen = save.visited.includes(key);
                      const state = isAnswered ? "answered" : seen ? "seen" : "new";
                      const label = `${e.kind === "q" ? "Question" : "Problem"} ${e.no}, ${isAnswered ? "answered" : seen ? "not answered" : "not visited"}${isMarked ? ", marked for review" : ""}`;
                      return (
                        <li key={key}>
                          <button
                            type="button"
                            className={`palette-btn is-${state} ${isMarked ? "is-marked" : ""}`}
                            aria-label={label}
                            aria-current={i === save.current ? "step" : undefined}
                            disabled={!open}
                            onClick={() => go(i)}
                          >
                            {e.kind === "p" ? `P${e.no}` : e.no}
                          </button>
                        </li>
                      );
                    })}
                </ol>
              </div>
            );
          })}
          <ul className="palette-legend text-sm text-muted">
            <li>
              <span className="palette-swatch is-answered" aria-hidden /> Answered
            </li>
            <li>
              <span className="palette-swatch is-seen" aria-hidden /> Seen, not answered
            </li>
            <li>
              <span className="palette-swatch is-new" aria-hidden /> Not visited
            </li>
            <li>
              <span className="palette-swatch is-marked" aria-hidden /> Marked for review
            </li>
          </ul>
          {confirm ? (
            <div
              className="mock-confirm"
              role="alertdialog"
              aria-labelledby={`${id}-confirm`}
              onKeyDown={(e) => {
                if (e.key === "Escape") cancelConfirm();
              }}
            >
              <p id={`${id}-confirm`} className="text-sm">
                {confirm === "section"
                  ? `Close ${section.title}? ${unanswered ? `${unanswered} unanswered. ` : ""}You cannot come back to it.`
                  : `Submit the mock? ${unanswered ? `${unanswered} unanswered (no marks lost for those).` : "Every question has an answer."}`}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="btn btn-secondary" onClick={cancelConfirm}>
                  Keep going
                </button>
                <button
                  type="button"
                  className="btn btn-dark"
                  autoFocus
                  onClick={() => (confirm === "section" ? closeSection() : void submit(false))}
                  disabled={phase.name === "submitting"}
                >
                  {confirm === "section" ? "Close section" : "Submit"}
                </button>
              </div>
            </div>
          ) : (
            <button
              ref={finishRef}
              type="button"
              className="btn btn-dark w-full"
              disabled={phase.name === "submitting"}
              onClick={() => setConfirm(view.timed && save.section < view.sections.length - 1 ? "section" : "submit")}
            >
              <Flag size={16} aria-hidden />
              {phase.name === "submitting" ? "Submitting…" : view.timed && save.section < view.sections.length - 1 ? "Finish this section" : "Submit the mock"}
            </button>
          )}
          {phase.name === "error" ? (
            <div className="form-error" role="alert">
              <p>{phase.message}</p>
              <button type="button" className="btn btn-secondary mt-2" onClick={() => void submit(false)}>
                Try again
              </button>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function QuestionInput({ q, draft, onChange }: { q: MockQuestion; draft: Draft | undefined; onChange: (d: Draft) => void }) {
  const name = `mock-${q.id}`;
  return (
    <fieldset className="mock-fieldset">
      <legend className="sr-only">Your answer</legend>
      {q.type === "fill_blank" ? (
        <FillText prompt={q.prompt} values={Array.from({ length: q.blanks ?? 0 }, (_, i) => draft?.blanks?.[i] ?? "")} onChange={(blanks) => onChange({ blanks })} disabled={false} />
      ) : (
        <div className="practice-prompt prose-ds">
          <MiniMarkdown text={q.prompt} />
        </div>
      )}
      {q.code ? (
        <div className="prose-ds mt-3">
          <MiniMarkdown text={fence(q.code, q.codeLang)} />
        </div>
      ) : null}
      {q.type === "mcq" || q.type === "multi_select" ? (
        <div className="options">
          {(q.options ?? []).map((o, i) => {
            const picked = q.type === "mcq" ? draft?.choice === i : (draft?.choices ?? []).includes(i);
            return (
              <label key={i} className="option">
                <input
                  type={q.type === "mcq" ? "radio" : "checkbox"}
                  name={name}
                  checked={picked}
                  onChange={() =>
                    q.type === "mcq"
                      ? onChange({ choice: i })
                      : onChange({ choices: picked ? (draft?.choices ?? []).filter((x) => x !== i) : [...(draft?.choices ?? []), i] })
                  }
                />
                <span className="option-key" aria-hidden>
                  {String.fromCharCode(65 + i)}
                </span>
                <span className="min-w-0 [&_p]:m-0">
                  <MiniMarkdown text={o} />
                </span>
              </label>
            );
          })}
        </div>
      ) : null}
      {q.type === "output_prediction" ? (
        <label className="field answer-box">
          <span className="field-label">Exact output</span>
          <textarea
            className="textarea"
            value={draft?.text ?? ""}
            onChange={(e) => onChange({ text: e.target.value })}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            placeholder="Type what the program prints, line by line"
          />
        </label>
      ) : null}
    </fieldset>
  );
}

type Run = RunSave["problems"][string];

/** A coding or SQL problem inside a mock: write, run every test in the browser, see how many pass. */
function MockProblem({ slug, problem, run, onRun }: { slug: string; problem: Problem; run: Run | undefined; onRun: (r: Run) => void }) {
  const langs = LANGS.filter((l) => problem.languages.includes(l.id));
  const [lang, setLang] = useState<Lang>((run?.lang as Lang | undefined) ?? langs[0]?.id ?? "javascript");
  const code = useRef("");
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const draftKey = `devshastra:mock-code:${slug}:${problem.key}:${lang}`;

  async function runTests() {
    if (note) return;
    setError(null);
    try {
      const out = await runAllTests(problem, lang, code.current, setNote);
      setNote("Checking…");
      const r = await checkProblem(problem, out.reports);
      onRun({ lang, results: out.reports, passed: r.passed, total: r.total });
      if (out.error) setError(`Test ${out.error.test}: ${out.error.text.slice(0, 400)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not run the tests.");
    } finally {
      setNote(null);
    }
  }

  return (
    <div className="mt-3">
      <div className="prose-ds">
        <MiniMarkdown text={problem.statement} />
        {problem.inputFormat ? (
          <>
            <h3>Input</h3>
            <MiniMarkdown text={problem.inputFormat} />
          </>
        ) : null}
        {problem.outputFormat ? (
          <>
            <h3>Output</h3>
            <MiniMarkdown text={problem.outputFormat} />
          </>
        ) : null}
        {problem.examples.slice(0, 2).map((ex, n) => (
          <div key={ex.test}>
            <h3>Example {n + 1}</h3>
            <MiniMarkdown text={fence(ex.input, "text")} />
            <MiniMarkdown text={fence(ex.output, "text")} />
          </div>
        ))}
      </div>
      <div className="workspace-bar mt-3">
        {langs.length > 1 ? (
          <label className="workspace-field">
            <span>Language</span>
            <select className="select" value={lang} disabled={note !== null} onChange={(e) => setLang(e.target.value as Lang)}>
              {langs.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span className="text-sm">
            <strong>{langs[0]?.label}</strong>
          </span>
        )}
        <button type="button" className="btn btn-dark" onClick={() => void runTests()} disabled={note !== null}>
          <Play size={16} aria-hidden /> {note ? "Running…" : "Run all tests"}
        </button>
      </div>
      <p id={`${id}-label`} className="sr-only">
        Code editor
      </p>
      <CodeEditor
        lang={lang}
        docId={`${problem.key}:${lang}`}
        load={() => {
          try {
            return window.localStorage.getItem(draftKey) ?? starterFor(problem, lang);
          } catch {
            return starterFor(problem, lang);
          }
        }}
        onChange={(c) => {
          code.current = c;
          try {
            window.localStorage.setItem(draftKey, c);
          } catch {
            // ignore
          }
        }}
        onRun={() => void runTests()}
        labelledBy={`${id}-label`}
      />
      <p className="mt-2 text-sm" aria-live="polite">
        {note ??
          (run ? (
            <span className={run.passed === run.total ? "verdict-ok" : ""}>
              Last run: {run.passed} of {run.total} tests passed ({run.lang}).
            </span>
          ) : (
            <span className="text-muted">Run all tests to earn marks. The last run counts.</span>
          ))}
      </p>
      {error ? <pre className="run-output mt-2">{error}</pre> : null}
    </div>
  );
}
