import { LayoutTemplate, NotebookPen } from "lucide-react";
import type { Metadata } from "next";

import { ProjectGrid } from "@/components/ProjectGrid";
import { Breadcrumbs, EmptyState, PageHeader, Stat, StatStrip } from "@/components/ui";
import { getProjects } from "@/lib/api";

export const metadata: Metadata = {
  title: "Starter templates",
  description:
    "Production-ready starting points: Spring Boot + Next.js, Next.js API routes, Next.js + Express. Security, config, Docker and CI already wired.",
};

export default async function TemplatesPage() {
  const templates = (await getProjects()).filter((p) => p.kind === "TEMPLATE");
  const withCode = templates.filter((p) => p.hasCode).length;
  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Library", href: "/library" }, { label: "Starter templates" }]} />}
        icon={
          <span className="section-icon large reveal">
            <LayoutTemplate size={26} aria-hidden />
          </span>
        }
        title="Starter templates"
        lead="Skeletons to start a real app from: project layout, config per environment, security, logging, health checks, Docker and CI already set up. Download, rename, build your feature."
      />
      {templates.length > 0 ? (
        <StatStrip label="Templates in numbers">
          <Stat label="Templates" value={templates.length} foot="pick the stack you need" />
          <Stat label="Ready to download" value={withCode} rest={` / ${templates.length}`} foot="ZIP with the full source" />
          <Stat label="Licence" value="MIT" foot="use them in any project" />
        </StatStrip>
      ) : null}
      <div className="container-ds page-body">
        {templates.length === 0 ? (
          <EmptyState icon={<NotebookPen size={26} className="text-[var(--primary)]" aria-hidden />} title="Templates are being prepared">
            Spring Boot + Next.js, Next.js with API routes, and Next.js + Express.
          </EmptyState>
        ) : (
          <ProjectGrid projects={templates} />
        )}
      </div>
    </>
  );
}
