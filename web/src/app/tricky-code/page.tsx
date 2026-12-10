import { Code2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { QuestionCard } from "@/components/questions/Questions";
import { Breadcrumbs, EmptyState, PageHeader, Stat, StatStrip, UnderlineTabs } from "@/components/ui";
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
  const sectionsCount = new Set(all.map((q) => q.sectionSlug)).size;
  const tabs = [...groups.entries()].map(([key, items]) => ({
    href: `#t-${key.replace("/", "-")}`,
    label: items[0].topicTitle,
    count: items.length,
  }));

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
        lead="Read the code, decide what it prints, then open the answer. Every output question from every topic, grouped by topic."
        tabs={tabs.length > 1 ? <UnderlineTabs label="Topics" tabs={tabs} active={tabs[0].href} /> : undefined}
      />
      {all.length > 0 ? (
        <StatStrip label="Puzzles in numbers">
          <Stat label="Puzzles" value={all.length} foot="each with a full explanation" />
          <Stat label="Topics" value={groups.size} foot={`from ${sectionsCount} ${sectionsCount === 1 ? "section" : "sections"}`} />
          <Stat label="Sources" value="Official" foot="every answer links to the docs" />
        </StatStrip>
      ) : null}
      <div className="container-ds page-body">
      {all.length === 0 ? (
        <EmptyState icon={<Code2 size={26} className="text-[var(--primary)]" aria-hidden />} title="Puzzles appear here as topics are published" />
      ) : (
        [...groups.entries()].map(([key, items], gi) => (
          <section key={key} className={`min-w-0 ${gi > 0 ? "mt-12" : ""}`} aria-labelledby={`t-${key.replace("/", "-")}`}>
            <p className="section-number">{items[0].sectionTitle}</p>
            <h2 id={`t-${key.replace("/", "-")}`} className="section-heading scroll-mt-28">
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
    </>
  );
}
