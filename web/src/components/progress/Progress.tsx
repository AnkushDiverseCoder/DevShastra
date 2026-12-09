"use client";

import { CheckCircle2, Circle, CircleDot, Download, Upload } from "lucide-react";
import { useRef, useState } from "react";

import { countCompleted, exportProgress, importProgress, setStatus, type Status, useProgress } from "./store";

/** A progress bar for a set of topic keys ("section/topic"). */
export function ProgressBar({ keys, label }: { keys: string[]; label?: string }) {
  const progress = useProgress();
  const { completed, inProgress } = countCompleted(progress, keys);
  const total = keys.length;
  const done = total === 0 ? 0 : Math.round((completed / total) * 100);
  const started = total === 0 ? 0 : Math.round(((completed + inProgress) / total) * 100);
  return (
    <div className="progress" aria-label={label ?? "Progress"}>
      <div className="progress-head">
        <span>{label ?? "Your progress"}</span>
        <span className="tabular-nums">
          {progress ? `${completed}/${total} completed` : `0/${total} completed`}
        </span>
      </div>
      <div
        className="progress-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={done}
      >
        <div className="progress-started" style={{ width: `${started}%` }} />
        <div className="progress-done" style={{ width: `${done}%` }} />
      </div>
    </div>
  );
}

const OPTIONS: Array<{ value: Status | "not-started"; label: string }> = [
  { value: "not-started", label: "Not started" },
  { value: "in-progress", label: "In progress" },
  { value: "completed", label: "Completed" },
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
