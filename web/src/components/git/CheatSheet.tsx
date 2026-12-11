"use client";

import { Check, Copy, ExternalLink, Play, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { docsUrl, GROUPS, IGNORE_PATTERNS, RECIPES } from "@/lib/git/cheatsheet";

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn-ghost btn-sm"
      aria-label={done ? "Copied" : `Copy ${text}`}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
    </button>
  );
}

/** The searchable Git and GitHub command list, then recipes and .gitignore patterns. */
export function CheatSheet() {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const groups = useMemo(
    () =>
      GROUPS.map((g) => ({
        ...g,
        entries: query ? g.entries.filter((e) => `${e.cmd} ${e.does}`.toLowerCase().includes(query)) : g.entries,
      })).filter((g) => g.entries.length),
    [query],
  );
  const recipes = query
    ? RECIPES.filter((r) => `${r.title} ${r.when} ${r.steps.map((s) => s.cmd).join(" ")}`.toLowerCase().includes(query))
    : RECIPES;
  const count = groups.reduce((n, g) => n + g.entries.length, 0);

  return (
    <div className="grid gap-8">
      <div className="gitcs-toolbar panel">
        <label className="viz-field grow">
          <span className="admin-label">Search commands</span>
          <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="stash, undo, force, tag…" />
        </label>
        <p className="text-sm text-muted" aria-live="polite">
          {count} commands{query ? ` match “${q.trim()}”` : ""}
        </p>
        <nav className="gitcs-jump" aria-label="Jump to group">
          {groups.map((g) => (
            <a key={g.id} href={`#${g.id}`} className="chip">
              {g.title}
            </a>
          ))}
          {recipes.length ? (
            <a href="#recipes" className="chip">
              Recipes
            </a>
          ) : null}
        </nav>
      </div>

      {groups.map((g) => (
        <section key={g.id} id={g.id} className="gitcs-group" aria-labelledby={`${g.id}-h`}>
          <div className="flex flex-wrap items-center gap-3">
            <h2 id={`${g.id}-h`}>{g.title}</h2>
            {g.lesson ? (
              <Link href={`/git/visualizer?lesson=${g.lesson}`} className="text-sm">
                <Play size={13} aria-hidden className="inline" /> Visualize
              </Link>
            ) : null}
          </div>
          <ul className="gitcs-rows">
            {g.entries.map((e) => (
              <li key={e.cmd} className="gitcs-row">
                <span className="flex items-start gap-1">
                  <code className="gitcs-cmd">{e.cmd}</code>
                  {e.cmd.startsWith("git") || e.cmd.startsWith("gh") || e.cmd.startsWith("ssh") ? <CopyButton text={e.cmd} /> : null}
                </span>
                <span className="gitcs-does">
                  {e.does}
                  {e.warn ? (
                    <span className="block text-sm">
                      <TriangleAlert size={13} aria-hidden className="inline gitcs-warn" /> <span className="gitcs-warn">Careful:</span> {e.warn}
                    </span>
                  ) : null}
                </span>
                <span className="gitcs-links">
                  <a href={docsUrl(e.docs)} target="_blank" rel="noreferrer">
                    Docs <ExternalLink size={12} aria-hidden className="inline" />
                    <span className="sr-only"> for {e.cmd} (opens in a new tab)</span>
                  </a>
                  {e.lesson ? (
                    <Link href={`/git/visualizer?lesson=${e.lesson}`}>
                      Try it<span className="sr-only"> in the visualizer: {e.cmd}</span>
                    </Link>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {recipes.length ? (
        <section id="recipes" className="gitcs-group" aria-labelledby="recipes-h">
          <h2 id="recipes-h">Recipes</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {recipes.map((r) => (
              <article key={r.id} className="panel gitcs-recipe">
                <h3 className="font-semibold">{r.title}</h3>
                <p className="text-sm text-muted">{r.when}</p>
                <ol>
                  {r.steps.map((s) => (
                    <li key={s.cmd}>
                      <code>{s.cmd}</code>
                      <span className="block text-sm text-muted">{s.why}</span>
                    </li>
                  ))}
                </ol>
                <span className="gitcs-links">
                  <a href={docsUrl(r.docs)} target="_blank" rel="noreferrer">
                    Docs <ExternalLink size={12} aria-hidden className="inline" />
                    <span className="sr-only"> for {r.title} (opens in a new tab)</span>
                  </a>
                  {r.lesson ? (
                    <Link href={`/git/visualizer?lesson=${r.lesson}`}>
                      Try it<span className="sr-only"> in the visualizer: {r.title}</span>
                    </Link>
                  ) : null}
                </span>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {!query ? (
        <section id="gitignore" className="gitcs-group" aria-labelledby="gitignore-h">
          <h2 id="gitignore-h">.gitignore patterns</h2>
          <ul className="gitcs-rows">
            {IGNORE_PATTERNS.map((p) => (
              <li key={p.pattern} className="gitcs-row">
                <code className="gitcs-cmd">{p.pattern}</code>
                <span className="gitcs-does">{p.means}</span>
                <span className="gitcs-links">
                  <a href={docsUrl("gitignore")} target="_blank" rel="noreferrer">
                    Docs <ExternalLink size={12} aria-hidden className="inline" />
                    <span className="sr-only"> for .gitignore patterns (opens in a new tab)</span>
                  </a>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
