import { ArrowLeft, ArrowRight, ExternalLink, Library } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { LessonActions } from "@/components/learn/LessonActions";
import { LevelGate } from "@/components/learn/LevelGate";
import { Skeleton } from "@/components/Skeleton";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { PLACEHOLDER } from "@/lib/api";
import { getLesson, getTrack, getTracks } from "@/lib/learn/api";
import { renderMdx } from "@/lib/mdx";

type Props = PageProps<"/learn/[track]/[level]/[lesson]">;

export async function generateStaticParams() {
  const tracks = await getTracks();
  const details = await Promise.all(tracks.filter((t) => t.lessons > 0).map((t) => getTrack(t.slug)));
  const params = details.flatMap((t) =>
    t ? t.levels.flatMap((l) => l.lessons.map((x) => ({ track: t.slug, level: l.level, lesson: x.slug }))) : [],
  );
  return params.length > 0 ? params : [{ track: PLACEHOLDER, level: PLACEHOLDER, lesson: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { track, level, lesson } = await params;
  const l = track === PLACEHOLDER ? null : await getLesson(track, level, lesson);
  return l ? { title: `${l.title} · ${l.trackTitle}`, description: l.summary } : {};
}

export default function LessonPage(props: Props) {
  return (
    <Suspense fallback={<Skeleton />}>
      <LessonView params={props.params} />
    </Suspense>
  );
}

async function LessonView({ params }: Pick<Props, "params">) {
  const { track, level, lesson: slug } = await params;
  if (track === PLACEHOLDER) notFound();
  const [lesson, detail] = await Promise.all([getLesson(track, level, slug), getTrack(track)]);
  if (!lesson) notFound();
  const checkpointLevels = (detail?.levels ?? []).filter((l) => l.checkpoint).map((l) => l.level);
  const body = await renderMdx(lesson.bodyMdx);
  const base = `/learn/${lesson.track}/${lesson.level}`;

  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[
              { label: "Learn", href: "/learn" },
              { label: lesson.trackTitle, href: `/learn/${lesson.track}` },
              { label: lesson.levelLabel, href: base },
              { label: lesson.title },
            ]}
          />
        }
        title={lesson.title}
        badge={lesson.review === "needs-human-review" ? <span className="review-badge">Needs review</span> : undefined}
        lead={`${lesson.minutes} min · ${lesson.summary}`}
      />
      <div className="container-ds page-body">
        <div className="topic-layout">
          <article className="min-w-0">
            <LevelGate track={lesson.track} level={lesson.level} checkpointLevels={checkpointLevels}>
              <LessonActions lessonKey={lesson.key} />
              <div className="prose-ds mt-8">{body}</div>
            </LevelGate>
            <nav className="pager" aria-label="Lessons">
              {lesson.prev ? (
                <Link href={`${base}/${lesson.prev.slug}`} className="pager-link" prefetch>
                  <ArrowLeft size={18} aria-hidden />
                  <span>
                    <span className="pager-label">Previous</span>
                    {lesson.prev.title}
                  </span>
                </Link>
              ) : null}
              {lesson.next ? (
                <Link href={`${base}/${lesson.next.slug}`} className="pager-link next" prefetch>
                  <span>
                    <span className="pager-label">Next</span>
                    {lesson.next.title}
                  </span>
                  <ArrowRight size={18} aria-hidden />
                </Link>
              ) : (
                <Link href={base} className="pager-link next" prefetch>
                  <span>
                    <span className="pager-label">Done with lessons</span>
                    Practise this level
                  </span>
                  <ArrowRight size={18} aria-hidden />
                </Link>
              )}
            </nav>
          </article>
          <aside className="no-print">
            <div className="aside-block">
              <p className="aside-title">Official docs</p>
              <ul>
                {lesson.docs.map((d) => (
                  <li key={d.url}>
                    <a href={d.url} target="_blank" rel="noopener noreferrer" className="aside-link">
                      <ExternalLink size={15} aria-hidden /> {d.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            {lesson.libraryTopic ? (
              <div className="aside-block">
                <p className="aside-title">Go deeper</p>
                <Link href={`/${lesson.libraryTopic}`} className="aside-link">
                  <Library size={15} aria-hidden /> Library topic
                </Link>
              </div>
            ) : null}
          </aside>
        </div>
      </div>
    </>
  );
}
