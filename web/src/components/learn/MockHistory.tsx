"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

import { listAttempts } from "@/lib/learn/mock-client";
import { marksText, readLocalReviews, type MockAttemptSummary } from "@/lib/learn/mocks";
import { useLearn } from "@/lib/learn/store";

type Row = { href: string; title: string; at: string; score: number | null; max: number | null; note: string };

const noSubscribe = () => () => undefined;
const localRaw = () => {
  try {
    return window.localStorage.getItem("devshastra:mocks:v1") ?? "";
  } catch {
    return "";
  }
};

/** Past mocks: from the account when signed in, from this device for a guest. */
export function MockHistory() {
  const learn = useLearn();
  const raw = useSyncExternalStore(noSubscribe, localRaw, () => "");
  const [server, setServer] = useState<MockAttemptSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const signedIn = learn?.mode === "signed-in";

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    listAttempts().then(
      (a) => live && setServer(a),
      (e: unknown) => live && setError(e instanceof Error ? e.message : "Could not load your mocks."),
    );
    return () => {
      live = false;
    };
  }, [signedIn]);

  let rows: Row[];
  if (signedIn) {
    rows = (server ?? []).map((a) => ({
      href: `/learn/mocks/review?attempt=${a.id}`,
      title: a.title,
      at: a.submittedAt,
      score: a.score,
      max: a.maxScore,
      note: a.autoSubmitted ? "time ran out" : a.late ? "late" : "",
    }));
  } else {
    rows = raw
      ? readLocalReviews().map((r) => ({
          href: `/learn/mocks/review?local=${r.id}`,
          title: r.review.title,
          at: r.at,
          score: r.review.score,
          max: r.review.maxScore,
          note: r.review.autoSubmitted ? "time ran out" : "",
        }))
      : [];
  }
  if (!learn || learn.mode === "loading") return null;

  return (
    <section className="mt-8" aria-labelledby="mock-history">
      <h2 id="mock-history" className="text-lg font-semibold">
        Your mocks
      </h2>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-1 text-sm text-muted">{signedIn && server === null ? "Loading…" : "None yet. Your results and reviews show here."}</p>
      ) : (
        <div className="table-scroll mt-2" tabIndex={0} role="region" aria-label="Past mock tests">
          <table className="topic-table">
            <caption className="sr-only">Past mock tests</caption>
            <thead>
              <tr>
                <th scope="col">Mock</th>
                <th scope="col">Date</th>
                <th scope="col">Score</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.href}>
                  <td>
                    <Link href={r.href}>{r.title}</Link>
                  </td>
                  <td>{new Date(r.at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
                  <td>
                    {r.score === null ? "–" : `${marksText(r.score)} / ${marksText(r.max ?? 0)}`}
                    {r.note ? <span className="text-muted"> · {r.note}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!signedIn ? <p className="mt-2 text-sm text-muted">Guest reviews stay on this device (the last 10).</p> : null}
    </section>
  );
}
