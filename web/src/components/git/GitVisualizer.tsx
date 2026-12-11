"use client";

import { Check, CornerDownLeft, Play, RotateCcw } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type FormEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";

import { headId, headTree, initialRepo, isConflict, type Line, type Repo, run } from "@/lib/git/engine";
import { type Graph, layout, localView, type RefKind, remoteView } from "@/lib/git/layout";
import { findScenario, SCENARIOS } from "@/lib/git/scenarios";

const FREE = "free";
const MAX_LINES = 400;

function playSetup(cmds: string[]) {
  let repo = initialRepo();
  for (const c of cmds) repo = run(repo, c).repo;
  return repo;
}

const norm = (s: string) => s.trim().replace(/\s+/g, " ");

function intro(slug: string): Line[] {
  const s = findScenario(slug);
  return [
    {
      kind: "note",
      text: s
        ? `Lesson: ${s.title}. ${s.setup.length ? `Setup ran ${s.setup.length} commands. ` : ""}Run the steps in order, or type them.`
        : "Fresh sandbox: one commit on main, already on GitHub. Try: edit README.md",
    },
  ];
}

/**
 * The Git sandbox: a terminal, the commit graph of your repository and of GitHub, and the three
 * file areas. Lessons ("scenarios") are scripted command lists that the learner runs step by step.
 */
export function GitVisualizer() {
  const asked = useSearchParams().get("lesson") ?? "";
  const first = findScenario(asked)?.slug ?? FREE;
  const [slug, setSlug] = useState(first);
  const [repo, setRepo] = useState<Repo>(() => playSetup(findScenario(first)?.setup ?? []));
  const [lines, setLines] = useState<Line[]>(() => intro(first));
  const [stepIdx, setStepIdx] = useState(0);
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [hIdx, setHIdx] = useState<number | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const stepsRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scenario = slug === FREE ? undefined : findScenario(slug);
  const local = useMemo(() => layout(localView(repo)), [repo]);
  const remote = useMemo(() => layout(remoteView(repo)), [repo]);

  function load(next: string) {
    const s = next === FREE ? undefined : findScenario(next);
    setSlug(s ? s.slug : FREE);
    setRepo(playSetup(s?.setup ?? []));
    setStepIdx(0);
    setLines(intro(next));
    const url = new URL(window.location.href);
    if (s) url.searchParams.set("lesson", s.slug);
    else url.searchParams.delete("lesson");
    window.history.replaceState(null, "", url);
  }

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  // Keep the next lesson step visible inside the scrollable list.
  useEffect(() => {
    const list = stepsRef.current;
    const cur = list?.querySelector<HTMLElement>(".gitviz-step.next");
    if (list && cur) list.scrollTop = Math.max(0, cur.offsetTop - list.offsetTop - list.clientHeight / 3);
  }, [stepIdx, slug]);

  function exec(cmd: string) {
    const text = norm(cmd);
    if (!text) return;
    if (text === "clear") {
      setLines([]);
      return;
    }
    const res = run(repo, text);
    setRepo(res.repo);
    setLines((l) => [...l, ...res.lines].slice(-MAX_LINES));
    setHistory((h) => (h[h.length - 1] === text ? h : [...h, text].slice(-100)));
    setHIdx(null);
    if (scenario && stepIdx < scenario.steps.length && norm(scenario.steps[stepIdx].cmd) === text) setStepIdx(stepIdx + 1);
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    exec(input);
    setInput("");
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowUp" && history.length) {
      e.preventDefault();
      const i = hIdx === null ? history.length - 1 : Math.max(0, hIdx - 1);
      setHIdx(i);
      setInput(history[i]);
    } else if (e.key === "ArrowDown" && hIdx !== null) {
      e.preventDefault();
      const i = hIdx + 1;
      if (i >= history.length) {
        setHIdx(null);
        setInput("");
      } else {
        setHIdx(i);
        setInput(history[i]);
      }
    }
  }

  const next = scenario?.steps[stepIdx];
  const branchLabel = repo.head.kind === "branch" ? repo.head.name : `detached ${headId(repo).slice(0, 7)}`;
  const busy = repo.merging ? "MERGING" : repo.seq ? `${repo.seq.kind.toUpperCase()} in progress` : null;

  return (
    <div className="gitviz">
      <div className="gitviz-bar panel">
        <label className="viz-field grow">
          <span className="admin-label">Lesson</span>
          <select className="input" value={slug} onChange={(e) => load(e.target.value)}>
            <option value={FREE}>Free sandbox</option>
            {SCENARIOS.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.title}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn-secondary" onClick={() => load(slug)}>
          <RotateCcw size={16} aria-hidden />
          {scenario ? "Restart lesson" : "Reset sandbox"}
        </button>
      </div>

      <div className="gitviz-layout">
        <div className="gitviz-col">
          {scenario ? (
            <section className="panel gitviz-steps" aria-labelledby="gv-steps">
              <h2 id="gv-steps" className="gitviz-h">
                {scenario.title}
              </h2>
              <p className="text-sm text-muted">{scenario.summary}</p>
              <ol ref={stepsRef} tabIndex={0} aria-label="Lesson steps">
                {scenario.steps.map((s, i) => {
                  const state = i < stepIdx ? "done" : i === stepIdx ? "next" : "todo";
                  return (
                    <li key={i} className={`gitviz-step ${state}`} aria-current={state === "next" ? "step" : undefined}>
                      <span className="gitviz-step-mark" aria-hidden>
                        {state === "done" ? <Check size={14} /> : i + 1}
                      </span>
                      <span className="grid gap-1">
                        <code>{s.cmd}</code>
                        <span className="text-sm text-muted">{s.say}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
              {next ? (
                <button type="button" className="btn-dark" onClick={() => exec(next.cmd)}>
                  <Play size={16} aria-hidden />
                  Run step {stepIdx + 1}: <code className="gitviz-btn-code">{next.cmd}</code>
                </button>
              ) : (
                <p className="gitviz-done">
                  <Check size={16} aria-hidden /> Lesson complete. Keep experimenting, or pick another lesson.
                </p>
              )}
            </section>
          ) : null}

          <section className="gitviz-term" aria-labelledby="gv-term">
            <h2 id="gv-term" className="sr-only">
              Terminal
            </h2>
            <div ref={logRef} className="gitviz-log" role="log" aria-live="polite" aria-label="Command output" tabIndex={0}>
              {lines.map((l, i) => (
                <div key={i} className={`gitviz-line ${l.kind}`}>
                  {l.kind === "cmd" ? <span aria-hidden>$ </span> : null}
                  {l.text || " "}
                </div>
              ))}
            </div>
            <form className="gitviz-prompt" onSubmit={submit}>
              <label htmlFor="gv-input" className="gitviz-ps">
                <span className="sr-only">Command (current branch {branchLabel})</span>
                <span aria-hidden>({branchLabel}) $</span>
              </label>
              <input
                id="gv-input"
                ref={inputRef}
                className="gitviz-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKey}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder={next ? next.cmd : "git status"}
              />
              <button className="btn-secondary btn-sm" aria-label="Run command">
                <CornerDownLeft size={16} aria-hidden />
              </button>
            </form>
            <p className="viz-hint">
              ↑ ↓ for history · <code>clear</code> empties the output · <code>help</code> lists commands
            </p>
          </section>
        </div>

        <div className="gitviz-col">
          <GraphPanel
            title="Your repository"
            graph={local}
            badge={busy}
            focusId={headId(repo)}
            empty="No commits."
            caption={`HEAD → ${branchLabel}${repo.stash.length ? ` · ${repo.stash.length} stashed` : ""}`}
          />
          <Areas repo={repo} />
          <GraphPanel title="GitHub (origin)" graph={remote} focusId={repo.remote.branches.main} empty="Nothing on GitHub." caption={repo.remote.url.replace("https://", "")} />
          <Legend />
        </div>
      </div>
    </div>
  );
}

const LABEL_CLASS: Record<RefKind, string> = {
  head: "ref-head",
  current: "ref-current",
  branch: "ref-branch",
  remote: "ref-remote",
  tag: "ref-tag",
};

function GraphPanel({
  title,
  graph,
  caption,
  badge,
  focusId,
  empty,
}: {
  title: string;
  graph: Graph;
  caption: string;
  badge?: string | null;
  focusId?: string;
  empty: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const focus = graph.nodes.find((n) => n.id === focusId);
  const id = title.replace(/\W+/g, "-").toLowerCase();

  // Keep the HEAD commit in view as history grows.
  useEffect(() => {
    const box = boxRef.current;
    if (!box || !focus) return;
    const left = focus.x - box.clientWidth / 2;
    box.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [focus]);

  const visible = graph.nodes.filter((n) => !n.faded);
  const summary = `${visible.length} commits${graph.nodes.length > visible.length ? `, ${graph.nodes.length - visible.length} unreachable` : ""}. ${graph.nodes
    .filter((n) => n.refs.length)
    .map((n) => `${n.refs.map((r) => r.name).join(", ")} at ${n.id}`)
    .join("; ")}.`;

  return (
    <section className="panel gitviz-graph" aria-labelledby={`${id}-h`}>
      <div className="gitviz-graph-head">
        <h2 id={`${id}-h`} className="gitviz-h">
          {title}
        </h2>
        {badge ? <span className="gv-tag amber">{badge}</span> : null}
        <span className="text-sm text-muted gitviz-caption">{caption}</span>
      </div>
      {graph.nodes.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <div className="gitviz-svgbox" ref={boxRef} tabIndex={0} aria-label={`${title} graph, scrollable`}>
          <svg width={graph.width} height={graph.height} role="img" aria-label={`${title}: ${summary}`}>
            {graph.edges.map((e) => (
              <path key={e.key} d={e.d} className={`gv-edge${e.faded ? " faded" : ""}`} />
            ))}
            {graph.nodes.map((n) => {
              let y = 24;
              return (
                <g key={n.id} className={`gv-node by-${n.by}${n.faded ? " faded" : ""}${n.isHead ? " head" : ""}`} style={{ transform: `translate(${n.x}px, ${n.y}px)` }}>
                  <title>{`${n.id} ${n.message}${n.faded ? " (not on any branch)" : ""}`}</title>
                  <text className="gv-id" y={-16} textAnchor="middle">
                    {n.id}
                  </text>
                  {n.isHead ? <circle r={15} className="gv-head-ring" /> : null}
                  <circle r={10} className="gv-dot" />
                  {n.merge ? <circle r={4} className="gv-merge" /> : null}
                  {n.refs.map((r) => {
                    const w = r.name.length * 6.4 + 12;
                    const ly = y;
                    y += 17;
                    return (
                      <g key={r.name} className={`gv-ref ${LABEL_CLASS[r.kind]}`} transform={`translate(${-w / 2}, ${ly})`}>
                        <rect width={w} height={15} rx={7.5} />
                        <text x={w / 2} y={11} textAnchor="middle">
                          {r.name}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>
      )}
      <details className="gitviz-details">
        <summary>Commits as a list</summary>
        <ul className="text-sm">
          {[...graph.nodes].reverse().map((n) => (
            <li key={n.id}>
              <code>{n.id}</code> {n.message}
              {n.refs.length ? <strong> ({n.refs.map((r) => r.name).join(", ")})</strong> : null}
              {n.faded ? <span className="text-muted"> · not on any branch</span> : null}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function Areas({ repo }: { repo: Repo }) {
  const head = headTree(repo);
  const files = [...new Set([...Object.keys(repo.work), ...Object.keys(repo.index), ...Object.keys(head)])].sort();
  const conflicts = new Set([...(repo.merging?.conflicts ?? []), ...(repo.seq?.conflicts ?? [])]);
  const cell = (v: string | undefined) =>
    v === undefined ? <span className="text-muted">—</span> : isConflict(v) ? <span className="gv-tag rose">conflict</span> : <code>{v}</code>;
  return (
    <section className="panel" aria-labelledby="gv-areas">
      <h2 id="gv-areas" className="gitviz-h">
        Files in the three areas
      </h2>
      <div className="gitviz-table-wrap" tabIndex={0} role="region" aria-label="Files table, scrollable">
        <table className="gitviz-table">
          <thead>
            <tr>
              <th scope="col">File</th>
              <th scope="col">Working directory</th>
              <th scope="col">Staging area</th>
              <th scope="col">HEAD commit</th>
              <th scope="col">State</th>
            </tr>
          </thead>
          <tbody>
            {files.map((f) => {
              const w = repo.work[f];
              const i = repo.index[f];
              const h = head[f];
              let state: [string, string];
              if (conflicts.has(f)) state = ["conflict", "rose"];
              else if (!(f in repo.index) && !(f in head)) state = ["untracked", "muted"];
              else if (w !== i && i !== h) state = ["staged + modified", "amber"];
              else if (w !== i) state = [w === undefined ? "deleted" : "modified", "amber"];
              else if (i !== h) state = [h === undefined ? "new, staged" : i === undefined ? "deletion staged" : "staged", "green"];
              else state = ["committed", "muted"];
              return (
                <tr key={f}>
                  <th scope="row">
                    <code>{f}</code>
                  </th>
                  <td>{cell(w)}</td>
                  <td>{cell(i)}</td>
                  <td>{cell(h)}</td>
                  <td>
                    <span className={`gv-tag ${state[1]}`}>{state[0]}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="viz-hint">
        Each edit gives a file a new version (v1, v2…). <code>git add</code> copies working → staging; <code>git commit</code> saves staging as a
        snapshot.
      </p>
    </section>
  );
}

function Legend() {
  return (
    <ul className="gitviz-legend text-sm" aria-label="Legend">
      <li>
        <span className="gv-swatch by-you" aria-hidden /> your commit
      </li>
      <li>
        <span className="gv-swatch by-teammate" aria-hidden /> teammate
      </li>
      <li>
        <span className="gv-swatch by-github" aria-hidden /> made on GitHub
      </li>
      <li>
        <span className="gv-swatch faded" aria-hidden /> not on any branch (reflog only)
      </li>
      <li>
        <span className="gv-swatch head" aria-hidden /> HEAD
      </li>
    </ul>
  );
}
