import { Library } from "lucide-react";
import type { Metadata } from "next";

import { LibraryGrid } from "@/components/library/LibraryGrid";
import { Breadcrumbs, PageHeader, Stat, StatStrip } from "@/components/ui";
import { getLibraryKinds } from "@/lib/api";

export const metadata: Metadata = {
  title: "Library",
  description:
    "X vs Y comparisons, an error encyclopedia, under-the-hood diagrams, system design breakdowns, tricky code, starter templates and a prerequisite map.",
};

export default async function LibraryPage() {
  const kinds = await getLibraryKinds();
  const count = new Map(kinds.map((k) => [k.kind, k.count]));
  const total = kinds.reduce((n, k) => n + k.count, 0);
  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Library" }]} />}
        icon={
          <span className="section-icon large reveal">
            <Library size={26} aria-hidden />
          </span>
        }
        title="Library"
        lead="Reference material that cuts across sections. Every entry follows a fixed format and links to the official docs."
      />
      <StatStrip label="Library in numbers">
        <Stat label="Entries" value={total} foot="across the four libraries" />
        <Stat label="Libraries" value={kinds.length || 4} foot="comparisons, errors, internals, designs" />
        <Stat label="Tools" value={4} foot="visualizer, tricky code, templates, map" />
        <Stat label="Sources" value="Official" foot="every entry links to the docs" />
      </StatStrip>
      <div className="container-ds page-body">
        <LibraryGrid count={count} />
      </div>
    </>
  );
}
