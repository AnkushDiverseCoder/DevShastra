import type { Metadata } from "next";
import { Suspense } from "react";

import { NoticeBar } from "@/components/learn/NoticeBar";
import { PlanBuilder, type PlanTrack } from "@/components/learn/StudyPlan";
import { Skeleton } from "@/components/Skeleton";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { getTrack, getTracks } from "@/lib/learn/api";
import { trackTasks } from "@/lib/learn/plan";

export const metadata: Metadata = { title: "Study plan", robots: { index: false } };

export default function PlanPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <PlanView />
    </Suspense>
  );
}

async function PlanView() {
  const summaries = (await getTracks()).filter((t) => t.lessons + t.items + t.problems > 0);
  const details = await Promise.all(summaries.map((t) => getTrack(t.slug)));
  const tracks: PlanTrack[] = details.flatMap((t) => (t ? [{ slug: t.slug, title: t.title, tasks: trackTasks(t) }] : []));
  return (
    <>
      <PageHeader eyebrow={<Breadcrumbs items={[{ label: "Learn", href: "/learn" }, { label: "Study plan" }]} />} title="Study plan" />
      <div className="container-ds page-body">
        <NoticeBar />
        <PlanBuilder tracks={tracks} />
      </div>
    </>
  );
}
