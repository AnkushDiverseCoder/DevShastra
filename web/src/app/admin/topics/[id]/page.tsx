"use client";

import { ArrowLeft, ExternalLink, Plus, Save, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { type AdminTopic, api, type DocLink, splitList } from "../../_lib/client";
import { MDX_HELP, MdxField } from "../../_lib/MdxField";
import { Counts, ErrorBox, Field, Loading, StatusBadge, useLoad, useToast } from "../../_lib/ui";
import { QuestionsEditor } from "./QuestionsEditor";

type Tab = "details" | "lesson" | "cheatsheet" | "questions";

type Draft = {
  slug: string;
  title: string;
  summary: string;
  position: number;
  readMinutes: number;
  lessonMdx: string;
  cheatsheetMdx: string;
  prerequisites: string;
  tags: string;
  docs: DocLink[];
};

const toDraft = (t: AdminTopic): Draft => ({
  slug: t.slug,
  title: t.title,
  summary: t.summary,
  position: t.position,
  readMinutes: t.readMinutes,
  lessonMdx: t.lessonMdx,
  cheatsheetMdx: t.cheatsheetMdx,
  prerequisites: t.prerequisites.join(", "),
  tags: t.tags.join(", "),
  docs: t.docs,
});

export default function TopicEditor() {
  const { id } = useParams<{ id: string }>();
  const { data: topic, error: loadError, loading, setData } = useLoad(
    (signal) => api<AdminTopic>(`/topics/${id}`, { signal }),
    [id],
  );
  if (loading) return <Loading />;
  if (loadError || !topic) return <ErrorBox error={loadError} />;
  return <Editor key={topic.id} topic={topic} onSaved={setData} />;
}

function Editor({ topic, onSaved }: { topic: AdminTopic; onSaved: (t: AdminTopic) => void }) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("details");
  const [draft, setDraft] = useState<Draft>(() => toDraft(topic));
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(topic));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const save = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await api<AdminTopic>(`/topics/${topic.id}`, {
        method: "PUT",
        json: {
          ...draft,
          prerequisites: splitList(draft.prerequisites),
          tags: splitList(draft.tags),
          docs: draft.docs.filter((d) => d.title.trim() || d.url.trim()),
          version: topic.version,
        },
      });
      onSaved(saved);
      setDraft(toDraft(saved));
      toast("ok", saved.status === "PUBLISHED" ? "Saved. Live on the site now." : "Saved (draft).");
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }, [draft, topic.id, topic.version, onSaved, toast]);

  // Ctrl/Cmd+S saves; warn before leaving with unsaved changes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        if (dirty && !busy) save();
      }
    };
    const onLeave = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [dirty, busy, save]);

  async function setStatus(status: "DRAFT" | "PUBLISHED") {
    if (dirty) {
      toast("error", "Save your changes first.");
      return;
    }
    setError(null);
    try {
      const saved = await api<AdminTopic>(`/topics/${topic.id}/status`, { json: { status } });
      onSaved(saved);
      toast("ok", status === "PUBLISHED" ? "Published. Live on the site now." : "Moved back to draft.");
    } catch (e) {
      setError(e);
    }
  }

  async function remove() {
    if (!confirm(`Delete "${topic.title}" and all its questions? This cannot be undone.`)) return;
    try {
      await api(`/topics/${topic.id}`, { method: "DELETE" });
      toast("ok", "Topic deleted");
      router.push(`/admin/sections/${topic.sectionId}`);
    } catch (e) {
      setError(e);
    }
  }

  return (
    <div className="space-y-5">
      <Link href={`/admin/sections/${topic.sectionId}`} className="btn-ghost px-0">
        <ArrowLeft size={14} aria-hidden /> {topic.sectionTitle}
      </Link>

      <header className="admin-sticky-head">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">{draft.title || "Untitled"}</h1>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <StatusBadge status={topic.status} />
            <Counts c={topic.questionCounts} />
            <a href={`/${topic.sectionSlug}/${topic.slug}`} target="_blank" rel="noreferrer" className="hover:underline">
              View page <ExternalLink size={12} className="inline" aria-hidden />
            </a>
            {dirty ? <span className="text-[var(--amber)]">Unsaved changes</span> : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {topic.status === "DRAFT" ? (
            <button type="button" className="btn-secondary" onClick={() => setStatus("PUBLISHED")}>
              Publish
            </button>
          ) : (
            <button type="button" className="btn-secondary" onClick={() => setStatus("DRAFT")}>
              Unpublish
            </button>
          )}
          <button type="button" className="btn-primary" onClick={save} disabled={!dirty || busy}>
            <Save size={15} aria-hidden /> {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </header>

      <ErrorBox error={error} />
      {topic.issues.length > 0 && !error ? (
        <div className="callout callout-info text-sm">
          <div className="callout-title">Before it can be published</div>
          <ul className="list-disc pl-5">
            {topic.issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="tabs" role="tablist">
        {(
          [
            ["details", "Details"],
            ["lesson", "Lesson"],
            ["cheatsheet", "Cheat sheet"],
            ["questions", `Questions (${topic.questionCounts.total}/50)`],
          ] as const
        ).map(([value, label]) => (
          <button key={value} role="tab" className="tab" aria-selected={tab === value} onClick={() => setTab(value)}>
            {label}
          </button>
        ))}
      </div>

      {tab === "details" ? (
        <div className="panel admin-grid">
          <Field label="Title">
            <input className="input" value={draft.title} onChange={(e) => set("title", e.target.value)} maxLength={200} />
          </Field>
          <Field label="Slug (URL)" hint="Renaming updates prerequisites and project links that point here.">
            <input className="input" value={draft.slug} onChange={(e) => set("slug", e.target.value)} />
          </Field>
          <Field label="Summary" wide>
            <textarea
              className="input"
              rows={2}
              maxLength={600}
              value={draft.summary}
              onChange={(e) => set("summary", e.target.value)}
            />
          </Field>
          <Field label="Position">
            <input
              type="number"
              className="input"
              min={1}
              max={999}
              value={draft.position}
              onChange={(e) => set("position", Number(e.target.value))}
            />
          </Field>
          <Field label="Read time (minutes)">
            <input
              type="number"
              className="input"
              min={1}
              max={120}
              value={draft.readMinutes}
              onChange={(e) => set("readMinutes", Number(e.target.value))}
            />
          </Field>
          <Field label="Prerequisites" hint="section/topic keys, comma separated, e.g. java-core/how-java-runs" wide>
            <input className="input" value={draft.prerequisites} onChange={(e) => set("prerequisites", e.target.value)} />
          </Field>
          <Field label="Tags" hint="comma separated" wide>
            <input className="input" value={draft.tags} onChange={(e) => set("tags", e.target.value)} />
          </Field>
          <div className="wide space-y-2">
            <span className="admin-label">Official docs links (at least one, https)</span>
            {draft.docs.map((d, i) => (
              <div key={i} className="flex gap-2">
                <input
                  className="input"
                  placeholder="Title"
                  value={d.title}
                  onChange={(e) => set("docs", draft.docs.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
                />
                <input
                  className="input"
                  placeholder="https://…"
                  value={d.url}
                  onChange={(e) => set("docs", draft.docs.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
                />
                <button
                  type="button"
                  className="btn-ghost"
                  aria-label="Remove link"
                  onClick={() => set("docs", draft.docs.filter((_, j) => j !== i))}
                >
                  <X size={14} aria-hidden />
                </button>
              </div>
            ))}
            <button type="button" className="btn-ghost" onClick={() => set("docs", [...draft.docs, { title: "", url: "" }])}>
              <Plus size={14} aria-hidden /> Add docs link
            </button>
          </div>
          <div className="wide border-t border-[var(--border)] pt-4">
            <button type="button" className="btn-danger" onClick={remove}>
              <Trash2 size={14} aria-hidden /> Delete topic
            </button>
            <span className="ml-3 text-xs text-muted">Unpublish first. Deletes its questions too.</span>
          </div>
        </div>
      ) : null}

      {tab === "lesson" ? (
        <div className="panel">
          <MdxField label="Lesson (MDX)" value={draft.lessonMdx} onChange={(v) => set("lessonMdx", v)} rows={30} help={MDX_HELP} />
        </div>
      ) : null}

      {tab === "cheatsheet" ? (
        <div className="panel">
          <MdxField
            label="Cheat sheet (MDX)"
            value={draft.cheatsheetMdx}
            onChange={(v) => set("cheatsheetMdx", v)}
            rows={30}
            help={MDX_HELP}
          />
        </div>
      ) : null}

      {tab === "questions" ? <QuestionsEditor topicId={topic.id} onChanged={() => api<AdminTopic>(`/topics/${topic.id}`).then(onSaved)} /> : null}
    </div>
  );
}
