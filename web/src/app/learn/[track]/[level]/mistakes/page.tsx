import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/Skeleton";
import { SourcesNote } from "@/components/SourcesNote";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { PLACEHOLDER } from "@/lib/api";
import { getLevelSources, getMistakesPage, getTrack, getTracks } from "@/lib/learn/api";
import { renderMdx } from "@/lib/mdx";
import { linksIn } from "@/lib/sources";

type Props = PageProps<"/learn/[track]/[level]/mistakes">;

export async function generateStaticParams() {
  const tracks = await getTracks();
  const details = await Promise.all(tracks.map((t) => getTrack(t.slug)));
  const params = details.flatMap((t) =>
    t ? t.levels.filter((l) => l.hasMistakes).map((l) => ({ track: t.slug, level: l.level })) : [],
  );
  return params.length > 0 ? params : [{ track: PLACEHOLDER, level: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { track, level } = await params;
  const m = track === PLACEHOLDER ? null : await getMistakesPage(track, level);
  return m ? { title: `Common mistakes · ${m.levelLabel} · ${m.trackTitle}` } : {};
}

export default function MistakesPage(props: Props) {
  return (
    <Suspense fallback={<Skeleton />}>
      <MistakesView params={props.params} />
    </Suspense>
  );
}

async function MistakesView({ params }: Pick<Props, "params">) {
  const { track, level } = await params;
  if (track === PLACEHOLDER) notFound();
  const page = await getMistakesPage(track, level);
  if (!page) notFound();
  const body = await renderMdx(page.mdx);
  // Some pages link each fact; the others rest on the docs of the level's lessons.
  const linked = linksIn(page.mdx);
  const sources = linked.length > 0 ? linked : await getLevelSources(page.track, page.level);
  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[
              { label: "Learn", href: "/learn" },
              { label: page.trackTitle, href: `/learn/${page.track}` },
              { label: page.levelLabel, href: `/learn/${page.track}/${page.level}` },
              { label: "Common mistakes" },
            ]}
          />
        }
        title="Common mistakes"
        lead={`${page.trackTitle}, ${page.levelLabel} level.`}
      />
      <div className="container-ds page-body">
        <div className="prose-ds max-w-3xl">{body}</div>
        <SourcesNote sources={sources} />
      </div>
    </>
  );
}
