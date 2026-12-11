import { UserRound } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { MeDashboard } from "@/components/learn/MeDashboard";
import { Skeleton } from "@/components/Skeleton";
import { PageHeader } from "@/components/ui";
import { getLearnIndex, getTracks } from "@/lib/learn/api";

export const metadata: Metadata = { title: "My learning", robots: { index: false } };

export default function MePage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <MeView />
    </Suspense>
  );
}

async function MeView() {
  const [tracks, index] = await Promise.all([getTracks(), getLearnIndex()]);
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
      <MeDashboard tracks={tracks} index={index} />
    </>
  );
}
