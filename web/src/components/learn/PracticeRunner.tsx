"use client";

import { ArrowLeft, ArrowRight, CheckCircle2, ExternalLink, Eye, RotateCcw, XCircle } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { GRADES } from "@/lib/learn/srs";
import { recordAttempt, useLearn } from "@/lib/learn/store";
import type { Answer, PracticeItem } from "@/lib/learn/types";

export type RenderedItem = {
  prompt: ReactNode;
  code: ReactNode;
  explanation: ReactNode;
  back: ReactNode;
  options: ReactNode[];
};

type Result = { correct: boolean };

/** Outside components, so the React compiler does not treat reading the clock as impure render work. */
const wallClock = () => Date.now();

const TYPE_LABEL: Record<PracticeItem["type"], string> = {
  mcq: "Choose one",
  multi_select: "Choose all that apply",
  output_prediction: "Predict the output",
  fill_blank: "Fill in the blanks",
  flashcard: "Flashcard",
};

/**
 * Runs a practice set one item at a time with instant feedback. Answers are graded in the browser,
 * then saved (and graded again on the server) for signed-in learners, or kept on this device for guests.
 */
export function PracticeRunner({
  items,
  rendered,
  backHref,
}: {
  items: PracticeItem[];
  rendered: Record<string, RenderedItem>;
  backHref: string;
}) {
  const s = useLearn();
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [finished, setFinished] = useState(false);
  const [round, setRound] = useState(0);

  const answered = Object.keys(results).length;
  const right = Object.values(results).filter((r) => r.correct).length;

  if (finished) {
    const wrong = items.filter((i) => results[i.id] && !results[i.id].correct);
    return (
      <div className="practice">
        <div className="practice-card" aria-live="polite">
          <p className="practice-type">Set complete</p>
          <p className="score-big mt-2">
            {right}
            <span> / {items.length}</span>
          </p>
          <p className="mt-1 text-muted">
            {wrong.length === 0
              ? "Every answer right."
              : `${wrong.length} to review. They are saved in your mistake notebook${s?.mode === "signed-in" ? "" : " on this device"}.`}
          </p>
          <div className="practice-nav">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setResults({});
                setIndex(0);
                setFinished(false);
                setRound((r) => r + 1);
              }}
            >
              <RotateCcw size={16} aria-hidden /> Try again
            </button>
            <div className="flex flex-wrap gap-2">
              {wrong.length > 0 ? (
                <Link href="/me#mistakes" className="btn btn-secondary">
                  Mistake notebook
                </Link>
              ) : null}
              <Link href={backHref} className="btn btn-dark">
                Back to the level
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const item = items[index];
  return (
    <div className="practice">
      <div className="practice-progress">
        <span>
          Question {index + 1} of {items.length}
        </span>
        <span className="dots" role="img" aria-label={`${answered} answered, ${right} right`}>
          {items.map((it, i) => (
            <span
              key={it.id}
              className={`dot ${results[it.id] ? (results[it.id].correct ? "right" : "wrong") : ""} ${i === index ? "current" : ""}`}
              aria-hidden
            />
          ))}
        </span>
      </div>
      <ItemCard
        key={`${item.id}-${round}`}
        item={item}
        r={rendered[item.id]}
        result={results[item.id]}
        onResult={(res) => setResults((prev) => ({ ...prev, [item.id]: res }))}
      />
      <div className="practice-nav">
        <button type="button" className="btn btn-ghost" disabled={index === 0} onClick={() => setIndex(index - 1)}>
          <ArrowLeft size={16} aria-hidden /> Previous
        </button>
        {index < items.length - 1 ? (
          <button type="button" className="btn btn-secondary" onClick={() => setIndex(index + 1)}>
            {results[item.id] ? "Next" : "Skip"} <ArrowRight size={16} aria-hidden />
          </button>
        ) : (
          <button type="button" className="btn btn-dark" onClick={() => setFinished(true)}>
            Finish set
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * One practice item. On the revision page a flashcard is graded Forgot / Hard / Good / Easy (SM-2 quality)
 * instead of "Not yet / I knew it", and `save` can replace recording (a repeat that should not count).
 */
export function ItemCard({
  item,
  r,
  result,
  onResult,
  rateFlashcard = false,
  save = recordAttempt,
}: {
  item: PracticeItem;
  r: RenderedItem;
  result: Result | undefined;
  onResult: (r: Result) => void;
  rateFlashcard?: boolean;
  save?: (item: PracticeItem, a: Answer, timeMs: number, grade?: number) => Promise<boolean>;
}) {
  const shownAt = useRef(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [choices, setChoices] = useState<number[]>([]);
  const [text, setText] = useState("");
  const [blanks, setBlanks] = useState<string[]>(() => Array(item.blanks?.length ?? 0).fill(""));
  const [revealed, setRevealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    shownAt.current = wallClock();
    headingRef.current?.focus();
  }, []);

  const done = result !== undefined;
  const name = `item-${item.id}`;

  function answer(): Answer | null {
    switch (item.type) {
      case "mcq":
        return choice === null ? null : { choice };
      case "multi_select":
        return choices.length === 0 ? null : { choices };
      case "output_prediction":
        return text.trim() === "" ? null : { text };
      case "fill_blank":
        return blanks.some((b) => b.trim() === "") ? null : { blanks };
      case "flashcard":
        return null;
    }
  }

  async function submit(a: Answer, grade?: number) {
    setSaving(true);
    setError(null);
    try {
      const correct = await save(item, a, wallClock() - shownAt.current, grade);
      onResult({ correct });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your answer.");
    } finally {
      setSaving(false);
    }
  }

  const ready = answer();

  return (
    <form
      className="practice-card"
      onSubmit={(e) => {
        e.preventDefault();
        if (!done && ready) void submit(ready);
      }}
    >
      <p className="practice-type" tabIndex={-1} ref={headingRef}>
        {TYPE_LABEL[item.type]}
        {item.review === "needs-human-review" ? <span className="review-badge ml-2 normal-case">Needs review</span> : null}
      </p>

      {item.type === "fill_blank" ? (
        <FillText prompt={item.prompt} values={blanks} onChange={setBlanks} disabled={done} />
      ) : (
        <div className="practice-prompt prose-ds">{r.prompt}</div>
      )}
      {r.code ? <div className="prose-ds mt-3">{r.code}</div> : null}

      {item.type === "mcq" || item.type === "multi_select" ? (
        <fieldset className="options" disabled={done}>
          <legend className="sr-only">{TYPE_LABEL[item.type]}</legend>
          {(item.options ?? []).map((_, i) => {
            const isAnswer = item.type === "mcq" ? item.answer === i : (item.answers ?? []).includes(i);
            const picked = item.type === "mcq" ? choice === i : choices.includes(i);
            const mark = done ? (isAnswer ? "is-right" : picked ? "is-wrong" : "") : "";
            return (
              <label key={i} className={`option ${mark}`}>
                <input
                  type={item.type === "mcq" ? "radio" : "checkbox"}
                  name={name}
                  checked={picked}
                  onChange={() =>
                    item.type === "mcq"
                      ? setChoice(i)
                      : setChoices((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]))
                  }
                />
                <span className="option-key" aria-hidden>
                  {String.fromCharCode(65 + i)}
                </span>
                <span className="min-w-0 [&_p]:m-0">{r.options[i]}</span>
                {done && isAnswer ? <span className="sr-only">(correct answer)</span> : null}
              </label>
            );
          })}
        </fieldset>
      ) : null}

      {item.type === "output_prediction" ? (
        <label className="field answer-box">
          <span className="field-label">Exact output</span>
          <textarea
            className="textarea"
            value={text}
            disabled={done}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            placeholder="Type what the program prints, line by line"
          />
        </label>
      ) : null}

      {item.type === "flashcard" ? (
        revealed ? (
          <div className="flashcard-back prose-ds">{r.back}</div>
        ) : (
          <div className="practice-nav">
            <button type="button" className="btn btn-secondary" onClick={() => setRevealed(true)}>
              <Eye size={16} aria-hidden /> Show answer
            </button>
          </div>
        )
      ) : null}

      {!done ? (
        <div className="practice-nav">
          {item.type === "flashcard" ? (
            revealed && rateFlashcard ? (
              <div className="flex flex-wrap gap-2" role="group" aria-label="How well did you remember it?">
                {GRADES.map((g) => (
                  <button
                    key={g.grade}
                    type="button"
                    className={`btn ${g.grade === 4 ? "btn-dark" : "btn-secondary"}`}
                    disabled={saving}
                    title={g.hint}
                    onClick={() => void submit({ knew: g.grade >= 3 }, g.grade)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            ) : revealed ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void submit({ knew: false })}>
                  Not yet
                </button>
                <button type="button" className="btn btn-dark" disabled={saving} onClick={() => void submit({ knew: true })}>
                  I knew it
                </button>
              </div>
            ) : (
              <span />
            )
          ) : (
            <button type="submit" className="btn btn-dark" disabled={!ready || saving}>
              {saving ? "Checking…" : "Check answer"}
            </button>
          )}
        </div>
      ) : null}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      {done ? (
        <div className={`feedback ${result.correct ? "right" : "wrong"}`} role="status" aria-live="polite">
          <p className="feedback-title">
            {result.correct ? <CheckCircle2 size={18} aria-hidden /> : <XCircle size={18} aria-hidden />}
            {item.type === "flashcard" ? (result.correct ? "Marked as known" : "Saved for review") : result.correct ? "Right" : "Not quite"}
          </p>
          {!result.correct && item.type === "output_prediction" ? (
            <pre className="expected" aria-label="Expected output">
              {item.expected}
            </pre>
          ) : null}
          {!result.correct && item.type === "fill_blank" ? (
            <p className="mt-2 text-sm">
              Accepted: {(item.blanks ?? []).map((b, i) => (
                <span key={i}>
                  {i > 0 ? ", " : ""}
                  <code>{b[0]}</code>
                </span>
              ))}
            </p>
          ) : null}
          {r.explanation ? <div className="prose-ds">{r.explanation}</div> : null}
          <a href={item.docs} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm">
            Official docs <ExternalLink size={13} aria-hidden />
          </a>
        </div>
      ) : null}
    </form>
  );
}

/** Prompt text with an input for each ___. `Inline code` may contain blanks. */
export function FillText({
  prompt,
  values,
  onChange,
  disabled,
}: {
  prompt: string;
  values: string[];
  onChange: (v: string[]) => void;
  disabled: boolean;
}) {
  const nodes: ReactNode[] = [];
  let inCode = false;
  let blank = 0;
  let key = 0;
  for (const piece of prompt.split(/(`|___)/g)) {
    if (piece === "`") {
      inCode = !inCode;
    } else if (piece === "___") {
      const i = blank++;
      nodes.push(
        <input
          key={key++}
          className={`input fill-input ${inCode ? "in-code" : ""}`}
          aria-label={`Blank ${i + 1}`}
          value={values[i] ?? ""}
          disabled={disabled}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          onChange={(e) => onChange(values.map((v, j) => (j === i ? e.target.value : v)))}
        />,
      );
    } else if (piece) {
      nodes.push(inCode ? <code key={key++}>{piece}</code> : <span key={key++}>{piece}</span>);
    }
  }
  return <p className="practice-prompt fill-text">{nodes}</p>;
}
