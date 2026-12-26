import { BookOpen, Code2 } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { QuestionCard } from "@/components/questions/Questions";
import { Skeleton } from "@/components/Skeleton";
import { SourcesNote } from "@/components/SourcesNote";
import { Breadcrumbs, ButtonLink, PageHeader } from "@/components/ui";
import { getQuestions, getTopic, getTrickyTopics, PLACEHOLDER } from "@/lib/api";

type Props = PageProps<"/tricky-code/[section]/[topic]">;

export async function generateStaticParams() {
  const topics = await getTrickyTopics();
  return topics.length > 0
    ? topics.map((t) => ({ section: t.sectionSlug, topic: t.topicSlug }))
    : [{ section: PLACEHOLDER, topic: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section, topic } = await params;
  const data = topic === PLACEHOLDER ? null : await getTopic(section, topic);
  return data ? { title: `${data.title}: tricky code`, description: `Predict-the-output puzzles about ${data.title}, each with a full explanation.` } : {};
}

export default function TrickyTopicPage(props: Props) {
  return (
    <Suspense fallback={<Skeleton />}>
      <TrickyTopicView params={props.params} />
    </Suspense>
  );
}

async function TrickyTopicView({ params }: Pick<Props, "params">) {
  const { section, topic } = await params;
  if (topic === PLACEHOLDER) notFound();
  const data = await getTopic(section, topic);
  if (!data) notFound();
  const puzzles = (await getQuestions(section, topic)).filter((q) => q.type === "OUTPUT");
  if (puzzles.length === 0) notFound();

  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[{ label: "Library", href: "/library" }, { label: "Tricky code", href: "/tricky-code" }, { label: data.title }]}
          />
        }
        icon={
          <span className="section-icon large reveal">
            <Code2 size={26} aria-hidden />
          </span>
        }
        title={`${data.title}: tricky code`}
        lead="Guess the output, then open the answer."
        actions={
          <ButtonLink href={`/${section}/${topic}`} variant="secondary" icon={<BookOpen size={17} aria-hidden />}>
            Read the topic
          </ButtonLink>
        }
      />
      <div className="container-ds page-body">
        <div className="q-list">
          {puzzles.map((q, i) => (
            <QuestionCard key={q.key} q={q} number={i + 1} />
          ))}
        </div>
        <SourcesNote sources={data.docs} />
      </div>
    </>
  );
}
