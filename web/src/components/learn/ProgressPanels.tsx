"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { addDays, isoDay, parseDay } from "@/lib/learn/plan";
import { fetchSpeedTargets } from "@/lib/learn/mock-client";
import type { SpeedTarget } from "@/lib/learn/mocks";
import {
  activity,
  heatGrid,
  levelMastery,
  readiness,
  secondsBetween,
  speedRows,
  streaks,
  weakTopics,
  type MasteryTrack,
  type SpeedStat,
  type Stats,
  type Target,
} from "@/lib/learn/stats";
import { loadStats, useLearn } from "@/lib/learn/store";
import { LEVELS } from "@/lib/learn/types";

const LEVEL_LABEL = { basic: "Basic", intermediate: "Intermediate", advanced: "Advanced", interview: "Interview" } as const;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const fmtTime = (s: number) => {
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
const fmtDay = (d: string) => parseDay(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
/** Outside components, so the React compiler does not treat reading the clock as impure render work. */
const todayIso = () => isoDay(new Date());

/** Activity heat-map, streaks and time; readiness per target; mastery per level; accuracy by topic. */
export function ProgressPanels({ mastery, targets }: { mastery: MasteryTrack[]; targets: Target[] }) {
  const s = useLearn();
  const mode = s?.mode;
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!mode || mode === "loading") return;
    let live = true;
    loadStats()
      .then((x) => live && setStats(x))
      .catch((e) => live && setError(e instanceof Error ? e.message : "Could not load your activity."));
    return () => {
      live = false;
    };
  }, [mode, s?.items, s?.progress]);

  if (!s) return null;
  const today = todayIso();
  const withContent = mastery.filter((t) => t.levels.some((l) => levelMastery(l, s) !== null));

  return (
    <>
      <section className="me-section" aria-labelledby="activity-title">
        <h2 id="activity-title" className="section-heading">
          Activity
        </h2>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : !stats ? (
          <p className="text-muted">Loading your activity…</p>
        ) : (
          <Activity stats={stats} today={today} guest={s.mode === "guest"} />
        )}
      </section>

      {targets.length > 0 ? (
        <section className="me-section" aria-labelledby="readiness-title">
          <h2 id="readiness-title" className="section-heading">
            Readiness
          </h2>
          <ul className="readiness-list">
            {targets.map((t) => {
              const r = readiness(t, mastery, s);
              return (
                <li key={t.slug} className="readiness-row">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium">{t.title}</span>
                    <span className="readiness-score">{pct(r.score)}</span>
                  </div>
                  <meter className="readiness-meter" min={0} max={1} value={r.score} aria-label={`${t.title} readiness`}>
                    {pct(r.score)}
                  </meter>
                  <p className="text-sm text-muted">
                    {t.summary} Lessons and questions exist for {pct(r.coverage)} of it so far.
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className="me-section" aria-labelledby="mastery-title">
        <h2 id="mastery-title" className="section-heading">
          Mastery
        </h2>
        {withContent.length === 0 ? (
          <p className="text-muted">No tracks with content yet.</p>
        ) : (
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Mastery table">
            <table className="mastery-table">
              <caption className="sr-only">Share of each level mastered: lessons done, latest answers right, problems solved and the checkpoint</caption>
              <thead>
                <tr>
                  <th scope="col">Track</th>
                  {LEVELS.map((l) => (
                    <th key={l} scope="col">
                      {LEVEL_LABEL[l]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {withContent.map((t) => (
                  <tr key={t.slug}>
                    <th scope="row">
                      <Link href={`/learn/${t.slug}`}>{t.title}</Link>
                    </th>
                    {LEVELS.map((id) => {
                      const l = t.levels.find((x) => x.level === id);
                      const m = l ? levelMastery(l, s) : null;
                      return m === null ? (
                        <td key={id} className="mastery-none">
                          <span aria-hidden>·</span>
                          <span className="sr-only">no content yet</span>
                        </td>
                      ) : (
                        <td key={id} className="mastery-cell">
                          <Link href={`/learn/${t.slug}/${id}`}>{pct(m)}</Link>
                          <span className="mastery-bar" aria-hidden>
                            <span style={{ width: pct(m) }} />
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {stats ? <Topics stats={stats} /> : null}
      {stats?.speed && stats.speed.length > 0 ? <Speed speed={stats.speed} /> : null}
    </>
  );
}

function Activity({ stats, today, guest }: { stats: Stats; today: string; guest: boolean }) {
  const st = streaks(stats.days, today);
  const grid = heatGrid(stats.days, today);
  const yearAgo = grid[0][0]?.date ?? addDays(today, -364);
  const active = stats.days.filter((d) => d.date >= yearAgo && activity(d) > 0);
  const answers = active.reduce((n, d) => n + d.attempts, 0);
  return (
    <>
      <dl className="activity-stats">
        <div>
          <dt>Current streak</dt>
          <dd>
            {st.current} day{st.current === 1 ? "" : "s"}
          </dd>
        </div>
        <div>
          <dt>Longest streak</dt>
          <dd>
            {st.longest} day{st.longest === 1 ? "" : "s"}
          </dd>
        </div>
        <div>
          <dt>Last 7 days</dt>
          <dd>{fmtTime(secondsBetween(stats.days, addDays(today, -6), today))}</dd>
        </div>
        <div>
          <dt>Past year</dt>
          <dd>{fmtTime(secondsBetween(stats.days, yearAgo, today))}</dd>
        </div>
      </dl>
      <div className="heatmap-scroll">
        <div
          className="heatmap"
          role="img"
          aria-label={`Activity since ${fmtDay(yearAgo)}: ${active.length} active days, ${answers} answers. Darker squares mean more activity.`}
        >
          {grid.map((week, w) => (
            <div key={w} className="heatmap-week">
              {week.map((c, i) => (c ? <span key={i} className={`heatmap-cell heat-${c.level}`} title={`${fmtDay(c.date)}: ${c.count}`} /> : <span key={i} className="heatmap-cell is-future" />))}
            </div>
          ))}
        </div>
      </div>
      <p className="text-sm text-muted">
        Time counts answers and checkpoints, in your time zone ({stats.timeZone}).{guest ? " Lessons count once you sign in." : ""}
      </p>
    </>
  );
}

function Topics({ stats }: { stats: Stats }) {
  const weak = weakTopics(stats.topics);
  if (stats.topics.length === 0) return null;
  const sorted = [...stats.topics].sort((a, b) => b.tries - a.tries);
  return (
    <section className="me-section" aria-labelledby="topics-title">
      <h2 id="topics-title" className="section-heading">
        Accuracy by topic
      </h2>
      {weak.length > 0 ? (
        <p>
          Weak topics:{" "}
          {weak.map((t, i) => (
            <span key={t.topic}>
              {i > 0 ? ", " : ""}
              <strong>{t.topic}</strong> ({pct(t.right / t.tries)})
            </span>
          ))}
          . <Link href="#mistakes">See your mistakes</Link>.
        </p>
      ) : (
        <p className="text-muted">No weak topics: every topic with 3 or more answers is at 60% or better.</p>
      )}
      <details className="mt-2">
        <summary>All {stats.topics.length} topics</summary>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Accuracy by topic">
          <table className="topic-table">
            <thead>
              <tr>
                <th scope="col">Topic</th>
                <th scope="col">Answers</th>
                <th scope="col">Right</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((t) => (
                <tr key={t.topic}>
                  <th scope="row">{t.topic}</th>
                  <td>{t.tries}</td>
                  <td>{pct(t.right / t.tries)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

/** Seconds per question by topic, against the targets in content/speed.yaml. */
function Speed({ speed }: { speed: SpeedStat[] }) {
  const [targets, setTargets] = useState<SpeedTarget[]>([]);
  useEffect(() => {
    let live = true;
    fetchSpeedTargets().then(
      (t) => live && setTargets(t),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  const rows = speedRows(speed, targets);
  const slow = rows.filter((r) => r.slow);
  return (
    <section className="me-section" aria-labelledby="speed-title">
      <h2 id="speed-title" className="section-heading">
        Speed by topic
      </h2>
      {slow.length > 0 ? (
        <p>
          Slower than the target:{" "}
          {slow.slice(0, 5).map((r, i) => (
            <span key={r.topic}>
              {i > 0 ? ", " : ""}
              <strong>{r.label}</strong> ({r.avgSeconds} s, target {r.target} s)
            </span>
          ))}
          . <Link href="/learn/speed">Drill a topic</Link>.
        </p>
      ) : (
        <p className="text-muted">
          {targets.length > 0 ? "Every topic with a target is on pace." : "Your average time per question, by topic."}{" "}
          <Link href="/learn/speed">Speed drill</Link>
        </p>
      )}
      <details className="mt-2">
        <summary>All {rows.length} topics</summary>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Speed by topic">
          <table className="topic-table">
            <thead>
              <tr>
                <th scope="col">Topic</th>
                <th scope="col">Answers</th>
                <th scope="col">Seconds per question</th>
                <th scope="col">Target</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.topic} className={r.slow ? "weak" : ""}>
                  <th scope="row">{r.label}</th>
                  <td>{r.answered}</td>
                  <td>
                    {r.avgSeconds} s{r.slow ? " (slow)" : ""}
                  </td>
                  <td>{r.target === null ? "–" : `${r.target} s`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
