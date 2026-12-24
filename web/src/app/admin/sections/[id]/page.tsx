"use client";

import { ArrowLeft, ExternalLink, Plus } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { type AdminSection, type AdminTopic, type AdminTopicSummary, api } from "../../_lib/client";
import { Counts, ErrorBox, Field, Loading, StatusBadge, useLoad, useToast } from "../../_lib/ui";

export default function AdminSectionTopics() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const { data, error: loadError, loading } = useLoad(
    async (signal) => {
      const [sections, topics] = await Promise.all([
        api<AdminSection[]>("/sections", { signal }),
        api<AdminTopicSummary[]>(`/sections/${id}/topics`, { signal }),
      ]);
      return { section: sections.find((s) => String(s.id) === id) ?? null, topics };
    },
    [id],
  );

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError(null);
    try {
      const topic = await api<AdminTopic>(`/sections/${id}/topics`, {
        json: {
          slug: String(f.get("slug")).trim(),
          title: String(f.get("title")).trim(),
          summary: "",
          position: Number(f.get("position")),
          readMinutes: Number(f.get("readMinutes")),
          lessonMdx: "",
          cheatsheetMdx: "",
          prerequisites: [],
          tags: [],
          docs: [],
          version: null,
        },
      });
      toast("ok", "Topic created. Live on the site now.");
      router.push(`/admin/topics/${topic.id}`);
    } catch (err) {
      setError(err);
    }
  }

  if (loading) return <Loading />;
  if (loadError || !data) return <ErrorBox error={loadError} />;
  const { section, topics } = data;

  return (
    <div className="space-y-6">
      <Link href="/admin/sections" className="btn-ghost px-0">
        <ArrowLeft size={14} aria-hidden /> All sections
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title text-3xl">{section?.title ?? "Section"}</h1>
          {section ? (
            <a href={`/${section.slug}`} target="_blank" rel="noreferrer" className="text-sm text-muted hover:underline">
              /{section.slug} <ExternalLink size={12} className="inline" aria-hidden />
            </a>
          ) : null}
        </div>
        <button type="button" className="btn-primary" onClick={() => setCreating((c) => !c)}>
          <Plus size={16} aria-hidden /> New topic
        </button>
      </header>

      {creating ? (
        <form onSubmit={create} className="panel admin-grid">
          <h2 className="wide text-lg font-bold">New topic (live as soon as you create it)</h2>
          <Field label="Title">
            <input name="title" className="input" required maxLength={200} />
          </Field>
          <Field label="Slug (URL)" hint="lowercase-words-with-hyphens">
            <input name="slug" className="input" required pattern="[a-z0-9]+(-[a-z0-9]+)*" />
          </Field>
          <Field label="Position">
            <input name="position" type="number" className="input" min={1} max={999} required defaultValue={topics.length + 1} />
          </Field>
          <Field label="Read time (minutes)">
            <input name="readMinutes" type="number" className="input" min={1} max={120} required defaultValue={15} />
          </Field>
          <div className="wide">
            <ErrorBox error={error} />
          </div>
          <div className="wide">
            <button className="btn-primary">Create and open editor</button>
          </div>
        </form>
      ) : null}

      {topics.length === 0 ? (
        <p className="text-muted">No topics yet.</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th className="w-12">#</th>
                <th>Topic</th>
                <th>Status</th>
                <th>M / H / A</th>
                <th>Still missing</th>
              </tr>
            </thead>
            <tbody>
              {topics.map((t) => (
                <tr key={t.id}>
                  <td className="tabular-nums text-muted">{t.position}</td>
                  <td>
                    <Link href={`/admin/topics/${t.id}`} className="font-semibold hover:text-[var(--saffron)]">
                      {t.title}
                    </Link>
                    <div className="text-xs text-muted">/{t.slug}</div>
                  </td>
                  <td>
                    <StatusBadge status={t.status} />
                  </td>
                  <td>
                    <Counts c={t.questionCounts} />
                  </td>
                  <td className="text-sm">
                    {t.issues.length === 0 ? (
                      <span className="text-[var(--green)]">Ready</span>
                    ) : (
                      <span className="text-muted">{t.issues.length} to fix</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
