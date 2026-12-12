import type { Metadata } from "next";

import { NoticeBar } from "@/components/learn/NoticeBar";
import { RevisionRunner } from "@/components/learn/RevisionRunner";
import { Breadcrumbs, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Revision", robots: { index: false } };

export default function RevisionPage() {
  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Learn", href: "/learn" }, { label: "Revision" }]} />}
        title="Revision"
        lead="Cards come back on the day you are about to forget them."
      />
      <div className="container-ds page-body">
        <NoticeBar />
        <RevisionRunner />
      </div>
    </>
  );
}
