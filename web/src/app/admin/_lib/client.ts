"use client";

import type { LevelCounts } from "@/lib/types";

/** Admin API client. The JWT lives in sessionStorage, so closing the tab signs you out. */

const TOKEN_KEY = "devshastra:admin-token";

export type Session = { token: string; username: string; expiresAt: string };

export function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Session;
    return new Date(s.expiresAt).getTime() > Date.now() + 30_000 ? s : null;
  } catch {
    return null;
  }
}

export function saveSession(s: Session | null) {
  if (s) sessionStorage.setItem(TOKEN_KEY, JSON.stringify(s));
  else sessionStorage.removeItem(TOKEN_KEY);
  window.dispatchEvent(new Event("devshastra:auth"));
}

/** Error from the API, built from its RFC 9457 problem details. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly issues: string[] = [],
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

type Problem = { title?: string; detail?: string; issues?: string[]; fields?: Record<string, string> };

export async function api<T = unknown>(
  path: string,
  init: { method?: string; json?: unknown; body?: BodyInit; signal?: AbortSignal } = {},
): Promise<T> {
  const session = loadSession();
  const headers: Record<string, string> = { accept: "application/json" };
  if (session) headers.authorization = `Bearer ${session.token}`;
  if (init.json !== undefined) headers["content-type"] = "application/json";

  const res = await fetch(`/api/admin${path}`, {
    method: init.method ?? (init.json !== undefined || init.body ? "POST" : "GET"),
    headers,
    body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
    signal: init.signal,
    cache: "no-store",
  });

  if (res.status === 401 && !path.startsWith("/auth/")) {
    saveSession(null);
    throw new ApiError(401, "Your session ended. Sign in again.");
  }
  if (!res.ok) {
    let p: Problem = {};
    try {
      p = (await res.json()) as Problem;
    } catch {
      // not JSON
    }
    throw new ApiError(res.status, p.detail ?? p.title ?? `Request failed (${res.status})`, p.issues ?? [], p.fields ?? {});
  }
  if (res.status === 204 || res.status === 202) return undefined as T;
  return (await res.json()) as T;
}

/** Downloads a file from an admin endpoint (the token is sent as a header, so a plain link would not work). */
export async function download(path: string, fallbackName: string) {
  const session = loadSession();
  const res = await fetch(`/api/admin${path}`, {
    headers: session ? { authorization: `Bearer ${session.token}` } : {},
  });
  if (!res.ok) throw new ApiError(res.status, `Download failed (${res.status})`);
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

// ---- Shapes (see api/.../AdminDtos.java) ----

export type Status = "DRAFT" | "PUBLISHED";

export type AdminSection = {
  id: number;
  slug: string;
  title: string;
  tagline: string;
  icon: string;
  position: number;
  topicCount: number;
  version: number;
};

export type AdminTopicSummary = {
  id: number;
  slug: string;
  title: string;
  position: number;
  status: Status;
  questionCounts: LevelCounts;
  issues: string[];
  updatedAt: string;
};

export type DocLink = { title: string; url: string };

export type AdminTopic = {
  id: number;
  sectionId: number;
  sectionSlug: string;
  sectionTitle: string;
  slug: string;
  title: string;
  summary: string;
  position: number;
  readMinutes: number;
  status: Status;
  lessonMdx: string;
  cheatsheetMdx: string;
  prerequisites: string[];
  tags: string[];
  docs: DocLink[];
  questionCounts: LevelCounts;
  issues: string[];
  version: number;
  updatedAt: string;
};

export type AdminQuestion = {
  id: number;
  key: string;
  position: number;
  level: "MEDIUM" | "HARD" | "ADVANCED";
  type: "CONCEPT" | "OUTPUT" | "CODE" | "DEBUG" | "SCENARIO" | "INTERNALS";
  question: string;
  shortAnswer: string;
  answer: string;
  code: string;
  codeLang: string;
  followUps: string[];
  mistakes: string[];
  docsUrl: string;
  tags: string[];
  version: number;
};

export type AdminProject = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  level: "MEDIUM" | "HARD" | "ADVANCED";
  status: Status;
  sectionSlug: string | null;
  relatedTopics: string[];
  tags: string[];
  stack: string[];
  scaleTarget: string;
  readmeMdx: string;
  codeSizeBytes: number;
  codeSha256: string | null;
  issues: string[];
  version: number;
  updatedAt: string;
  kind: "PROJECT" | "TEMPLATE";
};

export type EntryKind = "compare" | "errors" | "internals" | "breakdowns";

export const KIND_LABELS: Record<EntryKind, string> = {
  compare: "X vs Y",
  errors: "Error encyclopedia",
  internals: "Under the hood",
  breakdowns: "System design breakdowns",
};

export type AdminEntrySummary = {
  id: number;
  kind: EntryKind;
  slug: string;
  title: string;
  status: Status;
  issues: string[];
  updatedAt: string;
};

export type AdminEntry = AdminEntrySummary & {
  kindLabel: string;
  summary: string;
  sectionSlug: string | null;
  bodyMdx: string;
  relatedTopics: string[];
  tags: string[];
  docs: DocLink[];
  requiredHeadings: string[];
  version: number;
};

export type Overview = {
  sections: number;
  topics: number;
  publishedTopics: number;
  draftTopics: number;
  questions: number;
  projects: number;
  publishedProjects: number;
  entries: number;
  publishedEntries: number;
  topicsNeedingWork: Array<{
    id: number;
    sectionSlug: string;
    slug: string;
    title: string;
    status: Status;
    questionCounts: LevelCounts;
    issues: string[];
  }>;
};

// ---- Small helpers for list fields ----

export const splitList = (s: string) =>
  s
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);

export const splitLines = (s: string) =>
  s
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

// ---- Tracks (read-only: edited in git) ----

export type TrackLevelSummary = {
  level: string;
  title: string;
  lessons: number;
  lessonsToReview: number;
  items: number;
  itemsToReview: number;
  problems: number;
  problemsToReview: number;
  checkpointItems: number;
  checkpointToReview: number;
};

export type TrackSummary = { slug: string; title: string; levels: TrackLevelSummary[] };

export type ReviewEntry = {
  kind: "lesson" | "item" | "checkpoint" | "problem";
  level: string;
  key: string;
  text: string;
  docs: string;
  href: string;
};

export type ValidationReport = {
  ok: boolean;
  errors: string[];
  sections: number;
  topics: number;
  questions: number;
  tracks: number;
  practiceItems: number;
  problems: number;
  checkpoints: number;
};

export type TrackSyncResult = { tracks: number; mocks: number; errors: string[] };
