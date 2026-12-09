"use client";

import { ArrowLeft, ExternalLink, LayoutList, Plus, Save, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";

import { type AdminEntry, api, type DocLink, type EntryKind, KIND_LABELS, splitList } from "../../_lib/client";
import { MDX_HELP, MdxField } from "../../_lib/MdxField";
import { ErrorBox, Field, Loading, StatusBadge, useLoad, useToast } from "../../_lib/ui";

type Draft = {
  kind: EntryKind;
  slug: string;
  title: string;
  summary: string;
  sectionSlug: string;
  bodyMdx: string;
  relatedTopics: string;
  tags: string;
  docs: DocLink[];
};

const toDraft = (e: AdminEntry): Draft => ({
  kind: e.kind,
  slug: e.slug,
  title: e.title,
  summary: e.summary,
  sectionSlug: e.sectionSlug ?? "",
  bodyMdx: e.bodyMdx,
  relatedTopics: e.relatedTopics.join(", "),
  tags: e.tags.join(", "),
  docs: e.docs,
});

/** Lower-case H2 headings without numbering, the same way the API checks them. */
function headings(mdx: string) {
  const out: string[] = [];
  let inCode = false;
  for (const line of mdx.split("\n")) {
    const t = line.trim();
    if (t.startsWith("```")) inCode = !inCode;
    else if (!inCode && t.startsWith("## ")) out.push(t.slice(3).trim().replace(/^\d+[.)]\s*/, "").toLowerCase());
  }
  return out;
}

export default function EntryEditorPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, setData } = useLoad((signal) => api<AdminEntry>(`/entries/${id}`, { signal }), [id]);
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} />;
  return <EntryEditor key={data.id} entry={data} onSaved={setData} />;
}

function EntryEditor({ entry, onSaved }: { entry: AdminEntry; onSaved: (e: AdminEntry) => void }) {
  const router = useRouter();
  const toast = useToast();
  const [draft, setDraft] = useState(() => toDraft(entry));
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(entry));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const present = headings(draft.bodyMdx);
  // Headings are those of the saved kind; after changing the kind, save to see the new format.
  const required = entry.requiredHeadings;
  const missing = required.filter((h) => !present.some((p) => p.startsWith(h.toLowerCase())));
  const numbered = entry.kind === "breakdowns";

  function insertFormat() {
    const skeleton = required
      .map((h, i) => (missing.includes(h) ? `## ${numbered ? `${i + 1}. ` : ""}${h}\n\n` : ""))
      .join("");
    const needsDiagram = entry.kind === "internals" && !draft.bodyMdx.includes("```mermaid");
    const diagram = needsDiagram ? "```mermaid\nflowchart LR\n  A --> B\n```\n\n" : "";
    set("bodyMdx", (draft.bodyMdx.trim() ? draft.bodyMdx.trimEnd() + "\n\n" : "") + diagram + skeleton);
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const saved = await api<AdminEntry>(`/entries/${entry.id}`, {
        method: "PUT",
        json: {
          ...draft,
          sectionSlug: draft.sectionSlug.trim() || null,
          relatedTopics: splitList(draft.relatedTopics),
          tags: splitList(draft.tags),
          docs: draft.docs.filter((d) => d.title.trim() || d.url.trim()),
          version: entry.version,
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
  }

  async function setStatus(status: "DRAFT" | "PUBLISHED") {
    if (dirty) {
      toast("error", "Save your changes first.");
      return;
    }
    setError(null);
    try {
      onSaved(await api<AdminEntry>(`/entries/${entry.id}/status`, { json: { status } }));
      toast("ok", status === "PUBLISHED" ? "Published. Live on the site now." : "Moved back to draft.");
    } catch (e) {
      setError(e);
    }
  }

  async function remove() {
    if (!confirm(`Delete "${entry.title}"? This cannot be undone.`)) return;
    try {
      await api(`/entries/${entry.id}`, { method: "DELETE" });
      toast("ok", "Entry deleted");
      router.push("/admin/library");
    } catch (e) {
      setError(e);
    }
  }

  return (
    <div className="space-y-5">
      <Link href="/admin/library" className="btn-ghost px-0">
        <ArrowLeft size={14} aria-hidden /> All entries
      </Link>
      <header className="admin-sticky-head">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">{draft.title || "Untitled"}</h1>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <StatusBadge status={entry.status} />
            <span>{entry.kindLabel}</span>
            <a href={`/${entry.kind}/${entry.slug}`} target="_blank" rel="noreferrer" className="hover:underline">
              View page <ExternalLink size={12} className="inline" aria-hidden />
            </a>
            {dirty ? <span className="text-[var(--amber)]">Unsaved changes</span> : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {entry.status === "DRAFT" ? (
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
      {entry.issues.length > 0 && !error ? (
        <div className="callout callout-info text-sm">
          <div className="callout-title">Before it can be published</div>
          <ul className="list-disc pl-5">
            {entry.issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="panel admin-grid">
        <Field label="Title">
          <input className="input" value={draft.title} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <Field label="Slug (URL)">
          <input className="input" value={draft.slug} onChange={(e) => set("slug", e.target.value)} />
        </Field>
        <Field label="Library" hint="changing it moves the page to a new URL">
          <select className="select w-full" value={draft.kind} onChange={(e) => set("kind", e.target.value as EntryKind)}>
            {(Object.keys(KIND_LABELS) as EntryKind[]).map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Section slug" hint="optional; listed on that section's page">
          <input className="input" value={draft.sectionSlug} onChange={(e) => set("sectionSlug", e.target.value)} />
        </Field>
        <Field label="Summary" hint="one or two sentences, shown on cards and in search" wide>
          <textarea className="input" rows={2} value={draft.summary} onChange={(e) => set("summary", e.target.value)} />
        </Field>
        <Field label="Related topics" hint="section/topic keys, comma separated; the entry appears under “See also”" wide>
          <input className="input" value={draft.relatedTopics} onChange={(e) => set("relatedTopics", e.target.value)} />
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
      </div>

      <div className="panel space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="admin-label">Required sections:</span>
          {required.map((h) => {
            const ok = !missing.includes(h);
            return (
              <span key={h} className={`chip ${ok ? "text-[var(--green)]" : "text-muted"}`}>
                {ok ? "✓ " : ""}
                {h}
              </span>
            );
          })}
          {entry.kind === "internals" ? (
            <span className={`chip ${draft.bodyMdx.includes("```mermaid") ? "text-[var(--green)]" : "text-muted"}`}>
              {draft.bodyMdx.includes("```mermaid") ? "✓ " : ""}a mermaid diagram
            </span>
          ) : null}
          {missing.length > 0 ? (
            <button type="button" className="btn-ghost" onClick={insertFormat}>
              <LayoutList size={14} aria-hidden /> {draft.bodyMdx.trim() ? "Append the format" : "Insert the format"}
            </button>
          ) : null}
        </div>
        <MdxField label="Body (MDX)" value={draft.bodyMdx} onChange={(v) => set("bodyMdx", v)} rows={34} help={MDX_HELP} />
      </div>

      <div>
        <button type="button" className="btn-danger" onClick={remove}>
          <Trash2 size={14} aria-hidden /> Delete entry
        </button>
        <span className="ml-3 text-xs text-muted">Unpublish first.</span>
      </div>
    </div>
  );
}
