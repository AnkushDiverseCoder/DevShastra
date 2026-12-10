import { GitFork } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Mermaid } from "@/components/mdx/Mermaid";
import { StatusDot } from "@/components/progress/Progress";
import { Breadcrumbs, EmptyState, PageHeader, Stat, StatStrip } from "@/components/ui";
import { getPrerequisiteMap } from "@/lib/api";
import type { MapNode } from "@/lib/types";

export const metadata: Metadata = {
  title: "Prerequisite map",
  description: "Which topic to read before which, across every DevShastra section.",
};

/** Mermaid labels: quotes and brackets would end the label early. */
const label = (s: string) => s.replace(/["[\]{}()<>]/g, " ").trim();

function chart(nodes: MapNode[], edges: Array<{ from: string; to: string }>) {
  const id = new Map(nodes.map((n, i) => [n.key, `t${i}`]));
  const linked = new Set(edges.flatMap((e) => [e.from, e.to]));
  const lines = ["flowchart LR"];
  const bySection = new Map<string, MapNode[]>();
  for (const n of nodes.filter((n) => linked.has(n.key))) {
    bySection.set(n.sectionSlug, [...(bySection.get(n.sectionSlug) ?? []), n]);
  }
  let s = 0;
  for (const group of bySection.values()) {
    lines.push(`  subgraph s${s++}["${label(group[0].sectionTitle)}"]`);
    for (const n of group) lines.push(`    ${id.get(n.key)}["${label(n.title)}"]`);
    lines.push("  end");
  }
  for (const e of edges) lines.push(`  ${id.get(e.from)} --> ${id.get(e.to)}`);
  return lines.join("\n");
}

export default async function MapPage() {
  const { nodes, edges } = await getPrerequisiteMap();
  const titles = new Map(nodes.map((n) => [n.key, n]));
  const needs = new Map<string, MapNode[]>();
  for (const e of edges) needs.set(e.to, [...(needs.get(e.to) ?? []), titles.get(e.from)!]);
  const sections = new Map<string, MapNode[]>();
  for (const n of nodes) sections.set(n.sectionSlug, [...(sections.get(n.sectionSlug) ?? []), n]);

  const linked = new Set(edges.flatMap((e) => [e.from, e.to])).size;

  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Library", href: "/library" }, { label: "Prerequisite map" }]} />}
        icon={
          <span className="section-icon large reveal">
            <GitFork size={26} aria-hidden />
          </span>
        }
        title="Prerequisite map"
        lead="What to read before what. An arrow from A to B means: read A first. The dot shows your progress (saved in this browser)."
      />
      {nodes.length > 0 ? (
        <StatStrip label="Map in numbers">
          <Stat label="Topics" value={nodes.length} foot={`in ${sections.size} ${sections.size === 1 ? "section" : "sections"}`} />
          <Stat label="Links" value={edges.length} foot="read-this-first arrows" />
          <Stat label="Connected" value={linked} rest={` / ${nodes.length}`} foot="topics with a prerequisite link" />
        </StatStrip>
      ) : null}
      <div className="container-ds page-body">
      {nodes.length === 0 ? (
        <EmptyState icon={<GitFork size={26} className="text-[var(--primary)]" aria-hidden />} title="The map fills in as topics are published" />
      ) : (
        <>
          {edges.length > 0 ? (
            <div className="panel overflow-x-auto">
              <Mermaid chart={chart(nodes, edges)} />
            </div>
          ) : null}
          <div className="map-lanes mt-8">
            {[...sections.values()].map((group) => (
              <section key={group[0].sectionSlug} className="panel min-w-0" aria-label={group[0].sectionTitle}>
                <h2 className="aside-title">
                  <Link href={`/${group[0].sectionSlug}`}>{group[0].sectionTitle}</Link>
                </h2>
                <ol className="mt-2 grid gap-1">
                  {group.map((n) => (
                    <li key={n.key}>
                      <Link href={`/${n.key}`} className="map-topic">
                        <StatusDot topicKey={n.key} />
                        <span className="min-w-0">
                          <span className="block font-medium">{n.title}</span>
                          {needs.has(n.key) ? (
                            <span className="block text-xs text-muted">
                              After: {needs.get(n.key)!.map((p) => p.title).join(", ")}
                            </span>
                          ) : null}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        </>
      )}
      </div>
    </>
  );
}
