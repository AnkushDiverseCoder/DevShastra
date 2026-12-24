import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { type Source, uniqueSources } from "@/lib/sources";

import type { MockSummary, MockView, SpeedTarget } from "./mocks";
import type { Target } from "./stats";
import type { CheckpointView, IndexEntry, LessonDetail, MistakesPage, PracticeSetDetail, Problem, TrackDetail, TrackSummary } from "./types";

/**
 * Portal content for public pages, cached like the library (see ../api.ts).
 * Tags: "content" and "learn" for everything here, so a track re-sync refreshes every portal page.
 */

const API = process.env.API_INTERNAL_URL ?? "http://localhost:8080";
const OFFLINE = process.env.DEVSHASTRA_OFFLINE_BUILD === "1";

async function get<T>(path: string): Promise<T | null> {
  if (OFFLINE) return null;
  const res = await fetch(API + path, { headers: { accept: "application/json" } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status} for ${path}`);
  return (await res.json()) as T;
}

const e = encodeURIComponent;

export async function getTracks() {
  "use cache";
  cacheLife("max");
  cacheTag("content", "learn");
  return (await get<TrackSummary[]>("/api/tracks")) ?? [];
}

export async function getTrack(slug: string) {
  "use cache";
  cacheLife("max");
  cacheTag("content", "learn");
  return get<TrackDetail>(`/api/tracks/${e(slug)}`);
}

export async function getCheckpoint(track: string, level: string) {
  "use cache";
  cacheLife("max");
  cacheTag("content", "learn");
  return get<CheckpointView>(`/api/tracks/${e(track)}/${e(level)}/checkpoint`);
}

export async function getLesson(track: string, level: string, slug: string) {
  "use cache";
  cacheLife("max");
  cacheTag("content", "learn");
  return get<LessonDetail>(`/api/tracks/${e(track)}/${e(level)}/lessons/${e(slug)}`);
}

/** Every docs link of a level's lessons. */
export async function getLevelSources(track: string, level: string): Promise<Source[]> {
  const detail = await getTrack(track);
  const lessons = detail?.levels.find((l) => l.level === level)?.lessons ?? [];
  const pages = await Promise.all(lessons.map((l) => getLesson(track, level, l.slug)));
  return uniqueSources(pages.flatMap((p) => p?.docs ?? []));
}

export async function getPracticeSet(track: string, level: string, slug: string) {
  "use cache";
  cacheLife("max");
  cacheTag("content", "learn");
  return get<PracticeSetDetail>(`/api/tracks/${e(track)}/${e(level)}/practice/${e(slug)}`);
}

export async function getProblem(track: string, level: string, slug: string) {
  "use cache";
  cacheLife("max");
  cacheTag("content", "learn");
  return get<Problem>(`/api/tracks/${e(track)}/${e(level)}/problems/${e(slug)}`);
}

export async function getMistakesPage(track: string, level: string) {
  "use cache";
  cacheLife("max");
  cacheTag("content", "learn");
  return get<MistakesPage>(`/api/tracks/${e(track)}/${e(level)}/mistakes`);
}

export async function getTargets() {
  "use cache";
  cacheLife("max");
  cacheTag("content", "learn");
  return (await get<Target[]>("/api/learn/targets")) ?? [];
}

export async function getLearnIndex() {
  "use cache";
  cacheLife("max");
  cacheTag("content", "learn");
  return (await get<IndexEntry[]>("/api/learn/index")) ?? [];
}

export async function getMocks() {
  "use cache";
  cacheLife("max");
  cacheTag("content", "learn");
  return (await get<MockSummary[]>("/api/learn/mocks")) ?? [];
}

export async function getMock(slug: string) {
  "use cache";
  cacheLife("max");
  cacheTag("content", "learn");
  return get<MockView>(`/api/learn/mocks/${e(slug)}`);
}

export async function getSpeedTargets() {
  "use cache";
  cacheLife("max");
  cacheTag("content", "learn");
  return (await get<SpeedTarget[]>("/api/learn/speed-targets")) ?? [];
}
