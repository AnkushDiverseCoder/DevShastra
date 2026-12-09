import type { MetadataRoute } from "next";

import { getSitemap } from "@/lib/api";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.SITE_URL ?? "http://localhost:3000";
  const { sections, topics, projects } = await getSitemap();
  return [
    { url: base, priority: 1 },
    { url: `${base}/projects`, priority: 0.7 },
    ...sections.map((s) => ({ url: `${base}/${s}`, priority: 0.8 })),
    ...topics.map((t) => ({ url: `${base}/${t.sectionSlug}/${t.slug}`, priority: 0.9 })),
    ...topics.map((t) => ({ url: `${base}/${t.sectionSlug}/${t.slug}/cheatsheet`, priority: 0.6 })),
    ...projects.map((p) => ({ url: `${base}/projects/${p}`, priority: 0.7 })),
  ];
}
