"use client";

import { ArrowRight, CalendarClock, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { isCorrect } from "@/lib/learn/grading";
import { loadRevision, useLearn } from "@/lib/learn/store";
import type { PracticeItem, Revision, RevisionCard } from "@/lib/learn/types";

import { MiniInline, MiniMarkdown } from "./MiniMarkdown";
import { ItemCard, type RenderedItem } from "./PracticeRunner";

const fence = (code: string, lang = "text") => "```" + lang + "\n" + code.replace(/\n+$/, "") + "\n```";

function render(item: PracticeItem): RenderedItem {
  return {
    prompt: <MiniMarkdown text={item.prompt} />,
    code: item.code ? <MiniMarkdown text={fence(item.code, item.codeLang ?? "text")} /> : null,
    explanation: item.explanation ? <MiniMarkdown text={item.explanation} /> : null,
    back: item.back ? <MiniMarkdown text={item.back} /> : null,
    options: (item.options ?? []).map((o, i) => <MiniInline key={i} text={o} />),
  };
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

/** Answers repeated at the end of a session are graded here and not saved, as SM-2 prescribes. */
const practiseOnly = async (item: PracticeItem, a: Parameters<typeof isCorrect>[1]) => isCorrect(item, a);

/**
 * The SM-2 revision queue: cards due today, one at a time. Each answer is saved and moves the card's next
 * date. At the end, the ones you missed can be gone over again without changing their dates.
 */
export function RevisionRunner() {
  const s = useLearn();
  const mode = s?.mode ?? "loading";
  const [rev, setRev] = useState<Revision | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [queue, setQueue] = useState<RevisionCard[]>([]);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [repeat, setRepeat] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (mode === "loading") return;
    let live = true;
    loadRevision()
      .then((r) => {
        if (!live) return;
        setRev(r);
        setQueue(r.cards);
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : "Could not load your revision."));
    return () => {
      live = false;
    };
  }, [mode]);

  if (error)
    return (
      <p className="form-error" role="alert">
        {error}
      </p>
    );
  if (!rev) return <p className="text-muted">Loading your cards…</p>;

  if (queue.length === 0) {
    return (
      <div className="practice-card">
        <p className="practice-type">
          <CalendarClock size={16} aria-hidden className="mr-1 inline" />
          Nothing due
        </p>
        <p className="mt-2">
          {rev.total === 0
            ? "No cards yet. Flashcards you answer and practice questions you get wrong come back here on the right day."
            : `All ${rev.total} cards are up to date.${rev.nextDueAt ? ` The next one is due ${day(rev.nextDueAt)}.` : ""}`}
        </p>
        <div className="practice-nav">
          <span />
          <Link href="/learn" className="btn btn-dark">
            Back to learning
          </Link>
        </div>
      </div>
    );
  }

  const finished = index >= queue.length;
  if (finished) {
    const missed = queue.filter((c) => results[c.itemKey] === false);
    const right = queue.filter((c) => results[c.itemKey]).length;
    return (
      <div className="practice-card" aria-live="polite">
        <p className="practice-type">{repeat ? "Repeat done" : "Revision done"}</p>
        <p className="score-big mt-2">
          {right}
          <span> / {queue.length}</span>
        </p>
        <p className="mt-1 text-muted">
          {repeat
            ? "Repeats do not change when a card comes back."
            : missed.length === 0
              ? "Every card remembered. Each one now waits longer before it returns."
              : `${missed.length} missed. They come back tomorrow.`}
        </p>
        <div className="practice-nav">
          {missed.length > 0 ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setQueue(missed);
                setResults({});
                setIndex(0);
                setRepeat(true);
                setRound((r) => r + 1);
              }}
            >
              <RotateCcw size={16} aria-hidden /> Go over the {missed.length} missed
            </button>
          ) : (
            <span />
          )}
          <Link href="/learn" className="btn btn-dark">
            Back to learning
          </Link>
        </div>
      </div>
    );
  }

  const card = queue[index];
  const loc = card.item;
  const done = results[card.itemKey] !== undefined;
  return (
    <div className="practice">
      <div className="practice-progress">
        <span>
          {repeat ? "Repeat" : "Card"} {index + 1} of {queue.length}
          {!repeat && rev.due > rev.cards.length ? ` · ${rev.due} due in all` : ""}
        </span>
        <Link href={`/learn/${loc.track}/${loc.level}/practice/${loc.set}`} className="text-sm">
          From “{loc.setTitle}”
        </Link>
      </div>
      <ItemCard
        key={`${card.itemKey}-${round}`}
        item={loc.item}
        r={render(loc.item)}
        result={done ? { correct: results[card.itemKey] } : undefined}
        onResult={(r) => setResults((prev) => ({ ...prev, [card.itemKey]: r.correct }))}
        rateFlashcard={!repeat}
        save={repeat ? practiseOnly : undefined}
      />
      <div className="practice-nav">
        <span className="text-sm text-muted">{repeat ? "Not saved" : card.reps > 0 ? `Seen ${card.reps} time${card.reps === 1 ? "" : "s"} in a row` : "Missed last time"}</span>
        <button type="button" className="btn btn-dark" disabled={!done} onClick={() => setIndex(index + 1)}>
          {index < queue.length - 1 ? "Next card" : "Finish"} <ArrowRight size={16} aria-hidden />
        </button>
      </div>
    </div>
  );
}
