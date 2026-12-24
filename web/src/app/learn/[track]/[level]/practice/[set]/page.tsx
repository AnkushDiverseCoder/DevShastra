import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { LevelGate } from "@/components/learn/LevelGate";
import { NoticeBar } from "@/components/learn/NoticeBar";
import { PracticeRunner, type RenderedItem } from "@/components/learn/PracticeRunner";
import { Skeleton } from "@/components/Skeleton";
import { SourcesNote } from "@/components/SourcesNote";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { PLACEHOLDER } from "@/lib/api";
import { getLevelSources, getPracticeSet, getTrack, getTracks } from "@/lib/learn/api";
import type { PracticeItem } from "@/lib/learn/types";
import { renderMarkdown } from "@/lib/mdx";
import { itemSources } from "@/lib/sources";

type Props = PageProps<"/learn/[track]/[level]/practice/[set]">;

export async function generateStaticParams() {
  const tracks = await getTracks();
  const details = await Promise.all(tracks.filter((t) => t.items > 0).map((t) => getTrack(t.slug)));
  const params = details.flatMap((t) =>
    t ? t.levels.flatMap((l) => l.sets.map((s) => ({ track: t.slug, level: l.level, set: s.slug }))) : [],
  );
  return params.length > 0 ? params : [{ track: PLACEHOLDER, level: PLACEHOLDER, set: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { track, level, set } = await params;
  const s = track === PLACEHOLDER ? null : await getPracticeSet(track, level, set);
  return s ? { title: `${s.title} · Practice · ${s.trackTitle}` } : {};
}

export default function PracticePage(props: Props) {
  return (
    <Suspense fallback={<Skeleton />}>
      <PracticeView params={props.params} />
    </Suspense>
  );
}

const fence = (code: string, lang = "text") => "```" + lang + "\n" + code.replace(/\n+$/, "") + "\n```";

/** Prompts, code, options and explanations are rendered on the server, with Shiki for code. */
async function renderItem(item: PracticeItem): Promise<RenderedItem> {
  const [prompt, code, explanation, back, options] = await Promise.all([
    item.type === "fill_blank" ? Promise.resolve(null) : renderMarkdown(item.prompt),
    item.code ? renderMarkdown(fence(item.code, item.codeLang)) : Promise.resolve(null),
    item.explanation ? renderMarkdown(item.explanation) : Promise.resolve(null),
    item.back ? renderMarkdown(item.back) : Promise.resolve(null),
    Promise.all((item.options ?? []).map((o) => renderMarkdown(o))),
  ]);
  return { prompt, code, explanation, back, options };
}

async function PracticeView({ params }: Pick<Props, "params">) {
  const { track, level, set: slug } = await params;
  if (track === PLACEHOLDER) notFound();
  const [set, detail] = await Promise.all([getPracticeSet(track, level, slug), getTrack(track)]);
  if (!set) notFound();
  const checkpointLevels = (detail?.levels ?? []).filter((l) => l.checkpoint).map((l) => l.level);
  const rendered: Record<string, RenderedItem> = {};
  for (const item of set.items) rendered[item.id] = await renderItem(item);
  const base = `/learn/${set.track}/${set.level}`;
  const sources = itemSources(set.items.map((i) => i.docs), await getLevelSources(set.track, set.level));

  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[
              { label: "Learn", href: "/learn" },
              { label: set.trackTitle, href: `/learn/${set.track}` },
              { label: set.levelLabel, href: base },
              { label: "Practice" },
            ]}
          />
        }
        title={set.title}
        lead={set.summary || `${set.items.length} questions with instant feedback.`}
      />
      <div className="container-ds page-body">
        <NoticeBar />
        <LevelGate track={set.track} level={set.level} checkpointLevels={checkpointLevels}>
          <PracticeRunner items={set.items} rendered={rendered} backHref={base} />
        </LevelGate>
        <SourcesNote sources={sources} />
      </div>
    </>
  );
}
