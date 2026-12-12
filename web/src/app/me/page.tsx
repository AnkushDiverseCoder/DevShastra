import { UserRound } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { MeDashboard } from "@/components/learn/MeDashboard";
import { Skeleton } from "@/components/Skeleton";
import { PageHeader } from "@/components/ui";
import { getLearnIndex, getTargets, getTrack, getTracks } from "@/lib/learn/api";
import type { MasteryTrack } from "@/lib/learn/stats";

export const metadata: Metadata = { title: "My learning", robots: { index: false } };

export default function MePage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <MeView />
    </Suspense>
  );
}

async function MeView() {
  const [tracks, index, targets] = await Promise.all([getTracks(), getLearnIndex(), getTargets()]);
  const details = await Promise.all(tracks.map((t) => getTrack(t.slug)));
  // Keys only: enough to work out mastery and readiness in the browser.
  const mastery: MasteryTrack[] = details.flatMap((t) =>
    t
      ? [
          {
            slug: t.slug,
            title: t.title,
            levels: t.levels.map((l) => ({
              level: l.level,
              label: l.label,
              lessons: l.lessons.map((x) => x.key),
              items: l.sets.flatMap((x) => x.itemKeys),
              problems: l.problems.map((x) => x.key),
              checkpoint: l.checkpoint ? `${t.slug}/${l.level}` : null,
            })),
          },
        ]
      : [],
  );
  return (
    <>
      <PageHeader
        icon={
          <span className="section-icon large">
            <UserRound size={26} aria-hidden />
          </span>
        }
        title="My learning"
      />
      <MeDashboard tracks={tracks} index={index} mastery={mastery} targets={targets} />
    </>
  );
}
