"use client";

import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { type ReactNode, useMemo, useRef, useState } from "react";

import { TYPE_LABELS } from "@/lib/labels";
import type { Level, QuestionType } from "@/lib/types";

export type QuestionItem = {
  key: string;
  number: number;
  level: Level;
  type: QuestionType;
  body: ReactNode; // rendered on the server
};

const LEVELS: Array<{ value: Level; label: string }> = [
  { value: "MEDIUM", label: "Medium" },
  { value: "HARD", label: "Hard" },
  { value: "ADVANCED", label: "Advanced" },
];


/** Level tabs, a type filter and expand/collapse for the questions rendered on the server. */
export function QuestionBrowser({ items }: { items: QuestionItem[] }) {
  const [level, setLevel] = useState<Level | "ALL">("ALL");
  const [type, setType] = useState<QuestionType | "ALL">("ALL");
  const list = useRef<HTMLDivElement>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: items.length };
    for (const i of items) c[i.level] = (c[i.level] ?? 0) + 1;
    return c;
  }, [items]);

  const types = useMemo(() => [...new Set(items.map((i) => i.type))], [items]);
  const visible = items.filter((i) => (level === "ALL" || i.level === level) && (type === "ALL" || i.type === type));

  function toggleAll(open: boolean) {
    list.current?.querySelectorAll("details").forEach((d) => (d.open = open));
  }

  return (
    <div>
      <div className="q-toolbar">
        <div className="tabs" role="tablist" aria-label="Difficulty">
          <button role="tab" aria-selected={level === "ALL"} className="tab" onClick={() => setLevel("ALL")}>
            All <span className="tab-count">{counts.ALL}</span>
          </button>
          {LEVELS.map((l) => (
            <button
              key={l.value}
              role="tab"
              aria-selected={level === l.value}
              className={`tab tab-${l.value.toLowerCase()}`}
              onClick={() => setLevel(l.value)}
            >
              {l.label} <span className="tab-count">{counts[l.value] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="select"
            value={type}
            onChange={(e) => setType(e.target.value as QuestionType | "ALL")}
            aria-label="Question type"
          >
            <option value="ALL">All types</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          <button type="button" className="btn-ghost" onClick={() => toggleAll(true)}>
            <ChevronsUpDown size={14} aria-hidden /> Expand all
          </button>
          <button type="button" className="btn-ghost" onClick={() => toggleAll(false)}>
            <ChevronsDownUp size={14} aria-hidden /> Collapse
          </button>
        </div>
      </div>

      <div ref={list} className="q-list">
        {items.map((i) => (
          <div key={i.key} hidden={!visible.includes(i)}>
            {i.body}
          </div>
        ))}
        {visible.length === 0 ? <p className="text-muted">No questions match these filters.</p> : null}
      </div>
    </div>
  );
}

