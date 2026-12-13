import { BookOpen, Code2, Dumbbell, Flag, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { LessonsCount, LessonStatusCell, ProblemStatusCell, SetStatusCell } from "@/components/learn/LearnProgress";
import { CheckpointStatusCell, LevelLockNotice } from "@/components/learn/LevelGate";
import { SaveOffline } from "@/components/learn/SaveOffline";
import { Skeleton } from "@/components/Skeleton";
import { AlertRow, Breadcrumbs, ButtonLink, PageHeader, Stat, StatStrip } from "@/components/ui";
import { PLACEHOLDER } from "@/lib/api";
import { getTrack, getTracks } from "@/lib/learn/api";

type Props = PageProps<"/learn/[track]/[level]">;

const TYPE_NAMES: Record<string, string> = {
  mcq: "MCQ",
  multi_select: "multi-select",
  output_prediction: "output",
  fill_blank: "fill-in",
  flashcard: "flashcards",
};

export async function generateStaticParams() {
  const tracks = await getTracks();
  const params = tracks.flatMap((t) => t.levels.map((l) => ({ track: t.slug, level: l.level })));
  return params.length > 0 ? params : [{ track: PLACEHOLDER, level: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { track, level } = await params;
  const t = track === PLACEHOLDER ? null : await getTrack(track);
  const l = t?.levels.find((x) => x.level === level);
  return t && l ? { title: `${l.label} · ${t.title}`, description: l.summary } : {};
}

export default function LevelPage(props: Props) {
  return (
    <Suspense fallback={<Skeleton />}>
      <LevelView params={props.params} />
    </Suspense>
  );
}

async function LevelView({ params }: Pick<Props, "params">) {
  const { track: slug, level: levelId } = await params;
  if (slug === PLACEHOLDER) notFound();
  const track = await getTrack(slug);
  const level = track?.levels.find((l) => l.level === levelId);
  if (!track || !level) notFound();
  const base = `/learn/${track.slug}/${level.level}`;
  const keys = level.lessons.map((l) => l.key);
  const minutes = level.lessons.reduce((n, l) => n + l.minutes, 0);
  const items = level.sets.reduce((n, s) => n + s.items, 0);
  const checkpointLevels = track.levels.filter((l) => l.checkpoint).map((l) => l.level);

  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs items={[{ label: "Learn", href: "/learn" }, { label: track.title, href: `/learn/${track.slug}` }, { label: level.label }]} />
        }
        title={`${track.title}: ${level.label}`}
        lead={level.summary}
        actions={
          level.lessons[0] ? (
            <ButtonLink href={`${base}/${level.lessons[0].slug}`} variant="dark" icon={<BookOpen size={17} aria-hidden />} prefetch>
              Start the first lesson
            </ButtonLink>
          ) : null
        }
      />
      <StatStrip label="Level in numbers">
        <Stat label="Lessons" value={level.lessons.length} foot={`${minutes} min of reading`} />
        <Stat label="Practice" value={items} foot={`${level.sets.length} sets`} />
        {level.problems.length > 0 ? <Stat label="Problems" value={level.problems.length} foot="run in your browser" /> : null}
        <div className="stat">
          <p className="stat-label">Completed</p>
          <LessonsCount keys={keys} />
        </div>
      </StatStrip>
      <div className="container-ds page-body">
        <LevelLockNotice track={track.slug} level={level.level} checkpointLevels={checkpointLevels} />
        <SaveOffline
          label="this level"
          urls={[
            base,
            ...level.lessons.map((l) => `${base}/${l.slug}`),
            ...level.sets.map((st) => `${base}/practice/${st.slug}`),
            ...(level.hasMistakes ? [`${base}/mistakes`] : []),
          ]}
        />
        {level.lessons.length + level.sets.length + level.problems.length === 0 ? (
          <p className="text-muted">Lessons for this level are being written. The roadmap shows what it will cover.</p>
        ) : null}

        {level.lessons.length > 0 ? (
          <section aria-labelledby="lessons-title" className="mb-12">
            <h2 id="lessons-title" className="section-heading">
              Lessons
            </h2>
            <ol className="topic-list stagger">
              {level.lessons.map((l, i) => (
                <li key={l.slug}>
                  <Link href={`${base}/${l.slug}`} className="topic-row" prefetch>
                    <span className="topic-index">{String(i + 1).padStart(2, "0")}</span>
                    <span className="min-w-0">
                      <span className="topic-title">
                        {l.title}
                        {l.review === "needs-human-review" ? <span className="review-badge ml-2 align-middle">Needs review</span> : null}
                      </span>
                      <span className="topic-summary">{l.summary}</span>
                    </span>
                    <span className="topic-cell topic-cell-wide">{l.minutes} min</span>
                    <span className="topic-cell topic-cell-wide" />
                    <span className="topic-cell">
                      <LessonStatusCell lessonKey={l.key} />
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {level.sets.length > 0 ? (
          <section aria-labelledby="practice-title" className="mb-12">
            <h2 id="practice-title" className="section-heading">
              Practice
            </h2>
            <ol className="topic-list">
              {level.sets.map((s, i) => (
                <li key={s.slug}>
                  <Link href={`${base}/practice/${s.slug}`} className="topic-row" prefetch>
                    <span className="topic-index">
                      <Dumbbell size={16} aria-hidden />
                      <span className="sr-only">Set {i + 1}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="topic-title">{s.title}</span>
                      <span className="topic-summary">{s.summary || s.types.map((t) => TYPE_NAMES[t] ?? t).join(" · ")}</span>
                    </span>
                    <span className="topic-cell topic-cell-wide">{s.items} questions</span>
                    <span className="topic-cell topic-cell-wide" />
                    <span className="topic-cell">
                      <SetStatusCell itemKeys={s.itemKeys} />
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {level.problems.length > 0 ? (
          <section aria-labelledby="problems-title" className="mb-12">
            <h2 id="problems-title" className="section-heading">
              Problems
            </h2>
            <ol className="topic-list">
              {level.problems.map((p, i) => (
                <li key={p.slug}>
                  <Link href={`${base}/problems/${p.slug}`} className="topic-row" prefetch>
                    <span className="topic-index">
                      <Code2 size={16} aria-hidden />
                      <span className="sr-only">Problem {i + 1}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="topic-title">{p.title}</span>
                      <span className="topic-summary">{p.summary}</span>
                    </span>
                    <span className="topic-cell topic-cell-wide">
                      <span className={`difficulty difficulty-${p.difficulty}`}>{p.difficulty}</span>
                    </span>
                    <span className="topic-cell topic-cell-wide">{p.tags.slice(0, 2).join(" · ")}</span>
                    <span className="topic-cell">
                      <ProblemStatusCell problemKey={p.key} />
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {level.checkpoint ? (
          <section aria-labelledby="checkpoint-title" className="mb-12">
            <h2 id="checkpoint-title" className="section-heading">
              Checkpoint
            </h2>
            <ol className="topic-list">
              <li>
                <Link href={`${base}/checkpoint`} className="topic-row" prefetch>
                  <span className="topic-index">
                    <Flag size={16} aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="topic-title">{level.checkpoint.title}</span>
                    <span className="topic-summary">
                      {level.checkpoint.summary || `Pass ${track.passMark}% to open the next level. You can take it any time, even to skip this level.`}
                    </span>
                  </span>
                  <span className="topic-cell topic-cell-wide">{level.checkpoint.questions} questions</span>
                  <span className="topic-cell topic-cell-wide">{level.checkpoint.minutes} min</span>
                  <span className="topic-cell">
                    <CheckpointStatusCell track={track.slug} level={level.level} />
                  </span>
                </Link>
              </li>
            </ol>
          </section>
        ) : null}

        {level.hasMistakes ? (
          <AlertRow
            href={`${base}/mistakes`}
            icon={<TriangleAlert size={18} aria-hidden />}
            tone="amber"
            title="Common mistakes"
            detail={`The traps people fall into at the ${level.label} level.`}
            action="Read"
          />
        ) : null}
      </div>
    </>
  );
}
