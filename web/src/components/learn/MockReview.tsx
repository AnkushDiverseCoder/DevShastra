"use client";

import { CheckCircle2, CircleSlash, ExternalLink, XCircle } from "lucide-react";
import Link from "next/link";
import { useState, type RefObject } from "react";

import { clock, marksText, type MockReview, type QuestionReview } from "@/lib/learn/mocks";
import type { Answer } from "@/lib/learn/types";

import { MiniMarkdown } from "./MiniMarkdown";

const fence = (code: string, lang = "text") => "```" + lang + "\n" + code.replace(/\n+$/, "") + "\n```";

type Filter = "all" | "wrong" | "skipped" | "slow";
const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["wrong", "Wrong"],
  ["skipped", "Blank"],
  ["slow", "Slower than target"],
];

const isSlow = (q: QuestionReview) => q.timeMs !== undefined && q.timeMs > q.targetSeconds * 1000;

/**
 * A graded mock: score, sections, speed by topic, then every question with your answer, the right one, the
 * marks, the time and the worked solution.
 */
export function MockReviewView({
  review,
  href,
  headingRef,
  justSubmitted = false,
}: {
  review: MockReview;
  href?: string;
  headingRef?: RefObject<HTMLHeadingElement | null>;
  justSubmitted?: boolean;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const pct = review.maxScore > 0 ? Math.round((Math.max(0, review.score) / review.maxScore) * 100) : 0;
  const shown = review.questions
    .map((q, i) => ({ q, no: i + 1 }))
    .filter(({ q }) => (filter === "all" ? true : filter === "slow" ? isSlow(q) : q.verdict === filter));

  return (
    <div className="mock-review">
      <section className="practice-card" aria-labelledby="mock-score">
        <h2 id="mock-score" className="feedback-title" tabIndex={-1} ref={headingRef}>
          {justSubmitted ? "Submitted" : "Your result"}
          {review.autoSubmitted ? <span className="text-sm text-muted"> · submitted when the time ran out</span> : null}
        </h2>
        <p className="score-big mt-2">
          {marksText(review.score)} <span className="text-muted text-base">/ {marksText(review.maxScore)}</span>
        </p>
        <p className="text-sm text-muted">
          {pct}% · {review.correct} right, {review.wrong} wrong, {review.skipped} blank
          {review.negative > 0 ? ` · each wrong answer cost ${marksText(review.negative)} of its marks` : ""}
          {review.totalMs !== undefined ? ` · time ${clock(Math.min(review.totalMs, review.limitMs))} of ${clock(review.limitMs)}` : ""}
        </p>
        {review.late ? <p className="mt-2 text-sm warn-ink">Submitted after the time limit.</p> : null}
        {href && justSubmitted ? (
          <p className="mt-2 text-sm">
            <Link href={href}>Link to this review</Link> · <Link href="/learn/mocks">All mocks</Link>
          </p>
        ) : null}

        <div className="table-scroll mt-4" tabIndex={0} role="region" aria-label="Sections">
          <table className="topic-table">
            <caption className="mock-caption">Sections</caption>
            <thead>
              <tr>
                <th scope="col">Section</th>
                <th scope="col">Score</th>
                <th scope="col">Right</th>
                <th scope="col">Wrong</th>
                <th scope="col">Blank</th>
                <th scope="col">Time</th>
              </tr>
            </thead>
            <tbody>
              {review.sections.map((s) => (
                <tr key={s.title}>
                  <td>{s.title}</td>
                  <td>
                    {marksText(s.score)} / {marksText(s.maxScore)}
                  </td>
                  <td>{s.correct}</td>
                  <td>{s.wrong}</td>
                  <td>{s.skipped}</td>
                  <td>{s.timeMs !== null ? `${clock(s.timeMs)}${s.limitMs ? ` of ${clock(s.limitMs)}` : ""}` : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {review.topics.length > 0 ? (
          <div className="table-scroll mt-4" tabIndex={0} role="region" aria-label="Speed by topic">
            <table className="topic-table">
              <caption className="mock-caption">Speed by topic</caption>
              <thead>
                <tr>
                  <th scope="col">Topic</th>
                  <th scope="col">Right</th>
                  <th scope="col">Seconds per question</th>
                  <th scope="col">Target</th>
                </tr>
              </thead>
              <tbody>
                {review.topics.map((t) => {
                  const slow = t.avgSeconds !== null && t.avgSeconds > t.targetSeconds;
                  return (
                    <tr key={t.topic} className={slow ? "weak" : ""}>
                      <td>{t.topic}</td>
                      <td>
                        {t.correct} / {t.questions}
                      </td>
                      <td>{t.avgSeconds === null ? "–" : `${t.avgSeconds} s${slow ? " (slow)" : ""}`}</td>
                      <td>{t.targetSeconds} s</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      {review.problems.length > 0 ? (
        <section className="mt-6" aria-labelledby="mock-problems">
          <h2 id="mock-problems" className="text-lg font-semibold">
            Problems
          </h2>
          <ul className="mock-problem-list mt-2">
            {review.problems.map((p) => {
              const [track, level, slug] = p.key.split("/");
              return (
                <li key={p.key} className="practice-card">
                  <p className="font-semibold">{p.title}</p>
                  <p className="text-sm text-muted">
                    {p.verdict === "not_attempted" ? "Not attempted" : `${p.passed} of ${p.total} tests passed`} · {marksText(p.marks)} / {marksText(p.maxMarks)} marks
                  </p>
                  <Link className="text-sm" href={`/learn/${track}/${level}/problems/${slug}`}>
                    Open the problem: hints, approach and solutions
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {review.questions.length > 0 ? (
        <section className="mt-6" aria-labelledby="mock-questions">
          <h2 id="mock-questions" className="text-lg font-semibold">
            Questions and solutions
          </h2>
          <fieldset className="mock-filter mt-2">
            <legend className="sr-only">Show</legend>
            {FILTERS.map(([f, label]) => (
              <label key={f} className="check">
                <input type="radio" name="mock-filter" checked={filter === f} onChange={() => setFilter(f)} /> {label}
              </label>
            ))}
          </fieldset>
          <p className="sr-only" aria-live="polite">
            {shown.length} questions shown.
          </p>
          <ol className="checkpoint-list mt-3">
            {shown.map(({ q, no }) => (
              <li key={q.item.id}>
                <QuestionCard q={q} no={no} section={review.sections[q.section]?.title ?? ""} />
              </li>
            ))}
          </ol>
          {shown.length === 0 ? <p className="text-sm text-muted">No questions here.</p> : null}
        </section>
      ) : null}
    </div>
  );
}

function verdictIcon(v: QuestionReview["verdict"]) {
  if (v === "right") return <CheckCircle2 size={18} aria-hidden />;
  if (v === "wrong") return <XCircle size={18} aria-hidden />;
  return <CircleSlash size={18} aria-hidden />;
}

const VERDICT_TEXT = { right: "Right", wrong: "Wrong", skipped: "Blank" } as const;

function QuestionCard({ q, no, section }: { q: QuestionReview; no: number; section: string }) {
  const item = q.item;
  const a = q.answer as (Answer & { choice?: number; choices?: number[]; text?: string; blanks?: string[] }) | undefined;
  const right = item.type === "mcq" ? [item.answer ?? -1] : item.type === "multi_select" ? (item.answers ?? []) : [];
  const mine = a?.choice !== undefined ? [a.choice] : (a?.choices ?? []);
  return (
    <article className={`practice-card mock-review-card is-${q.verdict}`} aria-labelledby={`rq-${item.id}`}>
      <h3 id={`rq-${item.id}`} className="mock-review-head">
        <span className={`verdict-${q.verdict}`}>
          {verdictIcon(q.verdict)} {VERDICT_TEXT[q.verdict]}
        </span>
        <span className="text-muted">
          Question {no} · {section}
        </span>
      </h3>
      <p className="mock-meta">
        <span>
          {q.marks > 0 ? "+" : ""}
          {marksText(q.marks)} marks
        </span>
        <span>{item.topic ?? item.tags?.[0] ?? "general"}</span>
        {q.timeMs !== undefined ? (
          <span className={isSlow(q) ? "pace-slow" : "pace-ok"}>
            {Math.round(q.timeMs / 1000)} s <span className="text-muted">/ target {q.targetSeconds} s</span>
          </span>
        ) : null}
      </p>
      <div className="practice-prompt prose-ds">
        <MiniMarkdown text={item.prompt} />
      </div>
      {item.code ? (
        <div className="prose-ds mt-3">
          <MiniMarkdown text={fence(item.code, item.codeLang)} />
        </div>
      ) : null}
      {item.options ? (
        <ul className="options">
          {item.options.map((o, i) => {
            const isRight = right.includes(i);
            const isMine = mine.includes(i);
            return (
              <li key={i} className={`option ${isRight ? "is-right" : isMine ? "is-wrong" : ""}`}>
                <span className="option-key" aria-hidden>
                  {String.fromCharCode(65 + i)}
                </span>
                <span className="min-w-0 flex-1 [&_p]:m-0">
                  <MiniMarkdown text={o} />
                </span>
                {isRight || isMine ? (
                  <span className="option-tag">{isRight && isMine ? "Your answer · correct" : isRight ? "Correct" : "Your answer"}</span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {item.type === "output_prediction" ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div>
            <p className="field-label">Your answer</p>
            <pre className="run-output">{a?.text ?? "(blank)"}</pre>
          </div>
          <div>
            <p className="field-label">Expected</p>
            <pre className="run-output">{item.expected}</pre>
          </div>
        </div>
      ) : null}
      {item.type === "fill_blank" ? (
        <p className="mt-3 text-sm">
          Your answer: {a?.blanks ? a.blanks.map((b) => b || "(blank)").join(", ") : "(blank)"} · Accepted:{" "}
          {(item.blanks ?? []).map((b) => b.join(" or ")).join(", ")}
        </p>
      ) : null}
      {item.explanation ? (
        <div className="feedback mt-3">
          <p className="field-label">Solution</p>
          <div className="prose-ds">
            <MiniMarkdown text={item.explanation} />
          </div>
        </div>
      ) : null}
      <p className="mt-2 text-sm">
        <a href={item.docs} target="_blank" rel="noreferrer">
          Source <ExternalLink size={12} aria-hidden className="inline" />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
        {item.review === "needs-human-review" ? <span className="text-muted"> · not yet reviewed by a person</span> : null}
      </p>
    </article>
  );
}
