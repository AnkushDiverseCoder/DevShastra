import type { MetadataRoute } from "next";

import { getSitemap } from "@/lib/api";
import { ALGORITHMS } from "@/lib/visualizer/algorithms";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.SITE_URL ?? "http://localhost:3000";
  const { sections, topics, projects, entries } = await getSitemap();
  return [
    { url: base, priority: 1 },
    { url: `${base}/projects`, priority: 0.7 },
    { url: `${base}/templates`, priority: 0.6 },
    { url: `${base}/library`, priority: 0.7 },
    ...["compare", "errors", "internals", "breakdowns"].map((k) => ({ url: `${base}/${k}`, priority: 0.7 })),
    { url: `${base}/tricky-code`, priority: 0.6 },
    { url: `${base}/map`, priority: 0.6 },
    { url: `${base}/visualizer`, priority: 0.7 },
    ...ALGORITHMS.map((a) => ({ url: `${base}/visualizer/${a.slug}`, priority: 0.6 })),
    ...sections.map((s) => ({ url: `${base}/${s}`, priority: 0.8 })),
    ...topics.map((t) => ({ url: `${base}/${t.sectionSlug}/${t.slug}`, priority: 0.9 })),
    ...topics.map((t) => ({ url: `${base}/${t.sectionSlug}/${t.slug}/cheatsheet`, priority: 0.6 })),
    ...projects.map((p) => ({ url: `${base}/projects/${p}`, priority: 0.7 })),
    ...entries.map((e) => ({ url: `${base}/${e}`, priority: 0.8 })),
  ];
}
