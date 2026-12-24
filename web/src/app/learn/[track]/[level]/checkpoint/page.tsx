import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CheckpointRunner, type RenderedQuestion } from "@/components/learn/CheckpointRunner";
import { NoticeBar } from "@/components/learn/NoticeBar";
import { Skeleton } from "@/components/Skeleton";
import { SourcesNote } from "@/components/SourcesNote";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { PLACEHOLDER } from "@/lib/api";
import { getCheckpoint, getLevelSources, getTrack, getTracks } from "@/lib/learn/api";
import { LEVELS, type CheckpointQuestion } from "@/lib/learn/types";
import { renderMarkdown } from "@/lib/mdx";

type Props = PageProps<"/learn/[track]/[level]/checkpoint">;

export async function generateStaticParams() {
  const tracks = await getTracks();
  const params = tracks.flatMap((t) => t.levels.filter((l) => l.checkpoint).map((l) => ({ track: t.slug, level: l.level })));
  return params.length > 0 ? params : [{ track: PLACEHOLDER, level: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { track, level } = await params;
  const cp = track === PLACEHOLDER ? null : await getCheckpoint(track, level);
  return cp ? { title: `${cp.title} · ${cp.trackTitle}`, description: cp.summary || undefined } : {};
}

export default function CheckpointPage(props: Props) {
  return (
    <Suspense fallback={<Skeleton />}>
      <CheckpointPageView params={props.params} />
    </Suspense>
  );
}

const fence = (code: string, lang = "text") => "```" + lang + "\n" + code.replace(/\n+$/, "") + "\n```";

async function renderQuestion(q: CheckpointQuestion): Promise<RenderedQuestion> {
  const [prompt, code, options] = await Promise.all([
    q.type === "fill_blank" ? Promise.resolve(null) : renderMarkdown(q.prompt),
    q.code ? renderMarkdown(fence(q.code, q.codeLang)) : Promise.resolve(null),
    Promise.all((q.options ?? []).map((o) => renderMarkdown(o))),
  ]);
  return { prompt, code, options };
}

async function CheckpointPageView({ params }: Pick<Props, "params">) {
  const { track, level } = await params;
  if (track === PLACEHOLDER) notFound();
  const [cp, detail] = await Promise.all([getCheckpoint(track, level), getTrack(track)]);
  if (!cp || !detail) notFound();
  const rendered: Record<string, RenderedQuestion> = {};
  for (const q of cp.questions) rendered[q.id] = await renderQuestion(q);
  const base = `/learn/${cp.track}`;
  const next = detail.levels.find((l) => LEVELS.indexOf(l.level) === LEVELS.indexOf(cp.level) + 1);

  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[
              { label: "Learn", href: "/learn" },
              { label: cp.trackTitle, href: base },
              { label: cp.levelLabel, href: `${base}/${cp.level}` },
              { label: "Checkpoint" },
            ]}
          />
        }
        title={cp.title}
        lead={`${cp.questions.length} questions · about ${cp.minutes} min · pass mark ${cp.passMark}%`}
      />
      <div className="container-ds page-body">
        <NoticeBar />
        <CheckpointRunner view={cp} rendered={rendered} levelHref={`${base}/${cp.level}`} nextLevelHref={next ? `${base}/${next.level}` : null} />
        <SourcesNote sources={await getLevelSources(cp.track, cp.level)} />
      </div>
    </>
  );
}
