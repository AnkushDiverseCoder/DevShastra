import type { Metadata } from "next";
import Link from "next/link";

import { ProjectGrid } from "@/components/ProjectGrid";
import { getProjects } from "@/lib/api";

export const metadata: Metadata = {
  title: "Mini projects",
  description: "Production-grade mini projects with full source code. Build your own, compare, then download and plug in.",
};

export default async function ProjectsPage() {
  const projects = (await getProjects()).filter((p) => p.kind !== "TEMPLATE");
  return (
    <div className="container-ds py-10">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> <span aria-hidden>›</span> <span>Projects</span>
      </nav>
      <h1 className="page-title mt-4">Mini projects</h1>
      <p className="page-lead">
        Hard, production-grade code you can plug into real apps. Try building each one yourself first, then compare
        with the reference solution and download it.
      </p>
      {projects.length === 0 ? (
        <p className="mt-8 text-muted">Projects are being written.</p>
      ) : (
        <ProjectGrid projects={projects} />
      )}
    </div>
  );
}
