"use client";

import { CheckCircle2, ExternalLink, RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { api, type ReviewEntry, type TrackSummary, type TrackSyncResult, type ValidationReport } from "../_lib/client";
import { ErrorBox, Loading, useLoad, useToast } from "../_lib/ui";

const LEVEL_NAMES: Record<string, string> = {
  basic: "Basic",
  intermediate: "Intermediate",
  advanced: "Advanced",
  interview: "Interview-ready",
};

const KIND_NAMES: Record<ReviewEntry["kind"], string> = {
  lesson: "Lesson",
  item: "Practice",
  checkpoint: "Checkpoint",
  problem: "Problem",
};

function toReview(l: TrackSummary["levels"][number]) {
  return l.lessonsToReview + l.itemsToReview + l.problemsToReview + l.checkpointToReview;
}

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
  const [selected, setSelected] = useState<string | null>(null);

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

  const grand = (data ?? []).flatMap((t) => t.levels).reduce(
    (a, l) => ({ all: a.all + total(l), review: a.review + toReview(l) }),
    { all: 0, review: 0 },
  );

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="page-title text-3xl">Tracks</h1>
        <p className="text-sm text-muted">
          Tracks are edited in <code>content/tracks/</code> in git. Check the folder here, reload it, and work through
          what still needs review.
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
            Review status{" "}
            <span className="text-sm font-normal text-muted">
              ({grand.review} of {grand.all} still need human review)
            </span>
          </h2>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <caption className="sr-only">Items per track and how many still need review</caption>
              <thead>
                <tr>
                  <th scope="col">Track</th>
                  {Object.values(LEVEL_NAMES).map((n) => (
                    <th key={n} scope="col">
                      {n}
                    </th>
                  ))}
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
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
                      const r = toReview(l);
                      return (
                        <td key={lv} className="text-sm">
                          {r === 0 ? (
                            <span className="text-[var(--green-ink)]">all {total(l)} verified</span>
                          ) : (
                            <span>
                              {r} of {total(l)} to review
                            </span>
                          )}
                        </td>
                      );
                    })}
                    <td>
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        aria-pressed={selected === t.slug}
                        onClick={() => setSelected(selected === t.slug ? null : t.slug)}
                      >
                        {selected === t.slug ? "Hide queue" : "Review queue"}
                        <span className="sr-only"> for {t.title}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {selected && data ? <ReviewQueue track={data.find((t) => t.slug === selected)!} /> : null}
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

function ReviewQueue({ track }: { track: TrackSummary }) {
  const [level, setLevel] = useState("");
  const { data, error, loading } = useLoad(
    (signal) =>
      api<ReviewEntry[]>(`/tracks/${encodeURIComponent(track.slug)}/review${level ? `?level=${level}` : ""}`, {
        signal,
      }),
    [track.slug, level],
  );
  return (
    <section className="panel space-y-3" aria-labelledby="queue-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="queue-h" className="text-lg font-bold">
          {track.title}: to review
        </h2>
        <label className="flex items-center gap-2 text-sm">
          Level
          <select className="select" value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">All levels</option>
            {Object.entries(LEVEL_NAMES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs text-muted">
        Check each one against its docs link, then set <code>review: verified</code> in the file and reload.
      </p>
      {loading ? <Loading /> : null}
      <ErrorBox error={error} />
      {data ? (
        data.length === 0 ? (
          <p className="text-sm text-muted">Nothing left to review here.</p>
        ) : (
          <ol className="space-y-2">
            {data.map((e) => (
              <li key={`${e.kind}:${e.key}`} className="rounded-[var(--r-md)] bg-[var(--band)] px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                  <span className="font-semibold">{KIND_NAMES[e.kind]}</span>
                  <span>{LEVEL_NAMES[e.level] ?? e.level}</span>
                  <code>{e.key}</code>
                </div>
                <p className="mt-1">{e.text}</p>
                <div className="mt-1 flex flex-wrap gap-3 text-xs">
                  <a href={e.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
                    Open on the site <ExternalLink size={12} aria-hidden />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                  {e.docs ? (
                    <a
                      href={e.docs}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 underline"
                    >
                      Source <ExternalLink size={12} aria-hidden />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        )
      ) : null}
    </section>
  );
}
