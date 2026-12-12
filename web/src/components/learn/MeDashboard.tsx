"use client";

import { BookmarkCheck, Download, LogOut, NotebookPen, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { Stat, StatStrip } from "@/components/ui";
import { deleteAccount, exportGuest, listMistakes, listNotes, renameAccount, signOut, updateMistake, useLearn } from "@/lib/learn/store";
import type { IndexEntry, Mistake, Note, TrackSummary } from "@/lib/learn/types";

import { TodayPanel } from "./StudyPlan";
import { NoticeBar } from "./NoticeBar";
import { ProgressRing } from "./ProgressRing";

/** The learner's dashboard: progress per track, mistake notebook, notes, bookmarks and account. */
export function MeDashboard({ tracks, index }: { tracks: TrackSummary[]; index: IndexEntry[] }) {
  const s = useLearn();
  const titles = useMemo(() => new Map(index.map((e) => [e.key, e])), [index]);
  const lessonsByTrack = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const e of index) if (e.kind === "lesson") m.set(e.track, [...(m.get(e.track) ?? []), e.key]);
    return m;
  }, [index]);

  if (!s || s.mode === "loading") return <p className="text-muted">Loading your progress…</p>;

  const completed = Object.values(s.progress).filter((v) => v === "completed").length;
  const answered = Object.keys(s.items).length;
  const right = Object.values(s.items).filter((i) => i.lastCorrect).length;
  const problems = Object.values(s.problems);
  const solved = problems.filter((p) => p.solved).length;
  const started = tracks.filter((t) => (lessonsByTrack.get(t.slug) ?? []).some((k) => s.progress[k]));

  return (
    <>
      <NoticeBar />
      {s.mode === "guest" ? (
        <div className="notice-bar">
          <span>You are learning as a guest. Progress stays on this device until you sign in.</span>
          <Link href="/signin?next=/me" className="btn-dark btn-sm">
            Sign in
          </Link>
        </div>
      ) : null}

      <StatStrip label="Your learning in numbers">
        <Stat label="Lessons completed" value={completed} foot={`of ${index.filter((e) => e.kind === "lesson").length} written so far`} />
        <Stat label="Questions answered" value={answered} foot={answered ? `${right} right on the latest try` : "start a practice set"} />
        <Stat label="Accuracy" value={answered ? Math.round((right / answered) * 100) : 0} rest="%" foot="latest answer per question" />
        <Stat
          label="Problems solved"
          value={solved}
          foot={problems.length ? `${problems.reduce((n, p) => n + p.submissions, 0)} submissions on ${problems.length} problems` : "code runs in your browser"}
        />
        <Stat label="Open mistakes" value={s.openMistakes} foot="in your notebook below" />
      </StatStrip>

      <div className="container-ds page-body">
        <TodayPanel trackTitles={Object.fromEntries(tracks.map((t) => [t.slug, t.title]))} />
        <section className="me-section" aria-labelledby="tracks-title">
          <h2 id="tracks-title" className="section-heading">
            Your tracks
          </h2>
          {started.length === 0 ? (
            <p className="text-muted">
              Nothing started yet. <Link href="/learn">Pick a track</Link> to begin.
            </p>
          ) : (
            <ul className="section-grid">
              {started.map((t) => {
                const keys = lessonsByTrack.get(t.slug) ?? [];
                const done = keys.filter((k) => s.progress[k] === "completed").length;
                return (
                  <li key={t.slug}>
                    <Link href={`/learn/${t.slug}`} className="section-card">
                      <span className="track-card-head">
                        <span className="section-title">{t.title}</span>
                        <ProgressRing value={done} max={keys.length} label={`${t.title} lessons completed`} />
                      </span>
                      <span className="section-tagline">
                        {done} of {keys.length} lessons completed
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <MistakeNotebook />

        <section className="me-section" aria-labelledby="bookmarks-title">
          <h2 id="bookmarks-title" className="section-heading">
            Bookmarks
          </h2>
          {s.bookmarks.length === 0 ? (
            <p className="text-muted">Bookmark a lesson to find it here.</p>
          ) : (
            <ul className="grid gap-2">
              {s.bookmarks.map((k) => (
                <li key={k}>
                  <Link href={lessonHref(k)} className="aside-link">
                    <BookmarkCheck size={16} aria-hidden /> {titles.get(k)?.title ?? k}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <Notes titles={titles} />

        <Account />
      </div>
    </>
  );
}

function lessonHref(key: string) {
  const [t, l, slug] = key.split("/");
  return `/learn/${t}/${l}/${slug}`;
}

function MistakeNotebook() {
  const s = useLearn();
  const [showResolved, setShowResolved] = useState(false);
  const [list, setList] = useState<Mistake[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mode = s?.mode;
  const open = s?.openMistakes;

  useEffect(() => {
    let live = true;
    listMistakes(showResolved)
      .then((m) => live && setList(m))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [showResolved, mode, open]);

  return (
    <section className="me-section" aria-labelledby="mistakes-title" id="mistakes">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="mistakes-title" className="section-heading mb-1">
            Mistake notebook
          </h2>
          <p className="text-sm text-muted">Every wrong answer lands here. Add a note, then resolve it once it sticks.</p>
        </div>
        <label className="inline-flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} /> Show resolved
        </label>
      </div>
      {error ? <p className="form-error">{error}</p> : null}
      {list === null ? (
        <p className="text-muted">Loading…</p>
      ) : list.length === 0 ? (
        <p className="text-muted">No mistakes{showResolved ? "" : " open"}. Nice.</p>
      ) : (
        <ul className="grid gap-3">
          {list.map((m) => (
            <MistakeCard key={m.itemKey} m={m} onChange={(next) => setList((l) => l?.map((x) => (x.itemKey === next.itemKey ? next : x)) ?? null)} />
          ))}
        </ul>
      )}
    </section>
  );
}

function MistakeCard({ m, onChange }: { m: Mistake; onChange: (m: Mistake) => void }) {
  const [note, setNote] = useState(m.note);
  const [state, setState] = useState<string>("");
  const where = m.item ? `/learn/${m.item.track}/${m.item.level}/practice/${m.item.set}` : null;
  const prompt = m.item?.item.prompt ?? m.itemKey;
  const rightSince = m.lastRightAt !== null && m.lastRightAt > m.lastWrongAt;

  async function save(change: { note?: string; resolved?: boolean }) {
    setState("Saving…");
    try {
      await updateMistake(m.itemKey, change);
      onChange({
        ...m,
        note: change.note ?? m.note,
        resolvedAt: change.resolved === undefined ? m.resolvedAt : change.resolved ? new Date().toISOString() : null,
      });
      setState("Saved");
    } catch (e) {
      setState(e instanceof Error ? e.message : "Could not save");
    }
  }

  return (
    <li className="mistake-card">
      <div className="mistake-meta">
        <span className="badge badge-type">{m.topic}</span>
        <span>
          Wrong {m.wrongCount} time{m.wrongCount === 1 ? "" : "s"}
        </span>
        {rightSince ? <span className="text-[var(--green-ink)]">Answered right since</span> : null}
        {m.resolvedAt ? <span>Resolved</span> : null}
      </div>
      <p className="mt-2 font-medium">
        <InlineCode text={prompt.length > 220 ? prompt.slice(0, 220) + "…" : prompt} />
      </p>
      {m.item ? <p className="mt-1 text-sm text-muted">From “{m.item.setTitle}”</p> : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="min-w-[14rem] flex-1">
          <span className="sr-only">Your note on this mistake</span>
          <input
            className="input"
            value={note}
            maxLength={2000}
            placeholder="Why did you get it wrong?"
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => note !== m.note && void save({ note })}
          />
        </label>
        {where ? (
          <Link href={where} className="btn-secondary btn-sm">
            Practise again
          </Link>
        ) : null}
        <button type="button" className="btn-ghost btn-sm" onClick={() => void save({ resolved: !m.resolvedAt })}>
          {m.resolvedAt ? "Reopen" : "Resolve"}
        </button>
        <span className="save-state" aria-live="polite">
          {state}
        </span>
      </div>
    </li>
  );
}

/** Shows `code` spans in plain-text prompts. */
function InlineCode({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`]+`)/g).map((t, i) =>
        t.length > 2 && t.startsWith("`") && t.endsWith("`") ? <code key={i}>{t.slice(1, -1)}</code> : <span key={i}>{t}</span>,
      )}
    </>
  );
}

function Notes({ titles }: { titles: Map<string, IndexEntry> }) {
  const s = useLearn();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const keys = s?.noteKeys.join("|");

  useEffect(() => {
    let live = true;
    listNotes()
      .then((n) => live && setNotes(n))
      .catch(() => live && setNotes([]));
    return () => {
      live = false;
    };
  }, [keys, s?.mode]);

  return (
    <section className="me-section" aria-labelledby="notes-title">
      <h2 id="notes-title" className="section-heading">
        Notes
      </h2>
      {!notes || notes.length === 0 ? (
        <p className="text-muted">Notes you write on lessons show up here.</p>
      ) : (
        <ul className="grid gap-3">
          {notes.map((n) => (
            <li key={n.lessonKey} className="mistake-card">
              <Link href={lessonHref(n.lessonKey)} className="inline-flex items-center gap-2 font-medium">
                <NotebookPen size={16} aria-hidden /> {titles.get(n.lessonKey)?.title ?? n.lessonKey}
              </Link>
              <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--fg-2)]">{n.body}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Account() {
  const s = useLearn();
  const [name, setName] = useState(s?.profile?.displayName ?? "");
  const [msg, setMsg] = useState("");
  const [confirming, setConfirming] = useState(false);

  if (!s) return null;

  function downloadGuest() {
    const blob = new Blob([exportGuest()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "devshastra-progress.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="me-section" aria-labelledby="account-title">
      <h2 id="account-title" className="section-heading">
        {s.mode === "signed-in" ? "Account" : "Your data"}
      </h2>
      {s.mode === "signed-in" && s.profile ? (
        <div className="grid max-w-xl gap-4">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              renameAccount(name)
                .then(() => setMsg("Name saved"))
                .catch((err: Error) => setMsg(err.message));
            }}
          >
            <label className="field min-w-[14rem] flex-1">
              <span className="field-label">Name</span>
              <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            </label>
            <button type="submit" className="btn-secondary">
              Save
            </button>
          </form>
          <p className="text-sm text-muted">
            Signed in with {s.profile.signInMethods.join(" and ")}. Member since {new Date(s.profile.createdAt).toLocaleDateString()}.
          </p>
          <div className="flex flex-wrap gap-2">
            {/* Downloads from the API, not pages, so plain links are right here. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/api/me/export" className="btn-secondary btn-sm">
              <Download size={15} aria-hidden /> Export JSON
            </a>
            <a href="/api/me/export.csv?part=attempts" className="btn-secondary btn-sm">
              <Download size={15} aria-hidden /> Attempts CSV
            </a>
            <a href="/api/me/export.csv?part=progress" className="btn-secondary btn-sm">
              <Download size={15} aria-hidden /> Progress CSV
            </a>
            <a href="/api/me/export.csv?part=mistakes" className="btn-secondary btn-sm">
              <Download size={15} aria-hidden /> Mistakes CSV
            </a>
            <a href="/api/me/export.csv?part=submissions" className="btn-secondary btn-sm">
              <Download size={15} aria-hidden /> Submissions CSV
            </a>
            <button type="button" className="btn-ghost btn-sm" onClick={() => void signOut()}>
              <LogOut size={15} aria-hidden /> Sign out
            </button>
          </div>
          <div className="danger-zone">
            <p className="flex items-center gap-2 font-medium">
              <TriangleAlert size={16} className="text-[var(--rose)]" aria-hidden /> Delete account
            </p>
            <p className="mt-1 text-sm text-muted">
              Deletes your account, progress, answers, notes and passkey record at once. This cannot be undone. Export first if you
              want a copy.
            </p>
            {confirming ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-danger btn-sm"
                  onClick={() => deleteAccount().catch((err: Error) => setMsg(err.message))}
                >
                  <Trash2 size={15} aria-hidden /> Yes, delete everything
                </button>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirming(false)}>
                  Cancel
                </button>
              </div>
            ) : (
              <button type="button" className="btn-secondary btn-sm mt-3" onClick={() => setConfirming(true)}>
                Delete my account
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary btn-sm" onClick={downloadGuest}>
            <Download size={15} aria-hidden /> Export this device&apos;s progress
          </button>
        </div>
      )}
      <p className="save-state mt-2" aria-live="polite">
        {msg}
      </p>
    </section>
  );
}
