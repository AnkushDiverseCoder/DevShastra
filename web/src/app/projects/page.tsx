import { FolderCode, NotebookPen } from "lucide-react";
import type { Metadata } from "next";

import { ProjectGrid } from "@/components/ProjectGrid";
import { Breadcrumbs, EmptyState, PageHeader, Stat, StatStrip } from "@/components/ui";
import { getProjects } from "@/lib/api";

export const metadata: Metadata = {
  title: "Mini projects",
  description: "Production-grade mini projects with full source code. Build your own, compare, then download and plug in.",
};

export default async function ProjectsPage() {
  const projects = (await getProjects()).filter((p) => p.kind !== "TEMPLATE");
  const withCode = projects.filter((p) => p.hasCode).length;
  const stacks = new Set(projects.flatMap((p) => p.stack)).size;
  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Projects" }]} />}
        icon={
          <span className="section-icon large reveal">
            <FolderCode size={26} aria-hidden />
          </span>
        }
        title="Mini projects"
        lead="Hard, production-grade code you can plug into real apps. Try building each one yourself first, then compare with the reference solution and download it."
      />
      {projects.length > 0 ? (
        <StatStrip label="Projects in numbers">
          <Stat label="Projects" value={projects.length} foot="each with a written brief" />
          <Stat label="Full source" value={withCode} rest={` / ${projects.length}`} foot="download as a ZIP" />
          <Stat label="Technologies" value={stacks} foot="in the reference solutions" />
        </StatStrip>
      ) : null}
      <div className="container-ds page-body">
        {projects.length === 0 ? (
          <EmptyState icon={<NotebookPen size={26} className="text-[var(--primary)]" aria-hidden />} title="Projects are being written" />
        ) : (
          <ProjectGrid projects={projects} />
        )}
      </div>
    </>
  );
}
