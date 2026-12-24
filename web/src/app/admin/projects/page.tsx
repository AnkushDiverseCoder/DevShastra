"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { type AdminProject, api } from "../_lib/client";
import { ErrorBox, Field, Loading, StatusBadge, useLoad, useToast } from "../_lib/ui";

export default function AdminProjects() {
  const { data, error, loading } = useLoad((signal) => api<AdminProject[]>("/projects", { signal }), []);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<unknown>(null);
  const router = useRouter();
  const toast = useToast();

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setCreateError(null);
    try {
      const p = await api<AdminProject>("/projects", {
        json: {
          slug: String(f.get("slug")).trim(),
          title: String(f.get("title")).trim(),
          summary: "",
          level: String(f.get("level")),
          kind: String(f.get("kind")),
          sectionSlug: null,
          relatedTopics: [],
          tags: [],
          stack: [],
          scaleTarget: "",
          readmeMdx: "",
          version: null,
        },
      });
      toast("ok", "Project created. Live on the site now.");
      router.push(`/admin/projects/${p.id}`);
    } catch (err) {
      setCreateError(err);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title text-3xl">Projects</h1>
        <button type="button" className="btn-primary" onClick={() => setCreating((c) => !c)}>
          <Plus size={16} aria-hidden /> New project
        </button>
      </header>

      {creating ? (
        <form onSubmit={create} className="panel admin-grid">
          <h2 className="wide text-lg font-bold">New project (live as soon as you create it)</h2>
          <Field label="Title">
            <input name="title" className="input" required maxLength={200} />
          </Field>
          <Field label="Slug (URL)" hint="lowercase-words-with-hyphens">
            <input name="slug" className="input" required pattern="[a-z0-9]+(-[a-z0-9]+)*" />
          </Field>
          <Field label="Level">
            <select name="level" className="select w-full" defaultValue="HARD">
              <option>MEDIUM</option>
              <option>HARD</option>
              <option>ADVANCED</option>
            </select>
          </Field>
          <Field label="Kind">
            <select name="kind" className="select w-full" defaultValue="PROJECT">
              <option value="PROJECT">Mini project</option>
              <option value="TEMPLATE">Starter template</option>
            </select>
          </Field>
          <div className="wide">
            <ErrorBox error={createError} />
          </div>
          <div className="wide">
            <button className="btn-primary">Create and open editor</button>
          </div>
        </form>
      ) : null}

      {loading ? <Loading /> : null}
      <ErrorBox error={error} />
      {data ? (
        data.length === 0 ? (
          <p className="text-muted">No projects yet.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Status</th>
                  <th>Code</th>
                  <th>Still missing</th>
                </tr>
              </thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/admin/projects/${p.id}`} className="font-semibold hover:text-[var(--saffron)]">
                        {p.title}
                      </Link>
                      <div className="text-xs text-muted">
                        /projects/{p.slug}
                        {p.kind === "TEMPLATE" ? " · starter template" : ""}
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="text-sm">{p.codeSizeBytes > 0 ? `${Math.ceil(p.codeSizeBytes / 1024)} KB` : "—"}</td>
                    <td className="text-sm">
                      {p.issues.length === 0 ? (
                        <span className="text-[var(--green)]">Ready</span>
                      ) : (
                        <span className="text-muted">{p.issues.length} to fix</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </div>
  );
}
