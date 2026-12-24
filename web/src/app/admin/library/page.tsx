"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { type AdminEntry, type AdminEntrySummary, api, type EntryKind, KIND_LABELS } from "../_lib/client";
import { ErrorBox, Field, Loading, StatusBadge, useLoad, useToast } from "../_lib/ui";

const KINDS = Object.keys(KIND_LABELS) as EntryKind[];

export default function AdminLibrary() {
  const [kind, setKind] = useState<EntryKind | "all">("all");
  const { data, error, loading } = useLoad(
    (signal) => api<AdminEntrySummary[]>(kind === "all" ? "/entries" : `/entries?kind=${kind}`, { signal }),
    [kind],
  );
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<unknown>(null);
  const router = useRouter();
  const toast = useToast();

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setCreateError(null);
    try {
      const entry = await api<AdminEntry>("/entries", {
        json: {
          kind: String(f.get("kind")),
          slug: String(f.get("slug")).trim(),
          title: String(f.get("title")).trim(),
          summary: "",
          sectionSlug: null,
          bodyMdx: "",
          relatedTopics: [],
          tags: [],
          docs: [],
          version: null,
        },
      });
      toast("ok", "Entry created. Live on the site now.");
      router.push(`/admin/library/${entry.id}`);
    } catch (err) {
      setCreateError(err);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title text-3xl">Library</h1>
        <button type="button" className="btn-primary" onClick={() => setCreating((c) => !c)}>
          <Plus size={16} aria-hidden /> New entry
        </button>
      </header>

      {creating ? (
        <form onSubmit={create} className="panel admin-grid">
          <h2 className="wide text-lg font-bold">New entry (live as soon as you create it)</h2>
          <Field label="Library">
            <select name="kind" className="select w-full" defaultValue={kind === "all" ? "compare" : kind}>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Title">
            <input name="title" className="input" required maxLength={200} />
          </Field>
          <Field label="Slug (URL)" hint="lowercase-words-with-hyphens">
            <input name="slug" className="input" required pattern="[a-z0-9]+(-[a-z0-9]+)*" />
          </Field>
          <div className="wide">
            <ErrorBox error={createError} />
          </div>
          <div className="wide">
            <button className="btn-primary">Create and open editor</button>
          </div>
        </form>
      ) : null}

      <div className="tabs flex-wrap" role="tablist" aria-label="Library">
        {(["all", ...KINDS] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            className="tab"
            onClick={() => setKind(k)}
          >
            {k === "all" ? "All" : KIND_LABELS[k]}
          </button>
        ))}
      </div>

      {loading ? <Loading /> : null}
      <ErrorBox error={error} />
      {data ? (
        data.length === 0 ? (
          <p className="text-muted">No entries yet.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Entry</th>
                  <th>Library</th>
                  <th>Status</th>
                  <th>Still missing</th>
                </tr>
              </thead>
              <tbody>
                {data.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <Link href={`/admin/library/${e.id}`} className="font-semibold hover:text-[var(--saffron)]">
                        {e.title}
                      </Link>
                      <div className="text-xs text-muted">
                        /{e.kind}/{e.slug}
                      </div>
                    </td>
                    <td className="text-sm">{KIND_LABELS[e.kind]}</td>
                    <td>
                      <StatusBadge status={e.status} />
                    </td>
                    <td className="text-sm">
                      {e.issues.length === 0 ? (
                        <span className="text-[var(--green)]">Ready</span>
                      ) : (
                        <span className="text-muted">{e.issues.length} to fix</span>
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
