import { GraduationCap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { StudyLinks } from "@/components/learn/StudyLinks";
import { TodayPanel } from "@/components/learn/StudyPlan";
import { LessonsRing } from "@/components/learn/LearnProgress";
import { NoticeBar } from "@/components/learn/NoticeBar";
import { SectionIcon } from "@/components/SectionIcon";
import { Skeleton } from "@/components/Skeleton";
import { PageHeader, Stat, StatStrip } from "@/components/ui";
import { getLearnIndex, getTracks } from "@/lib/learn/api";

export const metadata: Metadata = {
  title: "Learn",
  description: "Tracks from Basic to Interview-ready, with practice, progress and a mistake notebook.",
};

export default function LearnPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <LearnView />
    </Suspense>
  );
}

async function LearnView() {
  const [tracks, index] = await Promise.all([getTracks(), getLearnIndex()]);
  const lessons = tracks.reduce((n, t) => n + t.lessons, 0);
  const items = tracks.reduce((n, t) => n + t.items, 0);
  const byTrack = new Map<string, string[]>();
  for (const e of index) if (e.kind === "lesson") byTrack.set(e.track, [...(byTrack.get(e.track) ?? []), e.key]);

  return (
    <>
      <PageHeader
        icon={
          <span className="section-icon large reveal">
            <GraduationCap size={26} aria-hidden />
          </span>
        }
        title="Learn"
        lead="Follow a track from Basic to Interview-ready."
      />
      <StatStrip label="Portal in numbers">
        <Stat label="Tracks" value={tracks.length} foot="each with four levels" />
        <Stat label="Lessons" value={lessons} foot="written so far" />
        <Stat label="Practice questions" value={items} foot="instant feedback" />
      </StatStrip>
      <div className="container-ds page-body">
        <NoticeBar />
        <TodayPanel trackTitles={Object.fromEntries(tracks.map((t) => [t.slug, t.title]))} />
        <StudyLinks />
        <ul className="section-grid stagger">
          {tracks.map((t) => (
            <li key={t.slug}>
              <Link href={`/learn/${t.slug}`} className="section-card" prefetch>
                <span className="track-card-head">
                  <span className="section-icon">
                    <SectionIcon name={t.icon} />
                  </span>
                  {t.lessons > 0 ? <LessonsRing keys={byTrack.get(t.slug) ?? []} size={44} label={`${t.title} progress`} /> : null}
                </span>
                <span className="section-title mt-3">{t.title}</span>
                <span className="section-tagline">{t.tagline}</span>
                <span className="track-levels">
                  {t.levels.map((l) => (
                    <span key={l.level} className={`level-chip ${l.lessons + l.items > 0 ? "has-content" : ""}`}>
                      {l.label}
                    </span>
                  ))}
                </span>
                <span className="card-foot">
                  {t.lessons > 0 ? `${t.lessons} lessons · ${t.items} questions` : "Roadmap ready, lessons coming"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
