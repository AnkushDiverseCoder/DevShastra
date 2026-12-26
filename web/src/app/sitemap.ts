import type { MetadataRoute } from "next";

import { getSitemap, getTrickyTopics } from "@/lib/api";
import { getLearnIndex, getTracks } from "@/lib/learn/api";
import { ALGORITHMS } from "@/lib/visualizer/algorithms";

/** Practice sets and problems have their own folder; lessons sit directly under the level. */
const FOLDER = { lesson: "", set: "practice/", problem: "problems/" } as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.SITE_URL ?? "http://localhost:3000";
  const [{ sections, topics, projects, entries }, tricky, tracks, index] = await Promise.all([
    getSitemap(),
    getTrickyTopics(),
    getTracks(),
    getLearnIndex(),
  ]);
  return [
    { url: base, priority: 1 },
    { url: `${base}/projects`, priority: 0.7 },
    { url: `${base}/templates`, priority: 0.6 },
    { url: `${base}/library`, priority: 0.7 },
    ...["compare", "errors", "internals", "breakdowns"].map((k) => ({ url: `${base}/${k}`, priority: 0.7 })),
    { url: `${base}/tricky-code`, priority: 0.6 },
    ...tricky.map((t) => ({ url: `${base}/tricky-code/${t.sectionSlug}/${t.topicSlug}`, priority: 0.5 })),
    { url: `${base}/map`, priority: 0.6 },
    { url: `${base}/visualizer`, priority: 0.7 },
    { url: `${base}/git`, priority: 0.7 },
    { url: `${base}/git/visualizer`, priority: 0.7 },
    ...ALGORITHMS.map((a) => ({ url: `${base}/visualizer/${a.slug}`, priority: 0.6 })),
    ...sections.map((s) => ({ url: `${base}/${s}`, priority: 0.8 })),
    ...topics.map((t) => ({ url: `${base}/${t.sectionSlug}/${t.slug}`, priority: 0.9 })),
    ...topics.map((t) => ({ url: `${base}/${t.sectionSlug}/${t.slug}/cheatsheet`, priority: 0.6 })),
    ...projects.map((p) => ({ url: `${base}/projects/${p}`, priority: 0.7 })),
    ...entries.map((e) => ({ url: `${base}/${e}`, priority: 0.8 })),
    { url: `${base}/learn`, priority: 0.9 },
    ...tracks.map((t) => ({ url: `${base}/learn/${t.slug}`, priority: 0.8 })),
    ...index.map((e) => {
      const [t, l, slug] = e.key.split("/");
      return { url: `${base}/learn/${t}/${l}/${FOLDER[e.kind]}${slug}`, priority: 0.7 };
    }),
  ];
}
