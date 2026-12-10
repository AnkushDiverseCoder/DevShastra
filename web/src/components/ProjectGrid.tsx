import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import type { ProjectSummary } from "@/lib/types";

export function ProjectGrid({ projects }: { projects: ProjectSummary[] }) {
  return (
      <ul className="stagger mt-8 grid gap-4 sm:grid-cols-2">
        {projects.map((p) => (
          <li key={p.slug}>
            <Link href={`/projects/${p.slug}`} className="project-card shine h-full" prefetch>
              <span className="flex flex-wrap items-center gap-2">
                <span className={`badge badge-${p.level.toLowerCase()}`}>{p.level.toLowerCase()}</span>
                {p.status === "DRAFT" ? <span className="badge badge-draft">Draft</span> : null}
              </span>
              <span className="project-title">{p.title}</span>
              <span className="text-sm text-muted">{p.summary}</span>
              <span className="card-foot">
                <span className="flex flex-wrap gap-1.5">
                  {p.stack.map((s) => (
                    <span key={s} className="chip">
                      {s}
                    </span>
                  ))}
                </span>
                <span className="go" aria-hidden><ArrowUpRight size={16} /></span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
  );
}
