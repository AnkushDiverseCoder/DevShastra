import { ArrowUpRight, GitBranch, PlayCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs, ButtonLink, PageHeader, Stat, StatStrip } from "@/components/ui";
import { ALGORITHMS } from "@/lib/visualizer/algorithms";

export const metadata: Metadata = {
  title: "DSA visualizer",
  description: "Watch algorithms run step by step, with the matching Java line highlighted. Try your own input.",
};

export default function VisualizerIndex() {
  const groups = new Map<string, typeof ALGORITHMS>();
  for (const a of ALGORITHMS) groups.set(a.category, [...(groups.get(a.category) ?? []), a]);
  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Library", href: "/library" }, { label: "DSA visualizer" }]} />}
        icon={
          <span className="section-icon large reveal">
            <PlayCircle size={26} aria-hidden />
          </span>
        }
        title="DSA visualizer"
        actions={
          <ButtonLink href="/git/visualizer" icon={<GitBranch size={16} aria-hidden />}>
            Git visualizer
          </ButtonLink>
        }
      />
      <StatStrip label="Visualizer in numbers">
        <Stat label="Algorithms" value={ALGORITHMS.length} foot="each step explained" />
        <Stat label="Categories" value={groups.size} foot={[...groups.keys()].join(" · ")} />
        <Stat label="Code" value="Java" foot="the running line is highlighted" />
      </StatStrip>
      <div className="container-ds page-body">
        <ul className="stagger grid gap-4 sm:grid-cols-2">
          {ALGORITHMS.map((a) => (
            <li key={a.slug}>
              <Link href={`/visualizer/${a.slug}`} className="project-card shine h-full" prefetch>
                <span className="flex flex-wrap items-center gap-2">
                  <span className="badge badge-type">{a.category}</span>
                  <span className="chip">{a.time}</span>
                </span>
                <span className="project-title">{a.title}</span>
                <span className="text-sm text-muted">{a.summary}</span>
                <span className="card-foot">
                  <span className="text-sm text-muted">Space {a.space}</span>
                  <span className="go" aria-hidden>
                    <ArrowUpRight size={16} />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
