import type { Metadata } from "next";
import { Suspense } from "react";

import { MockComposer } from "@/components/learn/MockComposer";
import { Skeleton } from "@/components/Skeleton";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { getTracks } from "@/lib/learn/api";

export const metadata: Metadata = { title: "Build a mock", description: "Pick tracks, levels, counts and timers for your own mock test." };

export default function ComposePage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <ComposeView />
    </Suspense>
  );
}

async function ComposeView() {
  const tracks = await getTracks();
  const options = tracks
    .filter((t) => t.items > 0 || t.levels.some((l) => l.problems > 0))
    .map((t) => ({ slug: t.slug, title: t.title, levels: t.levels.map((l) => ({ level: l.level, label: l.label, items: l.items, problems: l.problems })) }));
  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[
              { label: "Learn", href: "/learn" },
              { label: "Mock tests", href: "/learn/mocks" },
              { label: "Build a mock" },
            ]}
          />
        }
        title="Build a mock"
        lead="Mix questions and problems from any track, with your own timers."
      />
      <div className="container-ds page-body">
        <MockComposer tracks={options} />
      </div>
    </>
  );
}
