import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import type {
  Cheatsheet,
  ProjectDetail,
  ProjectSummary,
  Question,
  SectionDetail,
  SectionSummary,
  Sitemap,
  TopicDetail,
} from "./types";

/**
 * Data layer for public pages. Every function is cached with the longest lifetime and tagged,
 * so pages are served from cache and the API is only called again when the admin changes
 * something (the API then calls /internal/revalidate with the matching tags).
 *
 * Tags: "content" (everything), "sections", "section:<slug>", "topic:<section>/<topic>",
 * "projects", "project:<slug>", "sitemap".
 */

const API = process.env.API_INTERNAL_URL ?? "http://localhost:8080";

/** During `next build` inside Docker the API is usually not reachable. Pages are then rebuilt on start-up. */
const OFFLINE = process.env.DEVSHASTRA_OFFLINE_BUILD === "1";

async function get<T>(path: string): Promise<T | null> {
  if (OFFLINE) return null;
  const res = await fetch(API + path, { headers: { accept: "application/json" } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status} for ${path}`);
  return (await res.json()) as T;
}

export async function getSections() {
  "use cache";
  cacheLife("max");
  cacheTag("content", "sections");
  return (await get<SectionSummary[]>("/api/sections")) ?? [];
}

export async function getSection(slug: string) {
  "use cache";
  cacheLife("max");
  cacheTag("content", `section:${slug}`);
  return get<SectionDetail>(`/api/sections/${encodeURIComponent(slug)}`);
}

export async function getTopic(section: string, topic: string) {
  "use cache";
  cacheLife("max");
  cacheTag("content", `topic:${section}/${topic}`);
  return get<TopicDetail>(`/api/topics/${encodeURIComponent(section)}/${encodeURIComponent(topic)}`);
}

export async function getQuestions(section: string, topic: string) {
  "use cache";
  cacheLife("max");
  cacheTag("content", `topic:${section}/${topic}`);
  return (
    (await get<Question[]>(
      `/api/topics/${encodeURIComponent(section)}/${encodeURIComponent(topic)}/questions`,
    )) ?? []
  );
}

export async function getCheatsheet(section: string, topic: string) {
  "use cache";
  cacheLife("max");
  cacheTag("content", `topic:${section}/${topic}`);
  return get<Cheatsheet>(
    `/api/topics/${encodeURIComponent(section)}/${encodeURIComponent(topic)}/cheatsheet`,
  );
}

export async function getProjects() {
  "use cache";
  cacheLife("max");
  cacheTag("content", "projects");
  return (await get<ProjectSummary[]>("/api/projects")) ?? [];
}

export async function getProject(slug: string) {
  "use cache";
  cacheLife("max");
  cacheTag("content", `project:${slug}`);
  return get<ProjectDetail>(`/api/projects/${encodeURIComponent(slug)}`);
}

export async function getSitemap() {
  "use cache";
  cacheLife("max");
  cacheTag("content", "sitemap");
  return (await get<Sitemap>("/api/sitemap")) ?? { sections: [], topics: [], projects: [] };
}

/** Placeholder param used when the API is unreachable at build time (see Next.js docs on empty generateStaticParams). */
export const PLACEHOLDER = "__placeholder__";
