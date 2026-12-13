"use client";

import { learnApi } from "./client";
import { addLocalReview, readLocalReviews, type ComposeSpec, type MockAttemptSummary, type MockReview, type MockSubmission, type MockView, type SpeedTarget } from "./mocks";
import type { Problem, ProblemResult, RunReport } from "./types";

const e = encodeURIComponent;

export function fetchMock(slug: string): Promise<MockView> {
  return learnApi<MockView>(`/learn/mocks/${e(slug)}`);
}

export function composeMock(spec: ComposeSpec): Promise<{ slug: string }> {
  return learnApi<{ slug: string }>("/learn/mocks/compose", { json: spec });
}

export function fetchSpeedTargets(): Promise<SpeedTarget[]> {
  return learnApi<SpeedTarget[]>("/learn/speed-targets");
}

/** Signed in: the server notes the start time, so a late submit is flagged. */
export function startAttempt(slug: string): Promise<{ attemptId: number; startedAt: string; endsAt: string }> {
  return learnApi(`/me/mocks/${e(slug)}/start`, { json: {} });
}

/**
 * Grades a mock. With an attempt id it is stored on the account; otherwise (a guest) the server only grades it
 * and the review is kept on this device. Returns the review and where to open it again.
 */
export async function submitMock(slug: string, attemptId: number | null, sub: MockSubmission): Promise<{ review: MockReview; href: string }> {
  if (attemptId !== null) {
    const review = await learnApi<MockReview>(`/me/mocks/attempts/${attemptId}/submit`, { json: sub });
    return { review, href: `/learn/mocks/review?attempt=${attemptId}` };
  }
  const review = await learnApi<MockReview>(`/learn/mocks/${e(slug)}/grade`, { json: sub });
  const id = addLocalReview(review, new Date());
  return { review, href: `/learn/mocks/review?local=${id}` };
}

export function listAttempts(): Promise<MockAttemptSummary[]> {
  return learnApi<MockAttemptSummary[]>("/me/mocks/attempts");
}

export function loadAttemptReview(id: number): Promise<MockReview> {
  return learnApi<MockReview>(`/me/mocks/attempts/${id}`);
}

export function loadLocalReview(id: string): MockReview | null {
  return readLocalReviews().find((r) => r.id === id)?.review ?? null;
}

/** Grades one problem's runs without storing them: the mock shows how many tests pass. */
export function checkProblem(p: Problem, results: RunReport[]): Promise<ProblemResult> {
  return learnApi<ProblemResult>(`/tracks/${e(p.track)}/${p.level}/problems/${e(p.slug)}/check`, { json: { results } });
}

export type Drill = { topic: string; targetSeconds: number; items: import("./types").PracticeItem[] };

export function fetchDrill(topic: string, count: number): Promise<Drill> {
  return learnApi<Drill>(`/learn/speed/drill?topic=${e(topic)}&count=${count}`);
}
