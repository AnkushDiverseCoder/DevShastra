"use client";

import { Bookmark, BookmarkCheck, CheckCircle2, Circle, NotebookPen } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { loadNote, saveNote, setBookmark, setLessonStatus, useLearn } from "@/lib/learn/store";

/** Mark complete, bookmark and a private note for one lesson. Works for guests and signed-in learners. */
export function LessonActions({ lessonKey }: { lessonKey: string }) {
  const s = useLearn();
  const [error, setError] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const status = s?.progress[lessonKey];
  const bookmarked = s?.bookmarks.includes(lessonKey) ?? false;
  const hasNote = s?.noteKeys.includes(lessonKey) ?? false;
  const marked = useRef(false);

  // Opening a lesson marks it "reading" once, unless it is already done.
  useEffect(() => {
    if (!s || s.mode === "loading" || marked.current) return;
    marked.current = true;
    if (!s.progress[lessonKey]) void setLessonStatus(lessonKey, "in_progress").catch(() => undefined);
  }, [s, lessonKey]);

  const run = (p: Promise<unknown>) => p.then(() => setError(null)).catch((e: Error) => setError(e.message));

  return (
    <div className="no-print">
      <div className="lesson-actions">
        <button
          type="button"
          className="btn btn-secondary toggle-btn"
          aria-pressed={status === "completed"}
          disabled={!s || s.mode === "loading"}
          onClick={() => run(setLessonStatus(lessonKey, status === "completed" ? "in_progress" : "completed"))}
        >
          {status === "completed" ? <CheckCircle2 size={17} aria-hidden /> : <Circle size={17} aria-hidden />}
          {status === "completed" ? "Completed" : "Mark complete"}
        </button>
        <button
          type="button"
          className="btn btn-secondary toggle-btn"
          aria-pressed={bookmarked}
          disabled={!s || s.mode === "loading"}
          onClick={() => run(setBookmark(lessonKey, !bookmarked))}
        >
          {bookmarked ? <BookmarkCheck size={17} aria-hidden /> : <Bookmark size={17} aria-hidden />}
          {bookmarked ? "Bookmarked" : "Bookmark"}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          aria-expanded={noteOpen}
          aria-controls="lesson-note"
          onClick={() => setNoteOpen((o) => !o)}
        >
          <NotebookPen size={17} aria-hidden />
          {hasNote ? "Your note" : "Add a note"}
        </button>
      </div>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {noteOpen ? <NoteEditor lessonKey={lessonKey} /> : null}
    </div>
  );
}

function NoteEditor({ lessonKey }: { lessonKey: string }) {
  const [text, setText] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);

  // Save a note that is still waiting for its debounce when the reader leaves the page.
  useEffect(() => {
    const flush = () => {
      if (timer.current) clearTimeout(timer.current);
      if (pending.current !== null) void saveNote(lessonKey, pending.current).catch(() => undefined);
      pending.current = null;
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [lessonKey]);

  useEffect(() => {
    let live = true;
    loadNote(lessonKey)
      .then((t) => live && setText(t))
      .catch(() => live && setText(""));
    return () => {
      live = false;
    };
  }, [lessonKey]);

  function change(v: string) {
    setText(v);
    setState("saving");
    if (timer.current) clearTimeout(timer.current);
    pending.current = v;
    timer.current = setTimeout(() => {
      pending.current = null;
      saveNote(lessonKey, v)
        .then(() => setState("saved"))
        .catch(() => setState("error"));
    }, 700);
  }

  return (
    <div className="note-box" id="lesson-note">
      <label className="field">
        <span className="field-label">Your note (only you can see it)</span>
        <textarea
          className="textarea"
          value={text ?? ""}
          disabled={text === null}
          maxLength={5000}
          onChange={(e) => change(e.target.value)}
          placeholder="What do you want to remember from this lesson?"
        />
      </label>
      <p className="save-state mt-2" aria-live="polite">
        {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? "Could not save. Try again." : ""}
      </p>
    </div>
  );
}
