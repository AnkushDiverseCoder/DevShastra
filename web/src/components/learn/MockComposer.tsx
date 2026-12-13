"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { composeMock } from "@/lib/learn/mock-client";
import type { ComposeSection } from "@/lib/learn/mocks";

type TrackOption = { slug: string; title: string; levels: { level: string; label: string; items: number; problems: number }[] };
type Row = { track: string; level: string; questions: number; problems: number; minutes: number };

const MAX_SECTIONS = 6;
const NEGATIVE = [
  [0, "None"],
  [0.25, "−¼ of the marks (banking exams)"],
  [1 / 3, "−⅓ of the marks"],
  [0.5, "−½ of the marks"],
] as const;

/** Builds a mock from sections the learner picks. The server checks the choice and returns the mock's id. */
export function MockComposer({ tracks }: { tracks: TrackOption[] }) {
  const router = useRouter();
  const id = useId();
  const first = (tracks.find((t) => t.levels.some((l) => l.items > 0)) ?? tracks[0])?.slug ?? "";
  const [rows, setRows] = useState<Row[]>([{ track: first, level: "", questions: 10, problems: 0, minutes: 10 }]);
  const [timing, setTiming] = useState<"sections" | "one">("sections");
  const [minutes, setMinutes] = useState(30);
  const [negative, setNegative] = useState<number>(0.25);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));

  async function submit() {
    setBusy(true);
    setError(null);
    const sections: ComposeSection[] = rows.map((r) => ({
      track: r.track,
      level: r.level,
      questions: r.questions,
      problems: r.problems,
      ...(timing === "sections" ? { minutes: r.minutes } : {}),
    }));
    try {
      // The seed only picks which questions; the server re-derives the same ones from the id.
      const seed = Math.floor(Math.random() * 2 ** 31);
      const { slug } = await composeMock({ seed, negative, ...(timing === "one" ? { minutes } : {}), sections });
      router.push(`/learn/mocks/custom?id=${slug}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not build the mock.");
      setBusy(false);
    }
  }

  return (
    <form
      className="practice-card mock-compose"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void submit();
      }}
    >
      <ol className="mock-compose-rows">
        {rows.map((r, i) => {
          const t = tracks.find((x) => x.slug === r.track);
          const lv = t?.levels.filter((l) => l.items > 0 || l.problems > 0) ?? [];
          const pool = r.level ? t?.levels.find((l) => l.level === r.level) : undefined;
          const items = pool ? pool.items : (t?.levels.reduce((n, l) => n + l.items, 0) ?? 0);
          const problems = pool ? pool.problems : (t?.levels.reduce((n, l) => n + l.problems, 0) ?? 0);
          return (
            <li key={i}>
              <fieldset className="mock-compose-row">
                <legend className="practice-type">Section {i + 1}</legend>
                <label className="field">
                  <span className="field-label">Track</span>
                  <select className="select" value={r.track} onChange={(e) => update(i, { track: e.target.value, level: "", problems: 0 })}>
                    {tracks.map((x) => (
                      <option key={x.slug} value={x.slug}>
                        {x.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Level</span>
                  <select className="select" value={r.level} onChange={(e) => update(i, { level: e.target.value })}>
                    <option value="">All levels</option>
                    {lv.map((l) => (
                      <option key={l.level} value={l.level}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Questions</span>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={50}
                    value={r.questions}
                    onChange={(e) => update(i, { questions: Math.max(0, Math.min(50, Number(e.target.value) || 0)) })}
                    aria-describedby={`${id}-pool-${i}`}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Problems</span>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={Math.min(3, problems)}
                    value={r.problems}
                    disabled={problems === 0}
                    onChange={(e) => update(i, { problems: Math.max(0, Math.min(3, Number(e.target.value) || 0)) })}
                    aria-describedby={`${id}-pool-${i}`}
                  />
                </label>
                {timing === "sections" ? (
                  <label className="field">
                    <span className="field-label">Minutes</span>
                    <input
                      className="input"
                      type="number"
                      min={1}
                      max={180}
                      value={r.minutes}
                      onChange={(e) => update(i, { minutes: Math.max(1, Math.min(180, Number(e.target.value) || 1)) })}
                    />
                  </label>
                ) : null}
                <p id={`${id}-pool-${i}`} className="mock-compose-pool text-sm text-muted">
                  Up to {items} questions{problems ? ` and ${problems} problems` : ""} here.
                </p>
                {rows.length > 1 ? (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}>
                    <Trash2 size={14} aria-hidden /> Remove section {i + 1}
                  </button>
                ) : null}
              </fieldset>
            </li>
          );
        })}
      </ol>
      {rows.length < MAX_SECTIONS ? (
        <button
          type="button"
          className="btn btn-secondary btn-sm mt-3"
          onClick={() => setRows((x) => [...x, { track: first, level: "", questions: 10, problems: 0, minutes: 10 }])}
        >
          <Plus size={14} aria-hidden /> Add a section
        </button>
      ) : null}

      <div className="mock-compose-options mt-4">
        <fieldset>
          <legend className="field-label">Timer</legend>
          <label className="check">
            <input type="radio" name={`${id}-timing`} checked={timing === "sections"} onChange={() => setTiming("sections")} /> A timer for each section
          </label>
          <label className="check">
            <input type="radio" name={`${id}-timing`} checked={timing === "one"} onChange={() => setTiming("one")} /> One timer for the whole mock
          </label>
          {timing === "one" ? (
            <label className="field mt-2">
              <span className="field-label">Minutes</span>
              <input className="input" type="number" min={1} max={300} value={minutes} onChange={(e) => setMinutes(Math.max(1, Math.min(300, Number(e.target.value) || 1)))} />
            </label>
          ) : null}
        </fieldset>
        <label className="field">
          <span className="field-label">Negative marking</span>
          <select className="select" value={String(negative)} onChange={(e) => setNegative(Number(e.target.value))}>
            {NEGATIVE.map(([v, label]) => (
              <option key={label} value={String(v)}>
                {label}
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
        <span className="text-sm text-muted">Each question is worth 1 mark; each problem 10, by tests passed.</span>
        <button type="submit" className="btn btn-dark" disabled={busy || tracks.length === 0}>
          {busy ? "Building…" : "Build the mock"}
        </button>
      </div>
    </form>
  );
}
