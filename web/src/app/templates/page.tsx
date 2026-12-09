import type { Metadata } from "next";
import Link from "next/link";

import { ProjectGrid } from "@/components/ProjectGrid";
import { getProjects } from "@/lib/api";

export const metadata: Metadata = {
  title: "Starter templates",
  description:
    "Production-ready starting points: Spring Boot + Next.js, Next.js API routes, Next.js + Express. Security, config, Docker and CI already wired.",
};

export default async function TemplatesPage() {
  const templates = (await getProjects()).filter((p) => p.kind === "TEMPLATE");
  return (
    <div className="container-ds py-10">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> <span aria-hidden>›</span> <Link href="/library">Library</Link>{" "}
        <span aria-hidden>›</span> <span>Starter templates</span>
      </nav>
      <h1 className="page-title mt-4">Starter templates</h1>
      <p className="page-lead">
        Skeletons to start a real app from: project layout, config per environment, security, logging, health checks,
        Docker and CI already set up. Download, rename, build your feature.
      </p>
      {templates.length === 0 ? (
        <p className="mt-8 text-muted">
          Templates are being prepared: Spring Boot + Next.js, Next.js with API routes, and Next.js + Express.
        </p>
      ) : (
        <ProjectGrid projects={templates} />
      )}
    </div>
  );
}
