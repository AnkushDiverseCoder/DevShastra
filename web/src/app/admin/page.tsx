"use client";

import Link from "next/link";

import { api, type Overview } from "./_lib/client";
import { Counts, ErrorBox, Loading, StatusBadge, useLoad } from "./_lib/ui";

export default function AdminDashboard() {
  const { data, error, loading } = useLoad((signal) => api<Overview>("/overview", { signal }), []);
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} />;

  const stats = [
    ["Sections", data.sections],
    ["Topics published", `${data.publishedTopics} / ${data.topics}`],
    ["Draft topics", data.draftTopics],
    ["Questions", data.questions],
    ["Projects published", `${data.publishedProjects} / ${data.projects}`],
    ["Library entries published", `${data.publishedEntries} / ${data.entries}`],
  ];

  return (
    <div className="space-y-8">
      <header>
        <h1 className="page-title text-3xl">Dashboard</h1>
        <p className="text-muted">
          Every save goes live in under a second. Drafts stay hidden until they pass the quality rules.
        </p>
      </header>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {stats.map(([label, value]) => (
          <div key={label} className="panel py-4">
            <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      <section>
        <h2 className="section-heading">Topics that need work</h2>
        {data.topicsNeedingWork.length === 0 ? (
          <p className="text-muted">Every topic passes the quality rules. Quality over quantity. 🎉</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Topic</th>
                  <th>Status</th>
                  <th>M / H / A</th>
                  <th>What is missing</th>
                </tr>
              </thead>
              <tbody>
                {data.topicsNeedingWork.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <Link href={`/admin/topics/${t.id}`} className="font-semibold hover:text-[var(--saffron)]">
                        {t.title}
                      </Link>
                      <div className="text-xs text-muted">
                        {t.sectionSlug}/{t.slug}
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={t.status} />
                    </td>
                    <td>
                      <Counts c={t.questionCounts} />
                    </td>
                    <td>
                      <ul className="list-disc pl-4 text-sm">
                        {t.issues.map((i) => (
                          <li key={i}>{i}</li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
