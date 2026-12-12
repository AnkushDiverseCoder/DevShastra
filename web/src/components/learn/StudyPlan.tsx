"use client";

import { ArrowDown, ArrowUp, CalendarDays, CheckCircle2, Circle, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useEffect, useId, useState } from "react";

import { addDays, generatePlan, isoDay, MAX_DAYS, moveTask, parseDay, removeTask, today, type PlanSettings, type PlanTask, type StudyPlan } from "@/lib/learn/plan";
import { loadPlan, savePlan, taskDone, useLearn, type LearnSnapshot } from "@/lib/learn/store";

export type PlanTrack = { slug: string; title: string; tasks: PlanTask[] };

const KIND: Record<PlanTask["kind"], string> = { lesson: "Lesson", practice: "Practice", problem: "Problem", checkpoint: "Checkpoint" };
const DAYS = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAME = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const PER_DAY = [30, 45, 60, 90, 120, 180, 240];

const fmtDay = (d: string) => parseDay(d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const fmtMinutes = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);
/** Read once per render outside components, so the React compiler does not treat it as impure work. */
const todayIso = () => isoDay(new Date());

function usePlan(mode: LearnSnapshot["mode"] | undefined) {
  const [plan, setPlan] = useState<StudyPlan | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!mode || mode === "loading") return;
    let live = true;
    loadPlan()
      .then((p) => live && setPlan(p))
      .catch((e) => live && setError(e instanceof Error ? e.message : "Could not load your plan."));
    return () => {
      live = false;
    };
  }, [mode]);
  return { plan, setPlan, error, setError };
}

function TaskRow({ t, done, actions }: { t: PlanTask; done: boolean; actions?: React.ReactNode }) {
  return (
    <li className={`plan-task ${done ? "is-done" : ""}`}>
      {done ? <CheckCircle2 size={16} aria-hidden className="plan-task-icon done" /> : <Circle size={16} aria-hidden className="plan-task-icon" />}
      <span className="min-w-0 flex-1">
        <Link href={t.href}>{t.title}</Link>
        {done ? <span className="sr-only"> (done)</span> : null}
        <span className="plan-task-meta">
          {KIND[t.kind]} · {fmtMinutes(t.minutes)}
        </span>
      </span>
      {actions}
    </li>
  );
}

// ---- Today (on /learn and /me) ----

export function TodayPanel({ trackTitles }: { trackTitles: Record<string, string> }) {
  const s = useLearn();
  const { plan } = usePlan(s?.mode);
  if (!s || plan === undefined) return null;
  const date = todayIso();
  const revision =
    s.revisionDue > 0 ? (
      <li className="plan-task">
        <RotateCcw size={16} aria-hidden className="plan-task-icon" />
        <span className="min-w-0 flex-1">
          <Link href="/learn/revision">Revision</Link>
          <span className="plan-task-meta">
            {s.revisionDue} card{s.revisionDue === 1 ? "" : "s"} due
          </span>
        </span>
      </li>
    ) : null;

  if (!plan) {
    return (
      <section className="today-panel" aria-labelledby="today-title">
        <h2 id="today-title" className="today-title">
          <CalendarDays size={18} aria-hidden /> Today
        </h2>
        {revision ? <ul className="plan-tasks">{revision}</ul> : null}
        <p className="text-muted">Pick tracks, time per day and a target date, and get a day-by-day plan.</p>
        <Link href="/learn/plan" className="btn-secondary btn-sm mt-2 self-start">
          Make a study plan
        </Link>
      </section>
    );
  }

  const t = today(plan, date, (x) => taskDone(x, s));
  const named = (x: PlanTask) => (plan.settings.tracks.length > 1 ? { ...x, title: `${trackTitles[x.track] ?? x.track}: ${x.title}` } : x);
  const tasks = t.day?.tasks ?? [];
  const left = tasks.filter((x) => !taskDone(x, s));
  return (
    <section className="today-panel" aria-labelledby="today-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="today-title" className="today-title">
          <CalendarDays size={18} aria-hidden /> Today, {fmtDay(date)}
        </h2>
        <Link href="/learn/plan" className="text-sm">
          Open the plan
        </Link>
      </div>
      {t.day ? (
        <p className="text-sm text-muted">
          {tasks.length === 0 ? "Nothing planned but revision." : left.length === 0 ? "All done for today." : `${left.length} of ${tasks.length} left · about ${fmtMinutes(left.reduce((n, x) => n + x.minutes, 0))}`}
        </p>
      ) : (
        <p className="text-sm text-muted">{t.next ? `No study planned today. Next: ${fmtDay(t.next.date)}.` : "Your plan has ended. Make a new one."}</p>
      )}
      <ul className="plan-tasks">
        {revision}
        {tasks.map((x) => (
          <TaskRow key={x.id} t={named(x)} done={taskDone(x, s)} />
        ))}
      </ul>
      {t.overdue.length > 0 ? (
        <>
          <h3 className="today-sub">From earlier days</h3>
          <ul className="plan-tasks">
            {t.overdue.slice(0, 5).map((x) => (
              <TaskRow key={x.id} t={named(x)} done={false} />
            ))}
          </ul>
          {t.overdue.length > 5 ? <p className="text-sm text-muted">and {t.overdue.length - 5} more in the plan.</p> : null}
        </>
      ) : null}
    </section>
  );
}

// ---- The plan page ----

export function PlanBuilder({ tracks }: { tracks: PlanTrack[] }) {
  const s = useLearn();
  const { plan, setPlan, error, setError } = usePlan(s?.mode);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState("");
  const [shown, setShown] = useState(14);

  if (error)
    return (
      <p className="form-error" role="alert">
        {error}
      </p>
    );
  if (!s || plan === undefined) return <p className="text-muted">Loading your plan…</p>;

  async function store(next: StudyPlan | null, message: string) {
    setError(null);
    try {
      await savePlan(next);
      setPlan(next);
      setStatus(message);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Could not save the plan.");
    }
  }

  if (!plan || editing) {
    return (
      <PlanForm
        tracks={tracks}
        initial={plan?.settings}
        replacing={!!plan}
        onCancel={plan ? () => setEditing(false) : undefined}
        onMake={(settings) => {
          const byTrack = Object.fromEntries(tracks.map((t) => [t.slug, t.tasks]));
          const next = generatePlan(settings, byTrack, (x) => taskDone(x, s), new Date());
          setEditing(false);
          setShown(14);
          void store(next, "Plan saved.");
        }}
      />
    );
  }

  const date = todayIso();
  const isDone = (x: PlanTask) => taskDone(x, s);
  const all = plan.days.flatMap((d) => d.tasks);
  const doneCount = all.filter(isDone).length;
  const past = plan.days.filter((d) => d.date < date);
  const upcoming = plan.days.filter((d) => d.date >= date);
  const titles = Object.fromEntries(tracks.map((t) => [t.slug, t.title]));
  const leftoverMinutes = plan.leftover.reduce((n, x) => n + x.minutes, 0);
  const lastDay = [...plan.days].reverse().find((d) => d.tasks.length > 0)?.date;

  const dayList = (days: typeof plan.days, editable: boolean) => (
    <ol className="plan-days">
      {days.map((d) => (
        <li key={d.date} className="plan-day">
          <h3 className="plan-day-title">
            {fmtDay(d.date)}
            {d.date === date ? <span className="badge badge-type ml-2">Today</span> : null}
            <span className="plan-task-meta ml-2">{fmtMinutes(d.revision + d.tasks.reduce((n, x) => n + x.minutes, 0))}</span>
          </h3>
          <ul className="plan-tasks">
            <li className="plan-task">
              <RotateCcw size={16} aria-hidden className="plan-task-icon" />
              <span className="min-w-0 flex-1">
                {d.date === date ? <Link href="/learn/revision">Revision</Link> : "Revision"}
                <span className="plan-task-meta">{d.revision} min</span>
              </span>
            </li>
            {d.tasks.map((x) => {
              const i = plan.days.findIndex((p) => p.date === d.date);
              return (
                <TaskRow
                  key={x.id}
                  t={{ ...x, title: plan.settings.tracks.length > 1 ? `${titles[x.track] ?? x.track}: ${x.title}` : x.title }}
                  done={isDone(x)}
                  actions={
                    editable ? (
                      <span className="plan-task-actions">
                        <button type="button" className="icon-btn" aria-label={`Move “${x.title}” to the day before`} disabled={i === 0} onClick={() => void store(moveTask(plan, x.id, -1), `Moved “${x.title}” to the day before.`)}>
                          <ArrowUp size={15} aria-hidden />
                        </button>
                        <button type="button" className="icon-btn" aria-label={`Move “${x.title}” to the next day`} disabled={i === plan.days.length - 1} onClick={() => void store(moveTask(plan, x.id, 1), `Moved “${x.title}” to the next day.`)}>
                          <ArrowDown size={15} aria-hidden />
                        </button>
                        <button type="button" className="icon-btn" aria-label={`Remove “${x.title}” from the plan`} onClick={() => void store(removeTask(plan, x.id), `Removed “${x.title}”.`)}>
                          <X size={15} aria-hidden />
                        </button>
                      </span>
                    ) : null
                  }
                />
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="plan">
      <div className="plan-summary">
        <p>
          {plan.days.length} study days, {fmtDay(plan.settings.start)} to {fmtDay(plan.settings.target)}, {fmtMinutes(plan.settings.minutesPerDay)} a day. {doneCount} of {all.length} tasks done.
          {lastDay && plan.leftover.length === 0 ? ` The last task is on ${fmtDay(lastDay)}.` : ""}
        </p>
        {plan.leftover.length > 0 ? (
          <p className="plan-warning">
            {plan.leftover.length} tasks (about {fmtMinutes(leftoverMinutes)}) do not fit before {fmtDay(plan.settings.target)}. Add time per day, study days, or move the target date.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary btn-sm" onClick={() => setEditing(true)}>
            Change settings
          </button>
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => {
              if (window.confirm("Delete this plan? Your progress stays; only the schedule goes.")) void store(null, "Plan deleted.");
            }}
          >
            Delete plan
          </button>
        </div>
        <p className="save-state" aria-live="polite">
          {status}
        </p>
      </div>
      <h2 className="section-heading mt-6">Day by day</h2>
      {past.length > 0 ? (
        <details className="plan-past">
          <summary>
            Earlier days ({past.length}){past.some((d) => d.tasks.some((x) => !isDone(x))) ? ", with work left" : ""}
          </summary>
          {dayList(past, true)}
        </details>
      ) : null}
      {upcoming.length > 0 ? dayList(upcoming.slice(0, shown), true) : <p className="text-muted">This plan has no days left. Change the settings to make a new one.</p>}
      {upcoming.length > shown ? (
        <button type="button" className="btn-secondary btn-sm mt-3" onClick={() => setShown((n) => n + 14)}>
          Show 14 more days
        </button>
      ) : null}
    </div>
  );
}

function PlanForm({
  tracks,
  initial,
  replacing,
  onMake,
  onCancel,
}: {
  tracks: PlanTrack[];
  initial?: PlanSettings;
  replacing: boolean;
  onMake: (s: PlanSettings) => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const start0 = todayIso();
  const [chosen, setChosen] = useState<string[]>(initial?.tracks ?? []);
  const [minutes, setMinutes] = useState(initial?.minutesPerDay ?? 60);
  const [days, setDays] = useState<number[]>(initial?.studyDays ?? [1, 2, 3, 4, 5, 6]);
  const [start, setStart] = useState(initial && initial.start > start0 ? initial.start : start0);
  const [target, setTarget] = useState(initial?.target ?? addDays(start0, 56));
  const [problem, setProblem] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const span = (parseDay(target).getTime() - parseDay(start).getTime()) / 86_400_000;
    const why =
      chosen.length === 0
        ? "Choose at least one track."
        : days.length === 0
          ? "Choose at least one study day."
          : !start || !target || target < start
            ? "The target date must be on or after the start date."
            : span >= MAX_DAYS
              ? "A plan can cover at most a year."
              : null;
    setProblem(why);
    if (!why) onMake({ tracks: tracks.map((t) => t.slug).filter((t) => chosen.includes(t)), minutesPerDay: minutes, studyDays: DAYS.filter((d) => days.includes(d)), start, target });
  }

  return (
    <form className="practice-card plan-form" onSubmit={submit} noValidate>
      <fieldset>
        <legend className="field-label">Tracks</legend>
        <div className="plan-checks">
          {tracks.map((t) => (
            <label key={t.slug} className="check">
              <input type="checkbox" checked={chosen.includes(t.slug)} onChange={() => setChosen((c) => (c.includes(t.slug) ? c.filter((x) => x !== t.slug) : [...c, t.slug]))} />
              <span>
                {t.title} <span className="text-muted">({t.tasks.length} tasks)</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="plan-fields">
        <label className="field">
          <span className="field-label">Time per day</span>
          <select className="input" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            {PER_DAY.map((m) => (
              <option key={m} value={m}>
                {fmtMinutes(m)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Start</span>
          <input className="input" type="date" value={start} min={start0} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Target date</span>
          <input className="input" type="date" value={target} min={start} onChange={(e) => setTarget(e.target.value)} aria-describedby={`${id}-target`} />
          <span id={`${id}-target`} className="text-sm text-muted">
            An exam, an interview or a joining date.
          </span>
        </label>
      </div>
      <fieldset>
        <legend className="field-label">Study days</legend>
        <div className="plan-checks">
          {DAYS.map((d) => (
            <label key={d} className="check">
              <input type="checkbox" checked={days.includes(d)} onChange={() => setDays((c) => (c.includes(d) ? c.filter((x) => x !== d) : [...c, d]))} />
              <span>{DAY_NAME[d]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {problem ? (
        <p className="form-error" role="alert">
          {problem}
        </p>
      ) : null}
      {replacing ? <p className="text-sm text-muted">This replaces your current plan and any moves you made. Done work stays done.</p> : null}
      <div className="practice-nav">
        {onCancel ? (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        ) : (
          <span />
        )}
        <button type="submit" className="btn btn-dark">
          {replacing ? "Make a new plan" : "Make my plan"}
        </button>
      </div>
    </form>
  );
}
