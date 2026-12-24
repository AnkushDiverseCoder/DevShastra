"use client";

import { CheckCircle2, RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { api, type TrackSummary, type TrackSyncResult, type ValidationReport } from "../_lib/client";
import { ErrorBox, Loading, useLoad, useToast } from "../_lib/ui";

const LEVEL_NAMES: Record<string, string> = {
  basic: "Basic",
  intermediate: "Intermediate",
  advanced: "Advanced",
  interview: "Interview-ready",
};

function total(l: TrackSummary["levels"][number]) {
  return l.lessons + l.items + l.problems + l.checkpointItems;
}

export default function AdminTracks() {
  const toast = useToast();
  const [reload, setReload] = useState(0);
  const { data, error, loading } = useLoad((signal) => api<TrackSummary[]>("/tracks", { signal }), [reload]);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [report, setReport] = useState<ValidationReport | null>(null);
  const [syncErrors, setSyncErrors] = useState<string[]>([]);

  async function run(name: string, fn: () => Promise<void>) {
    setBusy(name);
    setActionError(null);
    try {
      await fn();
    } catch (e) {
      setActionError(e);
    } finally {
      setBusy(null);
    }
  }

  const all = (data ?? []).flatMap((t) => t.levels).reduce((n, l) => n + total(l), 0);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="page-title text-3xl">Tracks</h1>
        <p className="text-sm text-muted">
          Tracks are edited in <code>content/tracks/</code> in git. Everything in the folder is live after a
          reload or a restart.
        </p>
      </header>

      <section className="panel space-y-3" aria-labelledby="tools-h">
        <h2 id="tools-h" className="text-lg font-bold">
          Content folder
        </h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-secondary"
            disabled={busy !== null}
            onClick={() =>
              run("validate", async () => {
                setReport(await api<ValidationReport>("/content/validate", { method: "POST" }));
              })
            }
          >
            <ShieldCheck size={15} aria-hidden /> {busy === "validate" ? "Checking…" : "Validate the folder"}
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy !== null}
            onClick={() =>
              run("sync", async () => {
                const r = await api<TrackSyncResult>("/tracks/sync", { method: "POST" });
                setSyncErrors(r.errors);
                if (r.errors.length === 0) {
                  toast("ok", `Reloaded ${r.tracks} tracks and ${r.mocks} mocks`);
                  setReload((n) => n + 1);
                }
              })
            }
          >
            <RefreshCw size={15} aria-hidden /> {busy === "sync" ? "Reloading…" : "Reload tracks and mocks"}
          </button>
        </div>
        <p className="text-xs text-muted">
          Validate loads everything with the real loaders and stores nothing. Reload replaces the stored tracks, mocks and
          targets; if the folder has errors, the stored ones are kept.
        </p>
        <ErrorBox error={actionError} />
        <div aria-live="polite">
          {report ? (
            report.ok ? (
              <p className="flex items-center gap-2 text-sm text-[var(--green-ink)]">
                <CheckCircle2 size={16} aria-hidden /> Valid: {report.sections} sections, {report.topics} topics,{" "}
                {report.questions} questions, {report.tracks} tracks, {report.practiceItems} practice items,{" "}
                {report.problems} problems, {report.checkpoints} checkpoints.
              </p>
            ) : (
              <ProblemList title={`${report.errors.length} problem(s) in the folder`} errors={report.errors} />
            )
          ) : null}
          {syncErrors.length > 0 ? (
            <ProblemList title="Reload refused; the stored tracks were kept" errors={syncErrors} />
          ) : null}
        </div>
      </section>

      {loading ? <Loading /> : null}
      <ErrorBox error={error} />
      {data ? (
        <section className="space-y-3" aria-labelledby="tracks-h">
          <h2 id="tracks-h" className="text-lg font-bold">
            Items per level <span className="text-sm font-normal text-muted">({all} in all)</span>
          </h2>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <caption className="sr-only">Lessons, questions and problems per track and level</caption>
              <thead>
                <tr>
                  <th scope="col">Track</th>
                  {Object.values(LEVEL_NAMES).map((n) => (
                    <th key={n} scope="col">
                      {n}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.map((t) => (
                  <tr key={t.slug}>
                    <th scope="row" className="text-left font-semibold">
                      {t.title}
                      <div className="text-xs font-normal text-muted">{t.slug}</div>
                    </th>
                    {Object.keys(LEVEL_NAMES).map((lv) => {
                      const l = t.levels.find((x) => x.level === lv);
                      if (!l || total(l) === 0) {
                        return (
                          <td key={lv} className="text-sm text-muted">
                            empty
                          </td>
                        );
                      }
                      return (
                        <td key={lv} className="text-sm">
                          {total(l)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function ProblemList({ title, errors }: { title: string; errors: string[] }) {
  return (
    <div className="space-y-1" role="alert">
      <p className="flex items-center gap-2 text-sm font-semibold text-[var(--rose-ink)]">
        <TriangleAlert size={16} aria-hidden /> {title}
      </p>
      <ul className="list-disc space-y-0.5 pl-6 text-sm">
        {errors.slice(0, 200).map((e, i) => (
          <li key={i}>
            <code className="break-all">{e}</code>
          </li>
        ))}
      </ul>
    </div>
  );
}
