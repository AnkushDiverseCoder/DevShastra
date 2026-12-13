import { ArrowRight, CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { LessonsCount, LessonsRing } from "@/components/learn/LearnProgress";
import { SectionIcon } from "@/components/SectionIcon";
import { Skeleton } from "@/components/Skeleton";
import { Breadcrumbs, ButtonLink, PageHeader, Stat, StatStrip } from "@/components/ui";
import { PLACEHOLDER } from "@/lib/api";
import { getTrack, getTracks } from "@/lib/learn/api";
import { countsLine, hasContent } from "@/lib/learn/counts";
import { renderMdx } from "@/lib/mdx";

type Props = PageProps<"/learn/[track]">;

export async function generateStaticParams() {
  const tracks = await getTracks();
  return tracks.length > 0 ? tracks.map((t) => ({ track: t.slug })) : [{ track: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { track } = await params;
  const t = track === PLACEHOLDER ? null : await getTrack(track);
  return t ? { title: `${t.title} · Learn`, description: t.tagline } : {};
}

export default function TrackPage(props: Props) {
  return (
    <Suspense fallback={<Skeleton />}>
      <TrackView params={props.params} />
    </Suspense>
  );
}

async function TrackView({ params }: Pick<Props, "params">) {
  const { track: slug } = await params;
  if (slug === PLACEHOLDER) notFound();
  const track = await getTrack(slug);
  if (!track) notFound();
  const roadmap = await renderMdx(track.roadmapMdx);
  const allLessons = track.levels.flatMap((l) => l.lessons.map((x) => x.key));
  const firstLevel = track.levels.find((l) => l.lessons.length > 0);
  const items = track.levels.reduce((n, l) => n + l.sets.reduce((m, s) => m + s.items, 0), 0);

  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Learn", href: "/learn" }, { label: track.title }]} />}
        icon={
          <span className="section-icon large reveal">
            <SectionIcon name={track.icon} size={26} />
          </span>
        }
        title={track.title}
        lead={track.tagline}
        actions={
          firstLevel ? (
            <ButtonLink href={`/learn/${track.slug}/${firstLevel.level}`} variant="dark" icon={<ArrowRight size={17} aria-hidden />} prefetch>
              Start {firstLevel.label}
            </ButtonLink>
          ) : null
        }
      />
      <StatStrip label="Track in numbers">
        <Stat label="Levels" value={4} foot="Basic to Interview-ready" />
        <Stat label="Lessons" value={allLessons.length} foot="written so far" />
        <Stat label="Practice questions" value={items} foot="with explanations" />
        <div className="stat">
          <p className="stat-label">Your progress</p>
          <div className="mt-1 flex items-center gap-3">
            <LessonsCount keys={allLessons} />
            {allLessons.length > 0 ? <LessonsRing keys={allLessons} size={44} label="Track lessons completed" /> : null}
          </div>
        </div>
      </StatStrip>
      <div className="container-ds page-body">
        <section aria-labelledby="roadmap-title">
          <h2 id="roadmap-title" className="section-heading">
            Roadmap
          </h2>
          <div className="prose-ds mb-8 max-w-3xl">{roadmap}</div>
          <ol className="level-grid stagger">
            {track.levels.map((l, i) => {
              const counts = {
                lessons: l.lessons.length,
                items: l.sets.reduce((n, s) => n + s.items, 0),
                problems: l.problems.length,
              };
              const ready = hasContent(counts) || l.checkpoint !== null;
              const body = (
                <>
                  <span className="level-step">
                    Level {i + 1} · {l.label}
                  </span>
                  <span className="section-title">{l.summary}</span>
                  <ul>
                    {l.outcomes.map((o) => (
                      <li key={o}>
                        <CheckCircle2 size={14} aria-hidden />
                        {o}
                      </li>
                    ))}
                  </ul>
                  <span className="card-foot">
                    {countsLine(counts, "Lessons coming")}
                  </span>
                </>
              );
              return (
                <li key={l.level}>
                  {ready ? (
                    <Link href={`/learn/${track.slug}/${l.level}`} className="level-card" prefetch>
                      {body}
                    </Link>
                  ) : (
                    <div className="level-card" aria-disabled>
                      {body}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
        {track.librarySections.length > 0 ? (
          <p className="mt-10 text-sm text-muted">
            Go deeper in the library:{" "}
            {track.librarySections.map((s, i) => (
              <span key={s}>
                {i > 0 ? " · " : ""}
                <Link href={`/${s}`}>{s.replace(/-/g, " ")}</Link>
              </span>
            ))}
          </p>
        ) : null}
      </div>
    </>
  );
}
