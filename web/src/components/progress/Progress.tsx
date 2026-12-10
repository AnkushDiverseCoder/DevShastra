"use client";

import { CheckCircle2, Circle, CircleDot, Download, Upload } from "lucide-react";
import { useRef, useState } from "react";

import { StatusPill } from "@/components/ui/Badge";
import { Meter } from "@/components/ui/Meter";

import { countCompleted, exportProgress, importProgress, setStatus, type Status, useProgress } from "./store";

/** Progress for a set of topic keys ("section/topic"), drawn as a tick meter. */
export function ProgressBar({ keys, label, ticks = 40 }: { keys: string[]; label?: string; ticks?: number }) {
  const progress = useProgress();
  const { completed } = countCompleted(progress, keys);
  const total = keys.length;
  return (
    <div className="progress">
      <div className="progress-head">
        <span>{label ?? "Your progress"}</span>
        <span className="tabular-nums">
          <strong>{completed}</strong> / {total} completed
        </span>
      </div>
      <Meter value={completed} max={Math.max(total, 1)} ticks={ticks} label={label ?? "Your progress"} />
    </div>
  );
}

/** Compact meter for table rows: completed share of the given topics, with the percentage. */
export function ProgressMeter({ keys, label, ticks = 22 }: { keys: string[]; label: string; ticks?: number }) {
  const progress = useProgress();
  const { completed } = countCompleted(progress, keys);
  const pct = keys.length === 0 ? 0 : Math.round((completed / keys.length) * 100);
  return (
    <div className="flex items-center gap-3">
      <span className="w-11 flex-none text-sm text-muted tabular-nums">({pct}%)</span>
      <div className="min-w-[7rem] flex-1">
        <Meter value={completed} max={Math.max(keys.length, 1)} ticks={ticks} label={label} />
      </div>
    </div>
  );
}

/** Big two-tone number: completed topics out of the total, e.g. "3 / 30". */
export function ProgressValue({ keys }: { keys: string[] }) {
  const progress = useProgress();
  const { completed, inProgress } = countCompleted(progress, keys);
  return (
    <>
      <p className="stat-value">
        {completed}
        <span className="rest"> / {keys.length}</span>
      </p>
      <p className="stat-foot">
        <span>topics completed</span>
        {inProgress > 0 ? <span className="trend">{inProgress} in progress</span> : null}
      </p>
    </>
  );
}

const OPTIONS: Array<{ value: Status | "not-started"; label: string }> = [
  { value: "not-started", label: "To do" },
  { value: "in-progress", label: "Reading" },
  { value: "completed", label: "Done" },
];

/** Lets the reader mark a topic. */
export function StatusPicker({ topicKey, compact = false }: { topicKey: string; compact?: boolean }) {
  const progress = useProgress();
  const current = progress?.[topicKey] ?? "not-started";
  return (
    <div className={compact ? "status-picker compact" : "status-picker"} role="radiogroup" aria-label="Topic status">
      {OPTIONS.map((o) => {
        const active = current === o.value;
        const Icon = o.value === "completed" ? CheckCircle2 : o.value === "in-progress" ? CircleDot : Circle;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            className={`status-option status-${o.value}${active ? " active" : ""}`}
            onClick={() => setStatus(topicKey, o.value)}
            title={o.label}
          >
            <Icon size={14} aria-hidden />
            {compact ? <span className="sr-only">{o.label}</span> : <span>{o.label}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Small status dot used in topic lists. */
export function StatusDot({ topicKey }: { topicKey: string }) {
  const progress = useProgress();
  const status = progress?.[topicKey];
  const Icon = status === "completed" ? CheckCircle2 : status === "in-progress" ? CircleDot : Circle;
  return (
    <Icon
      size={18}
      aria-label={status === "completed" ? "Completed" : status === "in-progress" ? "In progress" : "Not started"}
      className={`status-dot status-${status ?? "not-started"}`}
    />
  );
}

/** Save progress to a file, or load it on another device. */
export function ProgressTransfer() {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);

  function save() {
    const blob = new Blob([exportProgress()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "devshastra-progress.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function load(file: File) {
    try {
      const count = importProgress(await file.text());
      setMessage(`Loaded ${count} topic${count === 1 ? "" : "s"}.`);
    } catch {
      setMessage("That file is not a DevShastra progress file.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <button type="button" className="btn-ghost" onClick={save}>
        <Download size={14} aria-hidden /> Save progress file
      </button>
      <button type="button" className="btn-ghost" onClick={() => input.current?.click()}>
        <Upload size={14} aria-hidden /> Load progress file
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && load(e.target.files[0])}
      />
      {message ? <span className="text-muted">{message}</span> : null}
    </div>
  );
}

/** Status as a tinted pill for tables: "● Completed", "● In progress", "● Not started". */
export function StatusBadge({ topicKey }: { topicKey: string }) {
  const progress = useProgress();
  const status = progress?.[topicKey];
  if (status === "completed") return <StatusPill>Completed</StatusPill>;
  if (status === "in-progress") return <StatusPill tone="amber" live>In progress</StatusPill>;
  return <StatusPill tone="muted">Not started</StatusPill>;
}
