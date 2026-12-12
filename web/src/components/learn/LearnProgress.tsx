"use client";

import { CheckCircle2, Circle, CircleDot, RotateCcw } from "lucide-react";
import Link from "next/link";

import { useLearn } from "@/lib/learn/store";

import { ProgressRing } from "./ProgressRing";

/** Ring for the share of the given lessons that are completed. */
export function LessonsRing({ keys, size, label }: { keys: string[]; size?: number; label: string }) {
  const s = useLearn();
  const done = s ? keys.filter((k) => s.progress[k] === "completed").length : 0;
  return <ProgressRing value={done} max={keys.length} size={size} label={label} />;
}

/** "3 / 8 lessons" for the given keys. */
export function LessonsCount({ keys }: { keys: string[] }) {
  const s = useLearn();
  const done = s ? keys.filter((k) => s.progress[k] === "completed").length : 0;
  return (
    <>
      <span className="stat-value">
        {s ? done : "–"}
        <span className="text-muted"> / {keys.length}</span>
      </span>
    </>
  );
}

export function LessonStatusCell({ lessonKey }: { lessonKey: string }) {
  const s = useLearn();
  const status = s?.progress[lessonKey];
  if (status === "completed")
    return (
      <span className="learn-row-status done">
        <CheckCircle2 size={15} aria-hidden /> Done
      </span>
    );
  if (status === "in_progress")
    return (
      <span className="learn-row-status going">
        <CircleDot size={15} aria-hidden /> Reading
      </span>
    );
  return (
    <span className="learn-row-status">
      <Circle size={15} aria-hidden /> {s ? "Not started" : ""}
    </span>
  );
}

/** "4 / 10 answered, 3 right" for a practice set, from the latest answer to each item. */
export function SetStatusCell({ itemKeys }: { itemKeys: string[] }) {
  const s = useLearn();
  if (!s) return <span className="learn-row-status" />;
  const tried = itemKeys.filter((k) => s.items[k]);
  const right = tried.filter((k) => s.items[k].lastCorrect).length;
  if (tried.length === 0)
    return (
      <span className="learn-row-status">
        <Circle size={15} aria-hidden /> Not started
      </span>
    );
  const allRight = right === itemKeys.length;
  return (
    <span className={`learn-row-status ${allRight ? "done" : "going"}`}>
      {allRight ? <CheckCircle2 size={15} aria-hidden /> : <CircleDot size={15} aria-hidden />}
      {right} / {itemKeys.length} right
    </span>
  );
}

/** "Solved", "Tried" or "Not started" for a coding problem. */
export function ProblemStatusCell({ problemKey }: { problemKey: string }) {
  const s = useLearn();
  if (!s) return <span className="learn-row-status" />;
  const p = s.problems[problemKey];
  if (p?.solved)
    return (
      <span className="learn-row-status done">
        <CheckCircle2 size={15} aria-hidden /> Solved
      </span>
    );
  if (p && p.submissions > 0)
    return (
      <span className="learn-row-status going">
        <CircleDot size={15} aria-hidden /> Tried {p.submissions}×
      </span>
    );
  return (
    <span className="learn-row-status">
      <Circle size={15} aria-hidden /> Not started
    </span>
  );
}

/** "5 cards due" with a link to the revision page; nothing when no card is due. */
export function RevisionDue() {
  const s = useLearn();
  if (!s || s.revisionDue === 0) return null;
  return (
    <p className="revision-due">
      <RotateCcw size={16} aria-hidden />
      <span>
        {s.revisionDue} revision card{s.revisionDue === 1 ? "" : "s"} due today.
      </span>
      <Link href="/learn/revision" className="btn-secondary btn-sm">
        Revise now
      </Link>
    </p>
  );
}
