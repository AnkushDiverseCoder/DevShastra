"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";

import { LANGUAGES_FOR_EDITOR } from "../../_lib/languages";
import { type AdminQuestion, api, splitLines, splitList } from "../../_lib/client";
import { ErrorBox, Field, Loading, useLoad, useToast } from "../../_lib/ui";

const LEVELS = ["MEDIUM", "HARD", "ADVANCED"] as const;
const TYPES = ["CONCEPT", "OUTPUT", "CODE", "DEBUG", "SCENARIO", "INTERNALS"] as const;
const TARGET = { MEDIUM: 15, HARD: 20, ADVANCED: 15 };

export function QuestionsEditor({ topicId, onChanged }: { topicId: number; onChanged: () => void }) {
  const { data, error, loading, reload } = useLoad(
    (signal) => api<AdminQuestion[]>(`/topics/${topicId}/questions`, { signal }),
    [topicId],
  );
  const [editing, setEditing] = useState<Partial<AdminQuestion> | null>(null);
  const [level, setLevel] = useState<(typeof LEVELS)[number] | "ALL">("ALL");
  const toast = useToast();

  async function remove(q: AdminQuestion) {
    if (!confirm(`Delete question "${q.key}"?`)) return;
    try {
      await api(`/questions/${q.id}`, { method: "DELETE" });
      toast("ok", "Question deleted");
      reload();
      onChanged();
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "Delete failed");
    }
  }

  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} />;
  const count = (l: string) => data.filter((q) => q.level === l).length;
  const shown = data.filter((q) => level === "ALL" || q.level === level);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="tabs" role="tablist">
          <button role="tab" className="tab" aria-selected={level === "ALL"} onClick={() => setLevel("ALL")}>
            All <span className="tab-count">{data.length}/50</span>
          </button>
          {LEVELS.map((l) => (
            <button key={l} role="tab" className="tab" aria-selected={level === l} onClick={() => setLevel(l)}>
              {l.toLowerCase()}{" "}
              <span className={`tab-count ${count(l) === TARGET[l] ? "count-ok" : "count-low"}`}>
                {count(l)}/{TARGET[l]}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn-primary"
          onClick={() => setEditing({ level: level === "ALL" ? "MEDIUM" : level, type: "CONCEPT" })}
        >
          <Plus size={16} aria-hidden /> New question
        </button>
      </div>

      {editing ? (
        <QuestionForm
          key={editing.id ?? "new"}
          topicId={topicId}
          initial={editing}
          onDone={(saved) => {
            setEditing(null);
            if (saved) {
              reload();
              onChanged();
            }
          }}
        />
      ) : null}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th className="w-12">#</th>
              <th>Question</th>
              <th>Level</th>
              <th>Type</th>
              <th className="w-24" />
            </tr>
          </thead>
          <tbody>
            {shown.map((q) => (
              <tr key={q.id}>
                <td className="tabular-nums text-muted">{q.position}</td>
                <td>
                  <span className="line-clamp-2">{q.question}</span>
                  <span className="text-xs text-muted">{q.key}</span>
                </td>
                <td>
                  <span className={`badge badge-${q.level.toLowerCase()}`}>{q.level.toLowerCase()}</span>
                </td>
                <td className="text-sm">{q.type.toLowerCase()}</td>
                <td className="text-right">
                  <button type="button" className="btn-ghost" onClick={() => setEditing(q)} aria-label={`Edit ${q.key}`}>
                    <Pencil size={14} aria-hidden />
                  </button>
                  <button type="button" className="btn-ghost" onClick={() => remove(q)} aria-label={`Delete ${q.key}`}>
                    <Trash2 size={14} aria-hidden />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function QuestionForm({
  topicId,
  initial,
  onDone,
}: {
  topicId: number;
  initial: Partial<AdminQuestion>;
  onDone: (saved: boolean) => void;
}) {
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const str = (k: string) => String(f.get(k) ?? "");
    const code = str("code");
    const body = {
      key: str("key").trim(),
      position: f.get("position") ? Number(f.get("position")) : null,
      level: str("level"),
      type: str("type"),
      question: str("question").trim(),
      shortAnswer: str("shortAnswer").trim(),
      answer: str("answer").trim(),
      code: code.trim() ? code.replace(/\s+$/, "") : "",
      codeLang: code.trim() ? str("codeLang") : "",
      followUps: splitLines(str("followUps")),
      mistakes: splitLines(str("mistakes")),
      docsUrl: str("docsUrl").trim(),
      tags: splitList(str("tags")),
      version: initial.version ?? null,
    };
    setBusy(true);
    setError(null);
    try {
      await api(initial.id ? `/questions/${initial.id}` : `/topics/${topicId}/questions`, {
        method: initial.id ? "PUT" : "POST",
        json: body,
      });
      toast("ok", initial.id ? "Question saved" : "Question added");
      onDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel admin-grid">
      <h3 className="wide text-lg font-bold">{initial.id ? `Edit ${initial.key}` : "New question"}</h3>
      <Field label="Key" hint="short-id-like-this, unique in the topic (used in links)">
        <input name="key" className="input" required pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={initial.key} />
      </Field>
      <Field label="Position" hint="empty = add at the end">
        <input name="position" type="number" min={1} max={999} className="input" defaultValue={initial.position} />
      </Field>
      <Field label="Level">
        <select name="level" className="select w-full" defaultValue={initial.level}>
          {LEVELS.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </Field>
      <Field label="Type">
        <select name="type" className="select w-full" defaultValue={initial.type}>
          {TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </Field>
      <Field label="Question (Markdown)" wide>
        <textarea name="question" className="textarea" rows={3} required defaultValue={initial.question} />
      </Field>
      <Field label="Short answer (the one-line interview answer)" wide>
        <textarea name="shortAnswer" className="textarea" rows={2} required defaultValue={initial.shortAnswer} />
      </Field>
      <Field label="Full answer (Markdown)" wide>
        <textarea name="answer" className="textarea" rows={8} required defaultValue={initial.answer} />
      </Field>
      <Field label="Code (optional)" hint="Shown with the question for OUTPUT and DEBUG, with the answer otherwise." wide>
        <textarea name="code" className="textarea" rows={8} defaultValue={initial.code} />
      </Field>
      <Field label="Code language">
        <select name="codeLang" className="select w-full" defaultValue={initial.codeLang || "java"}>
          {LANGUAGES_FOR_EDITOR.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </Field>
      <Field label="Official docs link" hint="https only">
        <input name="docsUrl" type="url" className="input" required pattern="https://.+" defaultValue={initial.docsUrl} />
      </Field>
      <Field label="Follow-ups (one per line)">
        <textarea name="followUps" className="textarea" rows={3} defaultValue={initial.followUps?.join("\n")} />
      </Field>
      <Field label="Common mistakes (one per line)">
        <textarea name="mistakes" className="textarea" rows={3} defaultValue={initial.mistakes?.join("\n")} />
      </Field>
      <Field label="Tags" hint="comma separated" wide>
        <input name="tags" className="input" defaultValue={initial.tags?.join(", ")} />
      </Field>
      <div className="wide">
        <ErrorBox error={error} />
      </div>
      <div className="wide flex gap-2">
        <button className="btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save question"}
        </button>
        <button type="button" className="btn-secondary" onClick={() => onDone(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
