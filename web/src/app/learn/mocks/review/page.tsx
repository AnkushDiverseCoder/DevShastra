import type { Metadata } from "next";
import { Suspense } from "react";

import { ReviewLoader } from "@/components/learn/MockLoaders";
import { Skeleton } from "@/components/Skeleton";
import { Breadcrumbs, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Mock review", robots: { index: false } };

export default function MockReviewPage() {
  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[
              { label: "Learn", href: "/learn" },
              { label: "Mock tests", href: "/learn/mocks" },
              { label: "Review" },
            ]}
          />
        }
        title="Mock review"
        lead="Every answer, the solution and your time."
      />
      <div className="container-ds page-body">
        <Suspense fallback={<Skeleton />}>
          <ReviewLoader />
        </Suspense>
      </div>
    </>
  );
}
