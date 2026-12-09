import { Code2, GitFork, LayoutTemplate, PlayCircle } from "lucide-react";
import Link from "next/link";

import { SectionIcon } from "@/components/SectionIcon";
import { LIBRARIES } from "@/lib/labels";
import { ENTRY_KINDS } from "@/lib/types";

export function LibraryGrid({ count }: { count: Map<string, number> }) {
  const extras = [
    { href: "/visualizer", label: "DSA visualizer", blurb: "Watch algorithms run step by step with the Java line highlighted.", Icon: PlayCircle },
    { href: "/tricky-code", label: "Tricky code", blurb: "Predict-the-output puzzles from every topic, in one place.", Icon: Code2 },
    { href: "/templates", label: "Starter templates", blurb: "Production-ready project skeletons to start a new app from.", Icon: LayoutTemplate },
    { href: "/map", label: "Prerequisite map", blurb: "Which topic to read before which, across all sections.", Icon: GitFork },
  ];
  return (
    <ul className="section-grid mt-8">
      {ENTRY_KINDS.map((k) => {
        const n = count.get(k) ?? 0;
        return (
          <li key={k}>
            <Link href={`/${k}`} className="section-card" prefetch>
              <div className="flex items-start gap-3">
                <span className="section-icon">
                  <SectionIcon name={LIBRARIES[k].icon} />
                </span>
                <h3 className="section-title">{LIBRARIES[k].label}</h3>
              </div>
              <p className="section-tagline">{LIBRARIES[k].blurb}</p>
              <div className="mt-auto pt-4">
                {n > 0 ? (
                  <span className="text-sm text-muted">
                    {n} {n === 1 ? "entry" : "entries"}
                  </span>
                ) : (
                  <span className="badge badge-soon">Coming soon</span>
                )}
              </div>
            </Link>
          </li>
        );
      })}
      {extras.map(({ href, label, blurb, Icon }) => (
        <li key={href}>
          <Link href={href} className="section-card" prefetch>
            <div className="flex items-start gap-3">
              <span className="section-icon">
                <Icon size={22} aria-hidden />
              </span>
              <h3 className="section-title">{label}</h3>
            </div>
            <p className="section-tagline">{blurb}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
