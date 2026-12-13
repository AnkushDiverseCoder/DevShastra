import type { Metadata } from "next";
import { Suspense } from "react";

import { CustomMock } from "@/components/learn/MockLoaders";
import { NoticeBar } from "@/components/learn/NoticeBar";
import { Skeleton } from "@/components/Skeleton";
import { Breadcrumbs, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Custom mock", robots: { index: false } };

export default function CustomMockPage() {
  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[
              { label: "Learn", href: "/learn" },
              { label: "Mock tests", href: "/learn/mocks" },
              { label: "Custom mock" },
            ]}
          />
        }
        title="Custom mock"
        lead="Questions picked from the tracks you chose."
      />
      <div className="container-ds page-body">
        <NoticeBar />
        <Suspense fallback={<Skeleton />}>
          <CustomMock />
        </Suspense>
      </div>
    </>
  );
}
