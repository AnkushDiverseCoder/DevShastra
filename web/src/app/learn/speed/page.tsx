import type { Metadata } from "next";
import { Suspense } from "react";

import { NoticeBar } from "@/components/learn/NoticeBar";
import { SpeedDrill } from "@/components/learn/SpeedDrill";
import { Skeleton } from "@/components/Skeleton";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { getSpeedTargets } from "@/lib/learn/api";

export const metadata: Metadata = {
  title: "Speed drill",
  description: "Timed questions on one topic, with a target time per question.",
};

export default function SpeedPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <SpeedView />
    </Suspense>
  );
}

async function SpeedView() {
  const targets = await getSpeedTargets();
  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Learn", href: "/learn" }, { label: "Speed drill" }]} />}
        title="Speed drill"
        lead="One topic, a target time per question."
      />
      <div className="container-ds page-body">
        <NoticeBar />
        <Suspense fallback={<Skeleton />}>
          <SpeedDrill targets={targets} />
        </Suspense>
      </div>
    </>
  );
}
