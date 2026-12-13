import { ArrowUpRight, Code2, GitFork, LayoutTemplate, PlayCircle } from "lucide-react";
import Link from "next/link";

import { SectionIcon } from "@/components/SectionIcon";
import { LIBRARIES } from "@/lib/labels";
import { ENTRY_KINDS } from "@/lib/types";

/** headingLevel: 2 where the grid sits right under the page title, 3 under a section heading. */
export function LibraryGrid({ count, headingLevel = 3 }: { count: Map<string, number>; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const extras = [
    { href: "/visualizer", label: "DSA visualizer", blurb: "Watch algorithms run step by step with the Java line highlighted.", Icon: PlayCircle },
    { href: "/tricky-code", label: "Tricky code", blurb: "Predict-the-output puzzles from every topic, in one place.", Icon: Code2 },
    { href: "/templates", label: "Starter templates", blurb: "Production-ready project skeletons to start a new app from.", Icon: LayoutTemplate },
    { href: "/map", label: "Prerequisite map", blurb: "Which topic to read before which, across all sections.", Icon: GitFork },
  ];
  return (
    <ul className="section-grid stagger">
      {ENTRY_KINDS.map((k) => {
        const n = count.get(k) ?? 0;
        return (
          <li key={k}>
            <Link href={`/${k}`} className="section-card" prefetch>
              <div className="flex items-start gap-3">
                <span className="section-icon">
                  <SectionIcon name={LIBRARIES[k].icon} />
                </span>
                <Heading className="section-title">{LIBRARIES[k].label}</Heading>
              </div>
              <p className="section-tagline">{LIBRARIES[k].blurb}</p>
              <div className="card-foot">
                {n > 0 ? (
                  <span>
                    {n} {n === 1 ? "entry" : "entries"}
                  </span>
                ) : (
                  <span className="badge badge-soon">Coming soon</span>
                )}
                <span className="go" aria-hidden><ArrowUpRight size={16} /></span>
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
              <Heading className="section-title">{label}</Heading>
            </div>
            <p className="section-tagline">{blurb}</p>
            <div className="card-foot">
              <span>Open</span>
              <span className="go" aria-hidden><ArrowUpRight size={16} /></span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
