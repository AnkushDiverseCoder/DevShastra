"use client";

import { ArrowRight, Gauge, RotateCcw } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { fetchDrill, type Drill } from "@/lib/learn/mock-client";
import type { SpeedTarget } from "@/lib/learn/mocks";
import { recordAttempt } from "@/lib/learn/store";
import type { Answer, PracticeItem } from "@/lib/learn/types";

import { MiniInline, MiniMarkdown } from "./MiniMarkdown";
import { ItemCard, type RenderedItem } from "./PracticeRunner";

const fence = (code: string, lang = "text") => "```" + lang + "\n" + code.replace(/\n+$/, "") + "\n```";
/** Wall-clock time, read only from event handlers and effects. */
const wallClock = () => Date.now();

function render(item: PracticeItem): RenderedItem {
  return {
    prompt: <MiniMarkdown text={item.prompt} />,
    code: item.code ? <MiniMarkdown text={fence(item.code, item.codeLang ?? "text")} /> : null,
    explanation: item.explanation ? <MiniMarkdown text={item.explanation} /> : null,
    back: item.back ? <MiniMarkdown text={item.back} /> : null,
    options: (item.options ?? []).map((o, i) => <MiniInline key={i} text={o} />),
  };
}

type Done = { correct: boolean; ms: number };

/**
 * A speed drill: questions on one topic, one at a time, with a pace bar against the topic's target. Answers
 * are saved like practice (with their time), so they count towards speed and accuracy on the dashboard.
 */
export function SpeedDrill({ targets }: { targets: SpeedTarget[] }) {
  const asked = useSearchParams().get("topic");
  const [topic, setTopic] = useState(asked && targets.some((t) => t.topic === asked) ? asked : (targets[0]?.topic ?? ""));
  const [count, setCount] = useState(10);
  const [drill, setDrill] = useState<Drill | null>(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Record<string, Done>>({});
  const [shownAt, setShownAt] = useState(0);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const summaryRef = useRef<HTMLHeadingElement>(null);
  const times = useRef<Record<string, number>>({});

  const item = drill?.items[index];
  const answered = item ? results[item.id] !== undefined : false;
  const finished = drill !== null && index >= drill.items.length;

  useEffect(() => {
    if (!item || answered) return;
    const t = setInterval(() => setNow(wallClock()), 250);
    return () => clearInterval(t);
  }, [item, answered]);

  useEffect(() => {
    if (finished) summaryRef.current?.focus();
  }, [finished]);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const d = await fetchDrill(topic, count);
      const t = wallClock();
      setDrill(d);
      setIndex(0);
      setResults({});
      setShownAt(t);
      setNow(t);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the drill.");
    } finally {
      setBusy(false);
    }
  }

  function next() {
    const t = wallClock();
    setIndex(index + 1);
    setShownAt(t);
    setNow(t);
  }

  if (targets.length === 0) return <p className="text-muted">No speed targets yet.</p>;

  if (!drill) {
    return (
      <form
        className="practice practice-card"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void start();
        }}
      >
        <div className="mock-compose-options">
          <label className="field">
            <span className="field-label">Topic</span>
            <select className="select" value={topic} onChange={(e) => setTopic(e.target.value)}>
              {targets.map((t) => (
                <option key={t.topic} value={t.topic}>
                  {t.label} · {t.seconds} s a question
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Questions</span>
            <select className="select" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[5, 10, 20].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="practice-nav">
          <span className="text-sm text-muted">Answer as fast as you can without guessing.</span>
          <button type="submit" className="btn btn-dark" disabled={busy}>
            <Gauge size={16} aria-hidden /> {busy ? "Loading…" : "Start the drill"}
          </button>
        </div>
      </form>
    );
  }

  const target = drill.targetSeconds;
  const label = targets.find((t) => t.topic === drill.topic)?.label ?? drill.topic;

  if (finished) {
    const list = drill.items.map((i) => ({ item: i, r: results[i.id] })).filter((x) => x.r);
    const right = list.filter((x) => x.r.correct).length;
    const avg = list.length ? Math.round(list.reduce((n, x) => n + x.r.ms, 0) / 1000 / list.length) : 0;
    const onPace = list.filter((x) => x.r.ms <= target * 1000).length;
    return (
      <div className="practice">
        <div className="practice-card">
          <h2 className="feedback-title" tabIndex={-1} ref={summaryRef}>
            {label}: {right} of {list.length} right
          </h2>
          <p className="score-big mt-2">
            {avg} s <span className="text-base text-muted">a question · target {target} s</span>
          </p>
          <p className="text-sm text-muted">
            {onPace} of {list.length} within the target. {avg > target ? "Slower than the target: do another round." : "On pace."}
          </p>
          <div className="table-scroll mt-3" tabIndex={0} role="region" aria-label="Your times">
            <table className="topic-table">
              <caption className="sr-only">Your times</caption>
              <thead>
                <tr>
                  <th scope="col">Question</th>
                  <th scope="col">Result</th>
                  <th scope="col">Time</th>
                </tr>
              </thead>
              <tbody>
                {list.map((x, n) => (
                  <tr key={x.item.id} className={x.r.ms > target * 1000 ? "weak" : ""}>
                    <td>{n + 1}</td>
                    <td>{x.r.correct ? "Right" : "Wrong"}</td>
                    <td>
                      {Math.round(x.r.ms / 1000)} s{x.r.ms > target * 1000 ? " (slow)" : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="practice-nav">
            <button type="button" className="btn btn-secondary" onClick={() => setDrill(null)}>
              Pick another topic
            </button>
            <button type="button" className="btn btn-dark" onClick={() => void start()} disabled={busy}>
              <RotateCcw size={16} aria-hidden /> Another round
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!item) return null;
  const spent = answered ? results[item.id].ms : Math.max(0, now - shownAt);
  const share = Math.min(1, spent / (target * 1000));
  const over = spent > target * 1000;
  return (
    <div className="practice">
      <div className="practice-progress">
        <span>
          {label} · question {index + 1} of {drill.items.length}
        </span>
        <span className={over ? "pace-slow" : "pace-ok"}>
          {Math.floor(spent / 1000)} s / {target} s
        </span>
      </div>
      <div
        className={`pace-bar ${over ? "is-over" : ""}`}
        role="progressbar"
        aria-label="Time against the target"
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={Math.min(target, Math.floor(spent / 1000))}
        aria-valuetext={`${Math.floor(spent / 1000)} of ${target} seconds`}
      >
        <span style={{ width: `${share * 100}%` }} />
      </div>
      <ItemCard
        key={item.id}
        item={item}
        r={render(item)}
        result={answered ? { correct: results[item.id].correct } : undefined}
        onResult={(r) => setResults((prev) => ({ ...prev, [item.id]: { correct: r.correct, ms: times.current[item.id] ?? 0 } }))}
        save={async (it: PracticeItem, a: Answer, timeMs: number) => {
          times.current[it.id] = timeMs;
          return recordAttempt(it, a, timeMs);
        }}
      />
      <div className="practice-nav">
        <span className="text-sm text-muted">Saved with its time.</span>
        <button type="button" className="btn btn-dark" disabled={!answered} onClick={next}>
          {index < drill.items.length - 1 ? "Next question" : "See your times"} <ArrowRight size={16} aria-hidden />
        </button>
      </div>
    </div>
  );
}
