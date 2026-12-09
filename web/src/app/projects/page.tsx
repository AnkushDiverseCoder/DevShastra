import type { Metadata } from "next";
import Link from "next/link";

import { getProjects } from "@/lib/api";

export const metadata: Metadata = {
  title: "Mini projects",
  description: "Production-grade mini projects with full source code. Build your own, compare, then download and plug in.",
};

export default async function ProjectsPage() {
  const projects = await getProjects();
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
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {projects.map((p) => (
            <li key={p.slug}>
              <Link href={`/projects/${p.slug}`} className="project-card h-full" prefetch>
                <span className="flex flex-wrap items-center gap-2">
                  <span className={`badge badge-${p.level.toLowerCase()}`}>{p.level.toLowerCase()}</span>
                  {p.status === "DRAFT" ? <span className="badge badge-draft">Draft</span> : null}
                </span>
                <span className="project-title">{p.title}</span>
                <span className="text-sm text-muted">{p.summary}</span>
                <span className="mt-auto flex flex-wrap gap-1.5 pt-3">
                  {p.stack.map((s) => (
                    <span key={s} className="chip">
                      {s}
                    </span>
                  ))}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
