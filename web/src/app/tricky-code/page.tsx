import { Code2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs, EmptyState, PageHeader, Stat, StatStrip } from "@/components/ui";
import { getTrickyTopics } from "@/lib/api";
import type { TrickyTopic } from "@/lib/types";

export const metadata: Metadata = {
  title: "Tricky code",
  description: "Predict-the-output puzzles collected from every topic, each with a full explanation.",
};

/** The index only. Each topic's puzzles are on their own page: all of them together were a 14 MB page. */
export default async function TrickyCodePage() {
  const topics = await getTrickyTopics();
  const sections = new Map<string, TrickyTopic[]>();
  for (const t of topics) sections.set(t.sectionSlug, [...(sections.get(t.sectionSlug) ?? []), t]);
  const puzzles = topics.reduce((n, t) => n + t.puzzles, 0);

  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Library", href: "/library" }, { label: "Tricky code" }]} />}
        icon={
          <span className="section-icon large reveal">
            <Code2 size={26} aria-hidden />
          </span>
        }
        title="Tricky code"
        lead="Guess the output, then open the answer."
      />
      {topics.length > 0 ? (
        <StatStrip label="Puzzles in numbers">
          <Stat label="Puzzles" value={puzzles} foot="each with a full explanation" />
          <Stat label="Topics" value={topics.length} foot={`from ${sections.size} ${sections.size === 1 ? "section" : "sections"}`} />
          <Stat label="Sources" value="Official" foot="every answer links to the docs" />
        </StatStrip>
      ) : null}
      <div className="container-ds page-body">
        {topics.length === 0 ? (
          <EmptyState icon={<Code2 size={26} className="text-[var(--primary)]" aria-hidden />} title="Puzzles appear here as topics are added" />
        ) : (
          [...sections.entries()].map(([slug, items], si) => (
            <section key={slug} className={si > 0 ? "mt-12" : ""} aria-labelledby={`s-${slug}`}>
              <h2 id={`s-${slug}`} className="section-heading">
                {items[0].sectionTitle}
              </h2>
              <ol className="topic-list">
                {items.map((t, i) => (
                  <li key={t.topicSlug}>
                    <Link href={`/tricky-code/${t.sectionSlug}/${t.topicSlug}`} className="topic-row">
                      <span className="topic-index">{String(i + 1).padStart(2, "0")}</span>
                      <span className="min-w-0">
                        <span className="topic-title">{t.topicTitle}</span>
                        <span className="topic-summary">
                          {t.puzzles} {t.puzzles === 1 ? "puzzle" : "puzzles"}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          ))
        )}
      </div>
    </>
  );
}
