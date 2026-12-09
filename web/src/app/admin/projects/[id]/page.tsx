"use client";

import { ArrowLeft, ExternalLink, Save, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { type AdminProject, api, splitList } from "../../_lib/client";
import { MDX_HELP, MdxField } from "../../_lib/MdxField";
import { ErrorBox, Field, Loading, StatusBadge, useLoad, useToast } from "../../_lib/ui";

type Draft = {
  slug: string;
  title: string;
  summary: string;
  level: string;
  kind: string;
  sectionSlug: string;
  relatedTopics: string;
  tags: string;
  stack: string;
  scaleTarget: string;
  readmeMdx: string;
};

const toDraft = (p: AdminProject): Draft => ({
  slug: p.slug,
  title: p.title,
  summary: p.summary,
  level: p.level,
  kind: p.kind,
  sectionSlug: p.sectionSlug ?? "",
  relatedTopics: p.relatedTopics.join(", "),
  tags: p.tags.join(", "),
  stack: p.stack.join(", "),
  scaleTarget: p.scaleTarget,
  readmeMdx: p.readmeMdx,
});

export default function ProjectEditorPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, setData } = useLoad((signal) => api<AdminProject>(`/projects/${id}`, { signal }), [id]);
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} />;
  return <ProjectEditor key={data.id} project={data} onSaved={setData} />;
}

function ProjectEditor({ project, onSaved }: { project: AdminProject; onSaved: (p: AdminProject) => void }) {
  const router = useRouter();
  const toast = useToast();
  const [draft, setDraft] = useState(() => toDraft(project));
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(project));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const saved = await api<AdminProject>(`/projects/${project.id}`, {
        method: "PUT",
        json: {
          ...draft,
          sectionSlug: draft.sectionSlug.trim() || null,
          relatedTopics: splitList(draft.relatedTopics),
          tags: splitList(draft.tags),
          stack: splitList(draft.stack),
          version: project.version,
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

  async function upload(f: File) {
    setError(null);
    setBusy(true);
    try {
      const body = new FormData();
      body.append("file", f);
      const saved = await api<AdminProject>(`/projects/${project.id}/code`, { method: "PUT", body });
      onSaved(saved);
      toast("ok", `Code uploaded (${Math.ceil(saved.codeSizeBytes / 1024)} KB)`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  }

  async function setStatus(status: "DRAFT" | "PUBLISHED") {
    if (dirty) {
      toast("error", "Save your changes first.");
      return;
    }
    setError(null);
    try {
      onSaved(await api<AdminProject>(`/projects/${project.id}/status`, { json: { status } }));
      toast("ok", status === "PUBLISHED" ? "Published. Live on the site now." : "Moved back to draft.");
    } catch (e) {
      setError(e);
    }
  }

  async function remove() {
    if (!confirm(`Delete "${project.title}" and its code? This cannot be undone.`)) return;
    try {
      await api(`/projects/${project.id}`, { method: "DELETE" });
      toast("ok", "Project deleted");
      router.push("/admin/projects");
    } catch (e) {
      setError(e);
    }
  }

  return (
    <div className="space-y-5">
      <Link href="/admin/projects" className="btn-ghost px-0">
        <ArrowLeft size={14} aria-hidden /> All projects
      </Link>
      <header className="admin-sticky-head">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">{draft.title || "Untitled"}</h1>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <StatusBadge status={project.status} />
            <a href={`/projects/${project.slug}`} target="_blank" rel="noreferrer" className="hover:underline">
              View page <ExternalLink size={12} className="inline" aria-hidden />
            </a>
            {dirty ? <span className="text-[var(--amber)]">Unsaved changes</span> : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {project.status === "DRAFT" ? (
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
      {project.issues.length > 0 && !error ? (
        <div className="callout callout-info text-sm">
          <div className="callout-title">Before it can be published</div>
          <ul className="list-disc pl-5">
            {project.issues.map((i) => (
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
        <Field label="Summary" wide>
          <textarea className="input" rows={2} value={draft.summary} onChange={(e) => set("summary", e.target.value)} />
        </Field>
        <Field label="Level">
          <select className="select w-full" value={draft.level} onChange={(e) => set("level", e.target.value)}>
            <option>MEDIUM</option>
            <option>HARD</option>
            <option>ADVANCED</option>
          </select>
        </Field>
        <Field label="Kind" hint="templates are listed on /templates">
          <select className="select w-full" value={draft.kind} onChange={(e) => set("kind", e.target.value)}>
            <option value="PROJECT">Mini project</option>
            <option value="TEMPLATE">Starter template</option>
          </select>
        </Field>
        <Field label="Section slug" hint="optional, e.g. java-core">
          <input className="input" value={draft.sectionSlug} onChange={(e) => set("sectionSlug", e.target.value)} />
        </Field>
        <Field label="Related topics" hint="section/topic keys, comma separated" wide>
          <input className="input" value={draft.relatedTopics} onChange={(e) => set("relatedTopics", e.target.value)} />
        </Field>
        <Field label="Tags" hint="comma separated (at least one)">
          <input className="input" value={draft.tags} onChange={(e) => set("tags", e.target.value)} />
        </Field>
        <Field label="Stack" hint="comma separated, e.g. Java 21, JUnit 5">
          <input className="input" value={draft.stack} onChange={(e) => set("stack", e.target.value)} />
        </Field>
        <Field label="Scale target" hint="e.g. 1M ops/s on 16 threads" wide>
          <input className="input" value={draft.scaleTarget} onChange={(e) => set("scaleTarget", e.target.value)} />
        </Field>
        <div className="wide">
          <span className="admin-label">Source code (ZIP)</span>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <button type="button" className="btn-secondary" onClick={() => file.current?.click()} disabled={busy}>
              <Upload size={15} aria-hidden /> {project.codeSizeBytes > 0 ? "Replace ZIP" : "Upload ZIP"}
            </button>
            <input
              ref={file}
              type="file"
              accept=".zip,application/zip"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
            />
            {project.codeSizeBytes > 0 ? (
              <span className="text-sm text-muted">
                {Math.ceil(project.codeSizeBytes / 1024)} KB · sha256 {project.codeSha256?.slice(0, 12)}…{" "}
                <a className="underline" href={`/api/download/project/${project.slug}`}>
                  download
                </a>
              </span>
            ) : (
              <span className="text-sm text-muted">No code yet.</span>
            )}
          </div>
          <p className="admin-hint mt-1">
            Up to 25 MB. node_modules, target, .git and .env files are removed automatically.
          </p>
        </div>
      </div>

      <div className="panel">
        <MdxField label="README (MDX)" value={draft.readmeMdx} onChange={(v) => set("readmeMdx", v)} rows={30} help={MDX_HELP} />
      </div>

      <div>
        <button type="button" className="btn-danger" onClick={remove}>
          <Trash2 size={14} aria-hidden /> Delete project
        </button>
        <span className="ml-3 text-xs text-muted">Unpublish first.</span>
      </div>
    </div>
  );
}
