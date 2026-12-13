"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { fetchMock, loadAttemptReview, loadLocalReview } from "@/lib/learn/mock-client";
import type { MockReview, MockView } from "@/lib/learn/mocks";
import { useLearn } from "@/lib/learn/store";

import { MockReviewView } from "./MockReview";
import { MockRunner } from "./MockRunner";

type Load<T> = { state: "loading" } | { state: "ok"; value: T } | { state: "error"; message: string };

/** A composed mock: its id (?id=c-…) holds the choice; the server rebuilds the same questions from it. */
export function CustomMock() {
  const id = useSearchParams().get("id") ?? "";
  const [load, setLoad] = useState<Load<MockView>>({ state: "loading" });
  useEffect(() => {
    let live = true;
    if (!id.startsWith("c-")) {
      Promise.resolve().then(() => live && setLoad({ state: "error", message: "This link has no mock in it." }));
      return;
    }
    fetchMock(id).then(
      (value) => live && setLoad({ state: "ok", value }),
      (e: unknown) => live && setLoad({ state: "error", message: e instanceof Error ? e.message : "Could not load the mock." }),
    );
    return () => {
      live = false;
    };
  }, [id]);
  if (load.state === "loading") return <p className="text-muted">Loading the mock…</p>;
  if (load.state === "error")
    return (
      <p className="form-error" role="alert">
        {load.message} <Link href="/learn/mocks/compose">Build a new mock</Link>
      </p>
    );
  return <MockRunner view={load.value} />;
}

/** A past review: ?attempt=N from the account, or ?local=ID from this device. */
export function ReviewLoader() {
  const params = useSearchParams();
  const attempt = Number(params.get("attempt"));
  const local = params.get("local");
  const learn = useLearn();
  const mode = learn?.mode;
  const [load, setLoad] = useState<Load<MockReview>>({ state: "loading" });
  useEffect(() => {
    let live = true;
    const done = (v: Load<MockReview>) => live && setLoad(v);
    if (local) {
      Promise.resolve().then(() => {
        const r = loadLocalReview(local);
        done(r ? { state: "ok", value: r } : { state: "error", message: "This review is not on this device." });
      });
    } else if (Number.isInteger(attempt) && attempt > 0) {
      if (mode === "signed-in") {
        loadAttemptReview(attempt).then(
          (value) => done({ state: "ok", value }),
          (e: unknown) => done({ state: "error", message: e instanceof Error ? e.message : "Could not load the review." }),
        );
      } else if (mode === "guest") {
        Promise.resolve().then(() => done({ state: "error", message: "Sign in to see this review." }));
      }
    } else {
      Promise.resolve().then(() => done({ state: "error", message: "No review chosen." }));
    }
    return () => {
      live = false;
    };
  }, [attempt, local, mode]);
  if (load.state === "loading") return <p className="text-muted">Loading the review…</p>;
  if (load.state === "error")
    return (
      <p className="form-error" role="alert">
        {load.message} <Link href="/learn/mocks">All mocks</Link>
      </p>
    );
  return <MockReviewView review={load.value} />;
}
