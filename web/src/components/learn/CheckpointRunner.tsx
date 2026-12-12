"use client";

import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { submitCheckpoint, useLearn } from "@/lib/learn/store";
import type { Answer, CheckpointQuestion, CheckpointResult, CheckpointView } from "@/lib/learn/types";

import { FillText } from "./PracticeRunner";

export type RenderedQuestion = { prompt: ReactNode; code: ReactNode; options: ReactNode[] };

const TYPE_LABEL: Record<CheckpointQuestion["type"], string> = {
  mcq: "Choose one",
  multi_select: "Choose all that apply",
  output_prediction: "Predict the output",
  fill_blank: "Fill in the blanks",
};

type Draft = { choice?: number; choices?: number[]; text?: string; blanks?: string[] };

function toAnswer(q: CheckpointQuestion, d: Draft | undefined): Answer | null {
  if (!d) return null;
  switch (q.type) {
    case "mcq":
      return d.choice === undefined ? null : { choice: d.choice };
    case "multi_select":
      return d.choices && d.choices.length > 0 ? { choices: d.choices } : null;
    case "output_prediction":
      return d.text && d.text.trim() ? { text: d.text } : null;
    case "fill_blank":
      return d.blanks && d.blanks.some((b) => b.trim()) ? { blanks: d.blanks.map((b) => b ?? "") } : null;
  }
}

/** Wall-clock time, read only from event handlers and effects. */
const wallClock = () => Date.now();

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/**
 * A checkpoint: every question on one page, graded together on the server. The page shows the score and how
 * each topic went, but not the answers, so a retake still measures what the learner knows.
 */
export function CheckpointRunner({
  view,
  rendered,
  levelHref,
  nextLevelHref,
}: {
  view: CheckpointView;
  rendered: Record<string, RenderedQuestion>;
  levelHref: string;
  nextLevelHref: string | null;
}) {
  const s = useLearn();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<{ result: CheckpointResult; skipped: boolean } | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (startedAt === null || outcome) return;
    const t = setInterval(() => setNow(wallClock()), 1000);
    return () => clearInterval(t);
  }, [startedAt, outcome]);

  useEffect(() => {
    if (outcome) resultRef.current?.focus();
  }, [outcome]);

  const set = (id: string, d: Draft) => {
    if (startedAt === null) {
      const t = wallClock();
      setStartedAt(t);
      setNow(t);
    }
    setConfirming(false);
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...d } }));
  };

  const answers: Record<string, Answer> = {};
  for (const q of view.questions) {
    const a = toAnswer(q, drafts[q.id]);
    if (a) answers[q.id] = q.type === "fill_blank" ? { blanks: Array.from({ length: q.blanks ?? 0 }, (_, i) => drafts[q.id]?.blanks?.[i] ?? "") } : a;
  }
  const unanswered = view.questions.length - Object.keys(answers).length;
  const elapsed = startedAt === null ? 0 : Math.max(0, now - startedAt);

  async function submit() {
    if (unanswered > 0 && !confirming) {
      setConfirming(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setOutcome(await submitCheckpoint(view, answers, startedAt === null ? 0 : wallClock() - startedAt));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not grade the checkpoint.");
    } finally {
      setBusy(false);
    }
  }

  if (outcome) {
    const { result, skipped } = outcome;
    const weak = result.topics.filter((t) => t.correct < t.total);
    return (
      <div className="practice">
        <div className={`practice-card checkpoint-result ${result.passed ? "right" : "wrong"}`} tabIndex={-1} ref={resultRef} aria-live="polite">
          <p className={`feedback-title ${result.passed ? "pass" : "fail"}`}>
            {result.passed ? <CheckCircle2 size={20} aria-hidden /> : <XCircle size={20} aria-hidden />}
            {result.passed ? "Passed" : "Not passed yet"}
          </p>
          <p className="score-big mt-2">{result.score}%</p>
          <p className="text-sm text-muted">
            {result.correct} of {result.total} right. Pass mark {result.passMark}%.
          </p>
          <p className="mt-2 text-sm">
            {result.passed
              ? s?.mode === "signed-in"
                ? skipped
                  ? "You tested out: the levels up to the next one are open on your account."
                  : "The next level is open on your account."
                : "Saved on this device. Sign in to keep it; the next level opens on your account when you do."
              : "Answers are not shown, so a retake still measures what you know. Review the weak topics, then try again."}
          </p>
          <table className="topic-table mt-3">
            <caption className="sr-only">Score by topic</caption>
            <thead>
              <tr>
                <th scope="col">Topic</th>
                <th scope="col">Right</th>
              </tr>
            </thead>
            <tbody>
              {result.topics.map((t) => (
                <tr key={t.topic} className={t.correct < t.total ? "weak" : ""}>
                  <td>{t.topic}</td>
                  <td>
                    {t.correct} / {t.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {weak.length > 0 ? <p className="mt-2 text-sm text-muted">Weak topics: {weak.map((t) => t.topic).join(", ")}.</p> : null}
          <div className="practice-nav">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setOutcome(null);
                setDrafts({});
                setStartedAt(null);
                setConfirming(false);
              }}
            >
              <RotateCcw size={16} aria-hidden /> Take it again
            </button>
            <div className="flex flex-wrap gap-2">
              <Link href={levelHref} className="btn btn-secondary">
                Back to the level
              </Link>
              {result.passed && nextLevelHref ? (
                <Link href={nextLevelHref} className="btn btn-dark">
                  Next level
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      className="practice checkpoint"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void submit();
      }}
    >
      <div className="practice-progress checkpoint-bar">
        <span>
          {view.questions.length - unanswered} of {view.questions.length} answered
        </span>
        <span>
          <span className="sr-only">Time taken: </span>
          <span aria-hidden>⏱ </span>
          {clock(elapsed)} <span className="text-muted">/ about {view.minutes} min</span>
        </span>
      </div>
      <ol className="checkpoint-list">
        {view.questions.map((q, n) => {
          const r = rendered[q.id];
          const d = drafts[q.id];
          const name = `cp-${q.id}`;
          return (
            <li key={q.id} className="practice-card">
              <fieldset>
                <legend className="practice-type">
                  Question {n + 1} · {TYPE_LABEL[q.type]}
                </legend>
                {q.type === "fill_blank" ? (
                  <FillText
                    prompt={q.prompt}
                    values={Array.from({ length: q.blanks ?? 0 }, (_, i) => d?.blanks?.[i] ?? "")}
                    onChange={(blanks) => set(q.id, { blanks })}
                    disabled={false}
                  />
                ) : (
                  <div className="practice-prompt prose-ds">{r.prompt}</div>
                )}
                {r.code ? <div className="prose-ds mt-3">{r.code}</div> : null}
                {q.type === "mcq" || q.type === "multi_select" ? (
                  <div className="options">
                    {(q.options ?? []).map((_, i) => {
                      const picked = q.type === "mcq" ? d?.choice === i : (d?.choices ?? []).includes(i);
                      return (
                        <label key={i} className="option">
                          <input
                            type={q.type === "mcq" ? "radio" : "checkbox"}
                            name={name}
                            checked={picked}
                            onChange={() =>
                              q.type === "mcq"
                                ? set(q.id, { choice: i })
                                : set(q.id, { choices: picked ? (d?.choices ?? []).filter((x) => x !== i) : [...(d?.choices ?? []), i] })
                            }
                          />
                          <span className="option-key" aria-hidden>
                            {String.fromCharCode(65 + i)}
                          </span>
                          <span className="min-w-0 [&_p]:m-0">{r.options[i]}</span>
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
                      value={d?.text ?? ""}
                      onChange={(e) => set(q.id, { text: e.target.value })}
                      spellCheck={false}
                      autoCapitalize="off"
                      autoCorrect="off"
                      placeholder="Type what the program prints, line by line"
                    />
                  </label>
                ) : null}
              </fieldset>
            </li>
          );
        })}
      </ol>
      {confirming ? (
        <p className="form-error" role="alert">
          {unanswered === 1 ? "1 question is" : `${unanswered} questions are`} unanswered and will count as wrong. Press Submit again to submit anyway.
        </p>
      ) : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="practice-nav">
        <span className="text-sm text-muted">Pass mark {view.passMark}%. Graded on the server.</span>
        <button type="submit" className="btn btn-dark" disabled={busy}>
          {busy ? "Grading…" : "Submit checkpoint"}
        </button>
      </div>
    </form>
  );
}
