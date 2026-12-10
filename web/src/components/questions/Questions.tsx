import { ExternalLink } from "lucide-react";

import { renderCode, renderMarkdown } from "@/lib/mdx";
import type { Question } from "@/lib/types";

import { TYPE_LABELS } from "@/lib/labels";

import { type QuestionItem, QuestionBrowser } from "./QuestionBrowser";

/** Server component: renders every question once (cached with the page), then hands them to the filter UI. */
export function Questions({ questions }: { questions: Question[] }) {
  if (questions.length === 0) {
    return <p className="text-muted">Questions for this topic are being written.</p>;
  }
  const items: QuestionItem[] = questions.map((q, index) => ({
    key: q.key,
    number: index + 1,
    level: q.level,
    type: q.type,
    body: <QuestionCard q={q} number={index + 1} />,
  }));
  return <QuestionBrowser items={items} />;
}

export async function QuestionCard({ q, number }: { q: Question; number: number }) {
  const [question, short, answer, code] = await Promise.all([
    renderMarkdown(q.question),
    renderMarkdown(q.shortAnswer),
    renderMarkdown(q.answer),
    renderCode(q.code, q.codeLang),
  ]);
  return (
    <article id={`q-${q.key}`} className="q-card">
      <header className="q-head">
        <span className="q-number">Q{number}</span>
        <span className={`badge badge-${q.level.toLowerCase()}`}>{q.level.toLowerCase()}</span>
        <span className="badge badge-type">{TYPE_LABELS[q.type]}</span>
      </header>
      <div className="q-question prose-ds">{question}</div>
      {/* Code shown with the question for output, debug and code questions; with the answer otherwise. */}
      {code && (q.type === "OUTPUT" || q.type === "DEBUG") ? <div className="prose-ds">{code}</div> : null}
      <details className="q-answer">
        <summary>
          <span className="when-closed">Show answer</span>
          <span className="when-open">Hide answer</span>
        </summary>
        <div className="q-short prose-ds">{short}</div>
        <div className="prose-ds">{answer}</div>
        {code && q.type !== "OUTPUT" && q.type !== "DEBUG" ? <div className="prose-ds">{code}</div> : null}
        {q.followUps.length > 0 ? (
          <div className="q-extra">
            <h4>Follow-ups an interviewer may ask</h4>
            <ul>
              {q.followUps.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {q.mistakes.length > 0 ? (
          <div className="q-extra q-mistakes">
            <h4>Common mistakes</h4>
            <ul>
              {q.mistakes.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <a className="q-docs" href={q.docsUrl} target="_blank" rel="noopener noreferrer">
          <ExternalLink size={14} aria-hidden /> Official docs
        </a>
      </details>
    </article>
  );
}
