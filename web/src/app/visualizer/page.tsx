import type { Metadata } from "next";
import Link from "next/link";

import { ALGORITHMS } from "@/lib/visualizer/algorithms";

export const metadata: Metadata = {
  title: "DSA visualizer",
  description: "Watch algorithms run step by step, with the matching Java line highlighted. Try your own input.",
};

export default function VisualizerIndex() {
  const groups = new Map<string, typeof ALGORITHMS>();
  for (const a of ALGORITHMS) groups.set(a.category, [...(groups.get(a.category) ?? []), a]);
  return (
    <div className="container-ds py-10">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> <span aria-hidden>›</span> <Link href="/library">Library</Link>{" "}
        <span aria-hidden>›</span> <span>DSA visualizer</span>
      </nav>
      <h1 className="page-title mt-4">DSA visualizer</h1>
      <p className="page-lead">
        See how an algorithm runs: every step is animated, explained in one line, and matched to the Java line that
        does it. Use the example or your own numbers.
      </p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {ALGORITHMS.map((a) => (
          <li key={a.slug}>
            <Link href={`/visualizer/${a.slug}`} className="project-card h-full" prefetch>
              <span className="flex flex-wrap items-center gap-2">
                <span className="badge badge-type">{a.category}</span>
                <span className="chip">{a.time}</span>
              </span>
              <span className="project-title">{a.title}</span>
              <span className="text-sm text-muted">{a.summary}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
