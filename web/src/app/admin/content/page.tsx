"use client";

import { Download, RefreshCw, Upload } from "lucide-react";
import { useState } from "react";

import { api, download } from "../_lib/client";
import { ErrorBox, useToast } from "../_lib/ui";

type ImportReport = {
  sections: number;
  topics: number;
  questions: number;
  projects: number;
  tracks: number;
  practiceItems: number;
  durationMs: number;
};

export default function AdminContentTools() {
  const toast = useToast();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState("");

  async function run(name: string, fn: () => Promise<void>) {
    setBusy(name);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="page-title text-3xl">Import / export</h1>
      <ErrorBox error={error} />

      <section className="panel space-y-3">
        <h2 className="text-lg font-bold">Export all content</h2>
        <p className="text-sm text-muted">
          Downloads everything (sections, topics, questions, projects and their code) as a ZIP in the same folder format as{" "}
          <code>content/</code> in the repository. Unzip it over <code>content/</code> and commit to keep git as your backup.
        </p>
        <button
          type="button"
          className="btn-primary"
          disabled={busy !== null}
          onClick={() => run("export", () => download("/content/export", "devshastra-content.zip"))}
        >
          <Download size={15} aria-hidden /> {busy === "export" ? "Preparing…" : "Download content ZIP"}
        </button>
      </section>

      <section className="panel space-y-3">
        <h2 className="text-lg font-bold">Refresh the site cache</h2>
        <p className="text-sm text-muted">
          Saves already update the site instantly. Use this after deploying a new version of the web app, or if a page looks
          out of date. Every page is rebuilt in the background.
        </p>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy !== null}
          onClick={() =>
            run("refresh", async () => {
              await api("/cache/refresh", { method: "POST" });
              toast("ok", "Refreshing every page in the background");
            })
          }
        >
          <RefreshCw size={15} aria-hidden /> Refresh all pages
        </button>
      </section>

      <section className="panel space-y-3 border-[color-mix(in_oklab,var(--rose)_40%,var(--border))]">
        <h2 className="text-lg font-bold text-[var(--rose)]">Replace all content from the repository</h2>
        <p className="text-sm text-muted">
          Deletes <strong>everything</strong> in the database and loads the <code>content/</code> folder that was deployed
          with the API. Edits made here and not exported will be lost. The folder is fully checked first; if it has any error,
          nothing is changed.
        </p>
        <label className="admin-field max-w-sm">
          <span className="admin-label">Type REPLACE to confirm</span>
          <input className="input" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
        </label>
        <button
          type="button"
          className="btn-danger"
          disabled={confirmText !== "REPLACE" || busy !== null}
          onClick={() =>
            run("import", async () => {
              const r = await api<ImportReport>("/content/import?confirm=REPLACE", { method: "POST" });
              setConfirmText("");
              toast(
                "ok",
                `Imported ${r.sections} sections, ${r.topics} topics, ${r.questions} questions, ${r.projects} projects, ${r.tracks} tracks and ${r.practiceItems} practice items in ${r.durationMs} ms`,
              );
            })
          }
        >
          <Upload size={15} aria-hidden /> {busy === "import" ? "Importing…" : "Replace all content"}
        </button>
      </section>
    </div>
  );
}
