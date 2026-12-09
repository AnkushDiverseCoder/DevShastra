"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";

import { ICON_NAMES, SectionIcon } from "@/components/SectionIcon";

import { type AdminSection, api } from "../_lib/client";
import { ErrorBox, Field, Loading, useLoad, useToast } from "../_lib/ui";

type Editing = Partial<AdminSection> | null;

export default function AdminSections() {
  const { data, error, loading, reload } = useLoad((signal) => api<AdminSection[]>("/sections", { signal }), []);
  const [editing, setEditing] = useState<Editing>(null);
  const toast = useToast();

  async function remove(s: AdminSection) {
    if (!confirm(`Delete the section "${s.title}"? It must have no topics.`)) return;
    try {
      await api(`/sections/${s.id}`, { method: "DELETE" });
      toast("ok", "Section deleted");
      reload();
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "Delete failed");
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title text-3xl">Sections & topics</h1>
        <button
          type="button"
          className="btn-primary"
          onClick={() => setEditing({ position: (data?.length ?? 0) + 1, icon: "book" })}
        >
          <Plus size={16} aria-hidden /> New section
        </button>
      </header>

      {editing ? (
        <SectionForm
          key={editing.id ?? "new"}
          initial={editing}
          onDone={(saved) => {
            setEditing(null);
            if (saved) reload();
          }}
        />
      ) : null}

      {loading ? <Loading /> : null}
      <ErrorBox error={error} />
      {data ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th className="w-12">#</th>
                <th>Section</th>
                <th>Topics</th>
                <th className="w-32" />
              </tr>
            </thead>
            <tbody>
              {data.map((s) => (
                <tr key={s.id}>
                  <td className="tabular-nums text-muted">{s.position}</td>
                  <td>
                    <Link href={`/admin/sections/${s.id}`} className="flex items-center gap-3 font-semibold hover:text-[var(--saffron)]">
                      <span className="section-icon h-8 w-8">
                        <SectionIcon name={s.icon} size={16} />
                      </span>
                      <span>
                        {s.title}
                        <span className="block text-xs font-normal text-muted">/{s.slug}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="tabular-nums">{s.topicCount}</td>
                  <td className="text-right">
                    <button type="button" className="btn-ghost" onClick={() => setEditing(s)} aria-label={`Edit ${s.title}`}>
                      <Pencil size={14} aria-hidden />
                    </button>
                    <button type="button" className="btn-ghost" onClick={() => remove(s)} aria-label={`Delete ${s.title}`}>
                      <Trash2 size={14} aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

function SectionForm({ initial, onDone }: { initial: Partial<AdminSection>; onDone: (saved: boolean) => void }) {
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      slug: String(f.get("slug")).trim(),
      title: String(f.get("title")).trim(),
      tagline: String(f.get("tagline")).trim(),
      icon: String(f.get("icon")),
      position: Number(f.get("position")),
      version: initial.version ?? null,
    };
    setBusy(true);
    setError(null);
    try {
      await api(initial.id ? `/sections/${initial.id}` : "/sections", {
        method: initial.id ? "PUT" : "POST",
        json: body,
      });
      toast("ok", initial.id ? "Section saved. Live now." : "Section created");
      onDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel admin-grid">
      <h2 className="wide text-lg font-bold">{initial.id ? `Edit “${initial.title}”` : "New section"}</h2>
      <Field label="Title">
        <input name="title" className="input" required maxLength={120} defaultValue={initial.title} />
      </Field>
      <Field label="Slug (URL)" hint="lowercase-words-with-hyphens. Changing it changes the URL.">
        <input name="slug" className="input" required pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={initial.slug} />
      </Field>
      <Field label="Tagline" wide>
        <input name="tagline" className="input" maxLength={300} defaultValue={initial.tagline} />
      </Field>
      <Field label="Icon">
        <select name="icon" className="select w-full" defaultValue={initial.icon ?? "book"}>
          {ICON_NAMES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Position">
        <input name="position" type="number" min={1} max={999} className="input" required defaultValue={initial.position} />
      </Field>
      <div className="wide">
        <ErrorBox error={error} />
      </div>
      <div className="wide flex gap-2">
        <button className="btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" className="btn-secondary" onClick={() => onDone(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
