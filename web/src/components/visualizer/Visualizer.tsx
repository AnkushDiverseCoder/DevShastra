"use client";

import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { findAlgorithm, type Input, type Mark, MAX_LENGTH, parseArray } from "@/lib/visualizer/algorithms";

const SPEEDS = [
  { label: "0.5×", ms: 1400 },
  { label: "1×", ms: 800 },
  { label: "2×", ms: 400 },
  { label: "4×", ms: 180 },
];

const MARK_LABELS: Partial<Record<Mark, string>> = {
  active: "current",
  compare: "comparing",
  swap: "moved",
  window: "in range",
  found: "result",
  done: "settled",
  pivot: "pivot",
};

/**
 * Plays an algorithm step by step. The Java code is rendered on the server (same highlighter as
 * the rest of the site) and passed in as `code`; this component highlights the running line.
 */
export function Visualizer({ slug, code }: { slug: string; code: ReactNode }) {
  const algo = findAlgorithm(slug)!;
  const [input, setInput] = useState<Input>(algo.defaults);
  const frames = useMemo(() => algo.run(input), [algo, input]);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [formError, setFormError] = useState<string | null>(null);
  const codeRef = useRef<HTMLDivElement>(null);

  const last = frames.length - 1;
  const frame = frames[Math.min(step, last)];

  // Autoplay: one step per tick; stops at the end.
  useEffect(() => {
    if (!playing || step >= last) return;
    const t = setTimeout(() => {
      setStep(step + 1);
      if (step + 1 >= last) setPlaying(false);
    }, SPEEDS[speed].ms);
    return () => clearTimeout(t);
  }, [playing, step, last, speed]);

  // Highlight the running Java line and keep it in view inside the code panel.
  useEffect(() => {
    const lines = codeRef.current?.querySelectorAll<HTMLElement>(".line");
    if (!lines) return;
    lines.forEach((el, i) => el.classList.toggle("viz-line", i === frame.line - 1));
    const el = lines[frame.line - 1];
    const box = el?.closest("pre");
    if (el && box) {
      const top = el.offsetTop - box.clientHeight / 2;
      box.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    }
  }, [frame.line]);

  // Keyboard: ← → step, space play/pause (when focus is not in a field).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, button")) return;
      if (e.key === "ArrowRight") setStep((s) => Math.min(s + 1, last));
      else if (e.key === "ArrowLeft") setStep((s) => Math.max(s - 1, 0));
      else if (e.key === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else return;
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const parsed = parseArray(String(f.get("array") ?? ""));
    if (typeof parsed === "string") {
      setFormError(parsed);
      return;
    }
    const next: Input = {
      array: parsed,
      target: Number(f.get("target") ?? algo.defaults.target),
      k: Number(f.get("k") ?? algo.defaults.k),
    };
    if (algo.needs.k && (!Number.isInteger(next.k) || next.k < 1 || next.k > parsed.length)) {
      setFormError(`k must be between 1 and ${parsed.length}.`);
      return;
    }
    if (algo.needs.target && !Number.isInteger(next.target)) {
      setFormError("The target must be a whole number.");
      return;
    }
    setFormError(null);
    setPlaying(false);
    setStep(0);
    setInput(next);
  }

  const pointersAt = new Map<number, string[]>();
  for (const [name, idx] of Object.entries(frame.pointers)) {
    if (idx >= 0 && idx < frame.array.length) pointersAt.set(idx, [...(pointersAt.get(idx) ?? []), name]);
  }
  const usedMarks = [...new Set(Object.values(frame.marks))].filter((m) => MARK_LABELS[m]);

  return (
    <div className="viz">
      <form className="viz-form panel" onSubmit={apply}>
        <label className="viz-field grow">
          <span className="admin-label">Array (up to {MAX_LENGTH} numbers)</span>
          <input name="array" className="input" defaultValue={input.array.join(", ")} key={input.array.join(",")} />
        </label>
        {algo.needs.target ? (
          <label className="viz-field">
            <span className="admin-label">Target</span>
            <input name="target" type="number" className="input w-24" defaultValue={input.target} />
          </label>
        ) : null}
        {algo.needs.k ? (
          <label className="viz-field">
            <span className="admin-label">k</span>
            <input name="k" type="number" min={1} max={MAX_LENGTH} className="input w-20" defaultValue={input.k} />
          </label>
        ) : null}
        <div className="flex items-end gap-2">
          <button className="btn-primary">Run</button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setPlaying(false);
              setStep(0);
              setFormError(null);
              setInput({ ...algo.defaults });
            }}
          >
            Example
          </button>
        </div>
        {algo.needs.sorted ? <p className="viz-hint">The array is sorted first, because this algorithm needs sorted input.</p> : null}
        {formError ? (
          <p className="viz-hint text-[var(--rose)]" role="alert">
            {formError}
          </p>
        ) : null}
      </form>

      <div className="viz-layout">
        <section className="viz-stage panel" aria-label="Animation">
          <div className="viz-cells" style={{ gridTemplateColumns: `repeat(${frame.array.length}, minmax(0, 1fr))` }}>
            {frame.array.map((v, i) => (
              <div key={i} className="viz-cell-wrap">
                <div className="viz-pointer">{pointersAt.get(i)?.join(" ") ?? ""}</div>
                <div className={`viz-cell ${frame.marks[i] ? `mark-${frame.marks[i]}` : ""}`}>{v}</div>
                <div className="viz-index">{i}</div>
                {frame.row ? <div className="viz-cell viz-row-cell">{frame.row.values[i] ?? ""}</div> : null}
              </div>
            ))}
          </div>
          {frame.row ? <p className="viz-row-label">second row: {frame.row.label}</p> : null}

          {frame.stack ? (
            <div className="viz-stack" aria-label={frame.stack.label}>
              <span className="admin-label">{frame.stack.label}, top on the right</span>
              <div className="flex flex-wrap gap-1.5">
                {frame.stack.values.length === 0 ? <span className="text-sm text-muted">empty</span> : null}
                {frame.stack.values.map((v, i) => (
                  <span key={i} className="chip">
                    {v}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <p className="viz-note" aria-live="polite">
            {frame.note}
          </p>

          {Object.keys(frame.vars).length > 0 ? (
            <dl className="viz-vars">
              {Object.entries(frame.vars).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          ) : null}

          {usedMarks.length > 0 ? (
            <ul className="viz-legend" aria-label="Colour key">
              {usedMarks.map((m) => (
                <li key={m}>
                  <span className={`viz-swatch mark-${m}`} aria-hidden /> {MARK_LABELS[m]}
                </li>
              ))}
            </ul>
          ) : null}

          <div className="viz-controls">
            <button type="button" className="theme-toggle" onClick={() => (setPlaying(false), setStep(0))} aria-label="Back to the start">
              <RotateCcw size={16} aria-hidden />
            </button>
            <button type="button" className="theme-toggle" onClick={() => setStep((s) => Math.max(s - 1, 0))} disabled={step === 0} aria-label="Previous step">
              <SkipBack size={16} aria-hidden />
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                if (step >= last) setStep(0);
                setPlaying((p) => !p);
              }}
            >
              {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />} {playing ? "Pause" : step >= last ? "Replay" : "Play"}
            </button>
            <button type="button" className="theme-toggle" onClick={() => setStep((s) => Math.min(s + 1, last))} disabled={step >= last} aria-label="Next step">
              <SkipForward size={16} aria-hidden />
            </button>
            <label className="flex items-center gap-1.5 text-sm text-muted">
              Speed
              <select className="select" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                {SPEEDS.map((s, i) => (
                  <option key={s.label} value={i}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="viz-scrub">
            <span className="text-sm text-muted">
              Step {Math.min(step, last) + 1} of {frames.length}
            </span>
            <input type="range" min={0} max={last} value={Math.min(step, last)} onChange={(e) => (setPlaying(false), setStep(Number(e.target.value)))} aria-label="Step" />
          </label>
          <p className="text-xs text-muted">Keyboard: ← → to step, space to play or pause.</p>
        </section>

        <section className="viz-code min-w-0" aria-label="Java code" ref={codeRef}>
          {code}
        </section>
      </div>
    </div>
  );
}
