import type { Metadata } from "next";
import Link from "next/link";

import { QuestionCard } from "@/components/questions/Questions";
import { getTrickyCode } from "@/lib/api";
import type { TrickyQuestion } from "@/lib/types";

export const metadata: Metadata = {
  title: "Tricky code",
  description: "Predict-the-output puzzles collected from every topic, each with a full explanation.",
};

export default async function TrickyCodePage() {
  const all = await getTrickyCode();
  const groups = new Map<string, TrickyQuestion[]>();
  for (const q of all) {
    const key = `${q.sectionSlug}/${q.topicSlug}`;
    groups.set(key, [...(groups.get(key) ?? []), q]);
  }
  return (
    <div className="container-ds py-10">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> <span aria-hidden>›</span> <Link href="/library">Library</Link>{" "}
        <span aria-hidden>›</span> <span>Tricky code</span>
      </nav>
      <h1 className="page-title mt-4">Tricky code</h1>
      <p className="page-lead">
        Read the code, decide what it prints, then open the answer. Every output question from every topic, grouped
        by topic. {all.length > 0 ? `${all.length} puzzles so far.` : null}
      </p>
      {all.length === 0 ? (
        <p className="mt-8 text-muted">Puzzles appear here as topics are published.</p>
      ) : (
        [...groups.entries()].map(([key, items]) => (
          <section key={key} className="mt-12 min-w-0" aria-labelledby={`t-${key.replace("/", "-")}`}>
            <p className="section-number">{items[0].sectionTitle}</p>
            <h2 id={`t-${key.replace("/", "-")}`} className="section-heading">
              <Link href={`/${key}`}>{items[0].topicTitle}</Link>
            </h2>
            <div className="q-list">
              {items.map((q, i) => (
                <QuestionCard key={q.question.key} q={q.question} number={i + 1} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
