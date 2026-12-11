/**
 * A small Git simulator for the Git visualizer. It models what learners need to see:
 * commits as snapshots, the staging area (index), the working directory, branches, tags,
 * HEAD, the reflog, stashes, and one remote ("origin", standing in for GitHub).
 *
 * Files have no real text. Each edit gives a file a new version label (v1, v2, …), which is
 * enough to show what is staged, what is committed and where two sides conflict.
 *
 * `run(repo, input)` never mutates its argument: it returns a new repo and the lines to print.
 * Messages follow real Git (2.54) where it matters for learning; simplifications are stated in
 * the output as notes.
 */

export type Tree = Record<string, string>;

export interface Commit {
  id: string;
  parents: string[];
  message: string;
  tree: Tree;
  seq: number;
  by: "you" | "teammate" | "github";
}

export type Head = { kind: "branch"; name: string } | { kind: "detached"; id: string };

export interface Merging {
  theirs: string | null; // null for a squash merge
  label: string;
  conflicts: string[];
}

export interface Sequencer {
  kind: "rebase" | "cherry-pick" | "revert";
  todo: string[];
  current: string | null;
  origHead: Head;
  origId: string;
  branch: string | null;
  onto: string | null;
  mainline: number;
  conflicts: string[];
  total: number;
}

export interface StashEntry {
  message: string;
  base: string;
  index: Tree;
  work: Tree;
}

export interface Remote {
  name: string;
  url: string;
  branches: Record<string, string>;
  tags: Record<string, string>;
  known: Record<string, true>;
  prs: Record<string, number>;
  nextPr: number;
}

export interface Repo {
  commits: Record<string, Commit>;
  known: Record<string, true>;
  branches: Record<string, string>;
  tracking: Record<string, string>;
  upstream: Record<string, string>;
  tags: Record<string, string>;
  head: Head;
  prev: string | null;
  index: Tree;
  work: Tree;
  stash: StashEntry[];
  reflog: { id: string; message: string }[];
  merging: Merging | null;
  seq: Sequencer | null;
  remote: Remote;
  config: Record<string, string>;
  counter: number;
  versions: Record<string, number>;
}

export type LineKind = "cmd" | "out" | "err" | "note";
export interface Line {
  kind: LineKind;
  text: string;
}
export interface Result {
  repo: Repo;
  lines: Line[];
}

const CONFLICT = "CONFLICT:";
export const isConflict = (content: string | undefined) => content?.startsWith(CONFLICT) ?? false;

// ───────────────────────────── setup ─────────────────────────────

/** A fresh sandbox: one commit on main, already pushed to origin, main tracking origin/main. */
export function initialRepo(): Repo {
  const tree = { "README.md": "v1" };
  const root: Commit = { id: makeId("root"), parents: [], message: "Initial commit", tree, seq: 0, by: "you" };
  return {
    commits: { [root.id]: root },
    known: { [root.id]: true },
    branches: { main: root.id },
    tracking: { main: root.id },
    upstream: { main: "main" },
    tags: {},
    head: { kind: "branch", name: "main" },
    prev: null,
    index: { ...tree },
    work: { ...tree },
    stash: [],
    reflog: [{ id: root.id, message: "clone: from github.com/you/project.git" }],
    merging: null,
    seq: null,
    remote: {
      name: "origin",
      url: "https://github.com/you/project.git",
      branches: { main: root.id },
      tags: {},
      known: { [root.id]: true },
      prs: {},
      nextPr: 1,
    },
    config: {},
    counter: 1,
    versions: { "README.md": 1 },
  };
}

function makeId(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return ((h1 ^ (h2 >>> 7)) >>> 0).toString(16).padStart(8, "0").slice(0, 7);
}

// ───────────────────────────── helpers ─────────────────────────────

export function headId(r: Repo): string {
  return r.head.kind === "branch" ? r.branches[r.head.name] : r.head.id;
}

export function headTree(r: Repo): Tree {
  return r.commits[headId(r)].tree;
}

const short = (id: string) => id.slice(0, 7);

export function ancestors(r: Repo, id: string): Set<string> {
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const c = stack.pop()!;
    if (seen.has(c)) continue;
    seen.add(c);
    stack.push(...r.commits[c].parents);
  }
  return seen;
}

export const isAncestor = (r: Repo, a: string, b: string) => ancestors(r, b).has(a);

function mergeBase(r: Repo, a: string, b: string): string | null {
  const left = ancestors(r, a);
  let best: string | null = null;
  for (const c of ancestors(r, b)) {
    if (left.has(c) && (best === null || r.commits[c].seq > r.commits[best].seq)) best = c;
  }
  return best;
}

function paths(...trees: Tree[]): string[] {
  return [...new Set(trees.flatMap((t) => Object.keys(t)))].sort();
}

function setPath(t: Tree, p: string, v: string | undefined) {
  if (v === undefined) delete t[p];
  else t[p] = v;
}

const treesEqual = (a: Tree, b: Tree) => paths(a, b).every((p) => a[p] === b[p]);

/** Three-way merge per file. Clean results go to `tree`; conflicted files keep ours there and get markers in `work`. */
function merge3(base: Tree, ours: Tree, theirs: Tree) {
  const tree: Tree = {};
  const work: Tree = {};
  const conflicts: string[] = [];
  for (const p of paths(base, ours, theirs)) {
    const b = base[p];
    const o = ours[p];
    const t = theirs[p];
    let v: string | undefined;
    if (o === t || t === b) v = o;
    else if (o === b) v = t;
    else {
      conflicts.push(p);
      setPath(tree, p, o);
      work[p] = `${CONFLICT}${o ?? "deleted"}|${t ?? "deleted"}`;
      continue;
    }
    setPath(tree, p, v);
    setPath(work, p, v);
  }
  return { tree, work, conflicts };
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function newCommit(r: Repo, parents: string[], message: string, tree: Tree, by: Commit["by"] = "you"): Commit {
  let id = makeId(`${r.counter}|${message}|${parents.join(",")}`);
  while (r.commits[id]) id = makeId(`${id}+`);
  const c: Commit = { id, parents, message, tree: { ...tree }, seq: r.counter++, by };
  r.commits[id] = c;
  if (by === "you") r.known[id] = true;
  return c;
}

/** Point HEAD (and its branch, if attached) at a commit, and record it in the reflog. */
function moveHead(r: Repo, id: string, message: string) {
  if (r.head.kind === "branch") r.branches[r.head.name] = id;
  else r.head = { kind: "detached", id };
  r.reflog.unshift({ id, message });
}

function headLabel(r: Repo) {
  return r.head.kind === "branch" ? r.head.name : short(r.head.id);
}

/** Resolve a revision: HEAD, @, branch, tag, origin/x, a commit id prefix, HEAD@{n}, with ~n and ^n suffixes. */
export function resolve(r: Repo, spec: string): string | null {
  const m = /^(.+?)((?:[~^]\d*)*)$/.exec(spec);
  if (!m) return null;
  const [, base, suffix] = m;
  let id: string | null = null;
  const at = /^(?:HEAD)?@\{(\d+)\}$/.exec(base);
  if (base === "HEAD" || base === "@") id = headId(r);
  else if (at) id = r.reflog[Number(at[1])]?.id ?? null;
  else if (r.branches[base]) id = r.branches[base];
  else if (r.tags[base]) id = r.tags[base];
  else if (base.startsWith("origin/") && r.tracking[base.slice(7)]) id = r.tracking[base.slice(7)];
  else if (/^[0-9a-f]{4,}$/.test(base)) {
    const hits = Object.keys(r.known).filter((c) => c.startsWith(base));
    if (hits.length === 1) id = hits[0];
  }
  if (!id) return null;
  for (const [, op, num] of suffix.matchAll(/([~^])(\d*)/g)) {
    const n = num === "" ? 1 : Number(num);
    if (op === "~") {
      for (let i = 0; i < n && id; i++) id = r.commits[id].parents[0] ?? null;
    } else if (n > 0) id = r.commits[id!]?.parents[n - 1] ?? null;
    if (!id) return null;
  }
  return id;
}

function describeCommit(r: Repo, id: string) {
  return `${short(id)} ${r.commits[id].message}`;
}

function trackedChanges(r: Repo) {
  const head = headTree(r);
  const staged = paths(head, r.index).filter((p) => head[p] !== r.index[p]);
  const unstaged = paths(r.index).filter((p) => r.work[p] !== r.index[p]);
  const untracked = Object.keys(r.work).filter((p) => !(p in r.index) && !(p in head)).sort();
  return { staged, unstaged, untracked };
}

function isDirty(r: Repo) {
  const { staged, unstaged } = trackedChanges(r);
  return staged.length > 0 || unstaged.length > 0;
}

// ───────────────────────────── tokenizer ─────────────────────────────

export function tokenize(input: string): string[] | string {
  const out: string[] = [];
  let cur = "";
  let quote: string | null = null;
  let has = false;
  for (const ch of input.trim()) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      has = true;
    } else if (/\s/.test(ch)) {
      if (has || cur) out.push(cur);
      cur = "";
      has = false;
    } else {
      cur += ch;
      has = true;
    }
  }
  if (quote) return "Unclosed quote.";
  if (has || cur) out.push(cur);
  return out;
}

// ───────────────────────────── run ─────────────────────────────

class Out {
  lines: Line[] = [];
  out(text: string) {
    for (const t of text.split("\n")) this.lines.push({ kind: "out", text: t });
  }
  err(text: string) {
    for (const t of text.split("\n")) this.lines.push({ kind: "err", text: t });
  }
  note(text: string) {
    this.lines.push({ kind: "note", text });
  }
}

export function run(repo: Repo, input: string): Result {
  const o = new Out();
  o.lines.push({ kind: "cmd", text: input.trim() });
  const toks = tokenize(input);
  if (typeof toks === "string") {
    o.err(toks);
    return { repo, lines: o.lines };
  }
  if (toks.length === 0) return { repo, lines: [] };
  const r: Repo = structuredClone(repo);
  const [cmd, sub, ...rest] = toks;
  let ok = true;
  try {
    if (cmd === "git") ok = git(r, sub, rest, o);
    else if (cmd === "edit" || cmd === "touch") ok = edit(r, [sub, ...rest].filter(Boolean), o);
    else if (cmd === "teammate") ok = teammate(r, sub, rest, o);
    else if (cmd === "gh") ok = gh(r, sub, rest, o);
    else if (cmd === "help") {
      o.out(HELP);
      ok = false;
    } else {
      o.err(`command not found: ${cmd}. Type help to see what this sandbox understands.`);
      ok = false;
    }
  } catch (e) {
    o.err(e instanceof Error ? e.message : String(e));
    ok = false;
  }
  return { repo: ok ? r : repo, lines: o.lines };
}

export const HELP = [
  "Files:     edit <file>…         change a file (or create it)",
  "Git:       status · add · commit · restore · rm · mv · diff · log · show · reflog",
  "           branch · switch · checkout · merge · rebase · cherry-pick · revert · reset",
  "           stash · tag · push · fetch · pull · remote · config pull.rebase",
  "GitHub:    gh pr create · gh pr list · gh pr merge [--merge|--squash|--rebase]",
  "Simulate:  teammate push [file]   a teammate pushes a commit to origin/main",
  "Revisions: main, origin/main, v1.0, a1b2c3d, HEAD, HEAD~2, HEAD^2, HEAD@{1}",
].join("\n");

// ───────────────────────────── files ─────────────────────────────

function edit(r: Repo, files: string[], o: Out): boolean {
  if (files.length === 0) {
    o.err("usage: edit <file>…");
    return false;
  }
  for (const f of files) {
    if (!/^[\w.\-/]+$/.test(f)) {
      o.err(`edit: '${f}' is not a simple file name.`);
      return false;
    }
    const n = Math.max(r.versions[f] ?? 0, 0) + 1;
    r.versions[f] = n;
    const existed = f in r.work;
    r.work[f] = `v${n}`;
    o.out(`${existed ? "Edited" : "Created"} ${f} (now v${n})`);
  }
  o.note("Only the working directory changed. Git has not recorded anything yet.");
  return true;
}

// ───────────────────────────── git dispatcher ─────────────────────────────

function git(r: Repo, sub: string | undefined, args: string[], o: Out): boolean {
  switch (sub) {
    case "status":
      return status(r, o);
    case "add":
      return add(r, args, o);
    case "commit":
      return commit(r, args, o);
    case "branch":
      return branch(r, args, o);
    case "switch":
      return switchCmd(r, args, o);
    case "checkout":
      return checkout(r, args, o);
    case "merge":
      return merge(r, args, o);
    case "rebase":
      return rebase(r, args, o);
    case "cherry-pick":
      return sequenceCmd(r, "cherry-pick", args, o);
    case "revert":
      return sequenceCmd(r, "revert", args, o);
    case "reset":
      return reset(r, args, o);
    case "restore":
      return restore(r, args, o);
    case "rm":
      return rm(r, args, o);
    case "mv":
      return mv(r, args, o);
    case "stash":
      return stash(r, args, o);
    case "tag":
      return tag(r, args, o);
    case "log":
      return log(r, args, o);
    case "reflog":
      return reflog(r, o);
    case "show":
      return show(r, args, o);
    case "diff":
      return diff(r, args, o);
    case "push":
      return push(r, args, o);
    case "fetch":
      return fetch(r, args, o);
    case "pull":
      return pull(r, args, o);
    case "remote":
      return remote(r, args, o);
    case "config":
      return config(r, args, o);
    case "init":
    case "clone":
      o.note(`The sandbox starts as a clone of ${r.remote.url}. Use Reset sandbox to start again.`);
      return false;
    case undefined:
      o.out(HELP);
      return false;
    default:
      o.err(`git: '${sub}' is not a git command in this sandbox. Type help for the list.`);
      return false;
  }
}

function needNoOperation(r: Repo, o: Out): boolean {
  if (r.merging) {
    o.err("error: You have not concluded your merge (MERGE_HEAD exists).\nhint: Fix the conflicts, git add them, then git commit, or run git merge --abort.");
    return false;
  }
  if (r.seq) {
    o.err(`error: A ${r.seq.kind} is in progress.\nhint: Resolve it with git ${r.seq.kind} --continue, or git ${r.seq.kind} --abort.`);
    return false;
  }
  return true;
}

// ───────────────────────────── status / add / commit ─────────────────────────────

function aheadBehind(r: Repo, a: string, b: string) {
  const A = ancestors(r, a);
  const B = ancestors(r, b);
  return { ahead: [...A].filter((c) => !B.has(c)).length, behind: [...B].filter((c) => !A.has(c)).length };
}

function status(r: Repo, o: Out): boolean {
  if (r.head.kind === "branch") o.out(`On branch ${r.head.name}`);
  else o.out(`HEAD detached at ${short(r.head.id)}`);
  const up = r.head.kind === "branch" ? r.upstream[r.head.name] : undefined;
  if (up && r.tracking[up]) {
    const { ahead, behind } = aheadBehind(r, headId(r), r.tracking[up]);
    const name = `'origin/${up}'`;
    if (ahead && behind)
      o.out(`Your branch and ${name} have diverged,\nand have ${ahead} and ${behind} different commits each, respectively.`);
    else if (ahead) o.out(`Your branch is ahead of ${name} by ${plural(ahead, "commit")}.\n  (use "git push" to publish your local commits)`);
    else if (behind) o.out(`Your branch is behind ${name} by ${plural(behind, "commit")}, and can be fast-forwarded.\n  (use "git pull" to update your local branch)`);
    else o.out(`Your branch is up to date with ${name}.`);
  }
  const conflicts = r.merging?.conflicts ?? r.seq?.conflicts ?? [];
  if (r.merging) o.out(conflicts.length ? "\nYou have unmerged paths." : "\nAll conflicts fixed but you are still merging.\n  (use \"git commit\" to conclude merge)");
  if (r.seq) o.out(`\nYou are in the middle of a ${r.seq.kind}${r.seq.branch ? ` of branch '${r.seq.branch}'` : ""}.`);
  const { staged, unstaged, untracked } = trackedChanges(r);
  const head = headTree(r);
  const stagedShown = staged.filter((p) => !conflicts.includes(p));
  if (stagedShown.length) {
    o.out("\nChanges to be committed:");
    for (const p of stagedShown) o.out(`\t${!(p in head) ? "new file" : !(p in r.index) ? "deleted" : "modified"}:   ${p}`);
  }
  if (conflicts.length) {
    o.out("\nUnmerged paths:\n  (use \"git add <file>...\" to mark resolution)");
    for (const p of conflicts) o.out(`\tboth modified:   ${p}`);
  }
  const unstagedShown = unstaged.filter((p) => !conflicts.includes(p));
  if (unstagedShown.length) {
    o.out("\nChanges not staged for commit:");
    for (const p of unstagedShown) o.out(`\t${p in r.work ? "modified" : "deleted"}:   ${p}`);
  }
  if (untracked.length) {
    o.out("\nUntracked files:");
    for (const p of untracked) o.out(`\t${p}`);
  }
  if (!stagedShown.length && !unstagedShown.length && !untracked.length && !conflicts.length)
    o.out("\nnothing to commit, working tree clean");
  return false;
}

function add(r: Repo, args: string[], o: Out): boolean {
  if (args.length === 0) {
    o.err("Nothing specified, nothing added.\nhint: Maybe you wanted to say 'git add .'?");
    return false;
  }
  const all = args.some((a) => a === "." || a === "-A" || a === "--all");
  const targets = all ? paths(r.work, r.index) : args;
  const added: string[] = [];
  for (const p of targets) {
    if (!(p in r.work) && !(p in r.index)) {
      o.err(`fatal: pathspec '${p}' did not match any files`);
      return false;
    }
    if (r.work[p] !== r.index[p] || r.merging?.conflicts.includes(p) || r.seq?.conflicts.includes(p)) added.push(p);
    setPath(r.index, p, r.work[p]);
    for (const list of [r.merging?.conflicts, r.seq?.conflicts]) {
      if (list?.includes(p)) list.splice(list.indexOf(p), 1);
    }
    if (isConflict(r.work[p])) o.note(`${p} still has conflict markers. Git lets you add it anyway, so edit it first in real life.`);
  }
  if (added.length) o.note(`Staged ${added.join(", ")}. The staging area now holds what the next commit will contain.`);
  else o.note("Nothing changed: those files were already staged.");
  return true;
}

function commit(r: Repo, args: string[], o: Out): boolean {
  const messages: string[] = [];
  let all = false;
  let amend = false;
  let noEdit = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "-m" || a === "-am" || a === "-ma" || a === "--message") {
      if (a !== "-m" && a !== "--message") all = true;
      if (args[i + 1] === undefined) {
        o.err(`error: switch \`m' requires a value`);
        return false;
      }
      messages.push(args[++i]);
    } else if (a === "-a" || a === "--all") all = true;
    else if (a === "--amend") amend = true;
    else if (a === "--no-edit") noEdit = true;
    else {
      o.err(`error: unknown option '${a}' (quote messages with spaces: -m "fix login")`);
      return false;
    }
  }
  if (r.seq) {
    o.err(`error: A ${r.seq.kind} is in progress. Stage your fixes, then run git ${r.seq.kind} --continue.`);
    return false;
  }
  if (r.merging?.conflicts.length) {
    o.err("error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nfatal: Exiting because of an unresolved conflict.");
    return false;
  }
  if (all) for (const p of Object.keys(r.index)) setPath(r.index, p, r.work[p]);
  const old = r.commits[headId(r)];
  const parents = amend ? old.parents : r.merging?.theirs ? [old.id, r.merging.theirs] : [old.id];
  const changed = !treesEqual(r.index, old.tree);
  if (!changed && !amend && !r.merging?.theirs) {
    const { unstaged, untracked } = trackedChanges(r);
    if (unstaged.length || untracked.length)
      o.err(`no changes added to commit (use "git add" and/or "git commit -a")`);
    else o.err("nothing to commit, working tree clean");
    return false;
  }
  let message = messages.join("\n\n");
  if (!message && amend) message = old.message;
  if (!message && r.merging) message = r.merging.label;
  if (!message) {
    o.err('Aborting commit due to empty commit message.\nhint: Real Git opens an editor here. In this sandbox, use -m "message".');
    return false;
  }
  void noEdit;
  const c = newCommit(r, parents, message, r.index);
  const kind = amend ? "commit (amend)" : r.merging?.theirs ? "commit (merge)" : "commit";
  moveHead(r, c.id, `${kind}: ${message}`);
  const base = r.commits[parents[0]]?.tree ?? {};
  const n = paths(base, c.tree).filter((p) => base[p] !== c.tree[p]).length;
  o.out(`[${r.head.kind === "branch" ? r.head.name : "detached HEAD"} ${short(c.id)}] ${message}\n ${plural(n, "file")} changed`);
  if (amend)
    o.note(`--amend made a new commit ${short(c.id)} that replaces ${short(old.id)}. The old commit is still in the reflog (shown faded).`);
  else if (r.merging) o.note("A merge commit has two parents: it joins the two histories.");
  else if (r.head.kind === "detached") o.note(`Committed ${short(c.id)} on a detached HEAD: no branch points to it. Create one with git switch -c <name> to keep it.`);
  else o.note(`A commit saves the staging area as a snapshot. ${r.head.name} moved to ${short(c.id)}, and HEAD with it.`);
  r.merging = null;
  return true;
}

// ───────────────────────────── branches ─────────────────────────────

function validName(name: string) {
  return /^[\w][\w.\-/]*$/.test(name) && !name.endsWith("/") && !name.includes("..") && name !== "HEAD";
}

function branch(r: Repo, args: string[], o: Out): boolean {
  const flags = args.filter((a) => a.startsWith("-"));
  const names = args.filter((a) => !a.startsWith("-"));
  const has = (...f: string[]) => f.some((x) => flags.includes(x));
  if (has("-d", "-D", "--delete")) {
    for (const n of names) {
      if (!r.branches[n]) {
        o.err(`error: branch '${n}' not found`);
        return false;
      }
      if (r.head.kind === "branch" && r.head.name === n) {
        o.err(`error: cannot delete branch '${n}' used by worktree at '/you/project'`);
        return false;
      }
      if (!has("-D") && !isAncestor(r, r.branches[n], headId(r))) {
        const up = r.upstream[n];
        if (!(up && r.tracking[up] && isAncestor(r, r.branches[n], r.tracking[up]))) {
          o.err(`error: the branch '${n}' is not fully merged\nhint: If you are sure you want to delete it, run 'git branch -D ${n}'`);
          return false;
        }
      }
      o.out(`Deleted branch ${n} (was ${short(r.branches[n])}).`);
      delete r.branches[n];
      delete r.upstream[n];
    }
    o.note("Deleting a branch deletes only the label. The commits stay until nothing points to them.");
    return names.length > 0;
  }
  if (has("-m", "-M", "--move")) {
    const [from, to] = names.length === 1 ? [r.head.kind === "branch" ? r.head.name : "", names[0]] : names;
    if (!from || !r.branches[from]) {
      o.err(`error: refname refs/heads/${from || "HEAD"} not found`);
      return false;
    }
    if (!validName(to) || (r.branches[to] && !has("-M"))) {
      o.err(`fatal: a branch named '${to}' already exists`);
      return false;
    }
    r.branches[to] = r.branches[from];
    delete r.branches[from];
    if (r.upstream[from]) {
      r.upstream[to] = r.upstream[from];
      delete r.upstream[from];
    }
    if (r.head.kind === "branch" && r.head.name === from) r.head = { kind: "branch", name: to };
    o.note(`Renamed ${from} to ${to}. Only the label changed.`);
    return true;
  }
  if (names.length === 0 || has("--list", "-a", "--all", "-r", "--remotes", "-v", "-vv", "--merged", "--no-merged")) {
    const verbose = has("-v", "-vv");
    const merged = has("--merged");
    const notMerged = has("--no-merged");
    const target = names[0] ? resolve(r, names[0]) : headId(r);
    const show = (n: string, id: string) => {
      if (merged && target && !isAncestor(r, id, target)) return false;
      if (notMerged && target && isAncestor(r, id, target)) return false;
      return true;
    };
    if (!has("-r", "--remotes")) {
      if (r.head.kind === "detached") o.out(`* (HEAD detached at ${short(r.head.id)})`);
      for (const [n, id] of Object.entries(r.branches).sort()) {
        if (!show(n, id)) continue;
        const cur = r.head.kind === "branch" && r.head.name === n;
        const up = r.upstream[n] && has("-vv") ? ` [origin/${r.upstream[n]}]` : "";
        o.out(`${cur ? "*" : " "} ${n}${verbose ? `  ${short(id)}${up} ${r.commits[id].message}` : ""}`);
      }
    }
    if (has("-a", "--all", "-r", "--remotes")) {
      for (const [n, id] of Object.entries(r.tracking).sort())
        if (show(n, id)) o.out(`  ${has("-r", "--remotes") ? "" : "remotes/"}origin/${n}${verbose ? `  ${short(id)} ${r.commits[id].message}` : ""}`);
    }
    return false;
  }
  const [name, start] = names;
  if (!validName(name)) {
    o.err(`fatal: '${name}' is not a valid branch name`);
    return false;
  }
  if (r.branches[name]) {
    o.err(`fatal: a branch named '${name}' already exists`);
    return false;
  }
  const at = start ? resolve(r, start) : headId(r);
  if (!at) {
    o.err(`fatal: not a valid object name: '${start}'`);
    return false;
  }
  r.branches[name] = at;
  o.note(`Created branch ${name} at ${short(at)}. HEAD did not move: you are still on ${headLabel(r)}. Use git switch ${name} to move to it.`);
  return true;
}

/** Move HEAD to a commit, carrying uncommitted changes when they don't clash (as real Git does). */
function checkoutTo(r: Repo, target: string, head: Head, verb: string, o: Out): boolean {
  if (!needNoOperation(r, o)) return false;
  const cur = headTree(r);
  const next = r.commits[target].tree;
  const clash = paths(cur, next, r.index, r.work).filter(
    (p) => (r.index[p] !== cur[p] || (r.work[p] !== cur[p] && (p in r.index || p in cur))) && next[p] !== cur[p],
  );
  if (clash.length) {
    o.err(
      `error: Your local changes to the following files would be overwritten by checkout:\n${clash.map((p) => `\t${p}`).join("\n")}\nPlease commit your changes or stash them before you switch branches.\nAborting`,
    );
    return false;
  }
  const index: Tree = {};
  const work: Tree = {};
  for (const p of paths(cur, next, r.index, r.work)) {
    setPath(index, p, r.index[p] !== cur[p] ? r.index[p] : next[p]);
    setPath(work, p, r.work[p] !== r.index[p] ? r.work[p] : index[p]);
  }
  const from = headLabel(r);
  if (r.head.kind === "detached") {
    const kept = new Set<string>();
    for (const tip of [...Object.values(r.branches), ...Object.values(r.tags), ...Object.values(r.tracking), target])
      for (const c of ancestors(r, tip)) kept.add(c);
    const left = [...ancestors(r, r.head.id)].filter((c) => !kept.has(c)).sort((a, b) => r.commits[b].seq - r.commits[a].seq);
    if (left.length)
      o.out(
        `Warning: you are leaving ${plural(left.length, "commit")} behind, not connected to\nany of your branches:\n\n${left.map((c) => `  ${describeCommit(r, c)}`).join("\n")}\n\nIf you want to keep ${left.length === 1 ? "it" : "them"} by creating a new branch, this may be a good time\nto do so with:\n\n git branch <new-branch-name> ${short(left[0])}\n`,
      );
  }
  r.prev = r.head.kind === "branch" ? r.head.name : r.head.id;
  r.head = head;
  r.index = index;
  r.work = work;
  r.reflog.unshift({ id: target, message: `${verb}: moving from ${from} to ${head.kind === "branch" ? head.name : short(target)}` });
  return true;
}

function switchCmd(r: Repo, args: string[], o: Out): boolean {
  const create = args.find((a) => a === "-c" || a === "-C" || a === "--create");
  const detach = args.includes("--detach") || args.includes("-d");
  const names = args.filter((a) => !a.startsWith("-") || a === "-");
  if (create) {
    const [name, start] = names;
    if (!name) {
      o.err("fatal: missing branch name");
      return false;
    }
    return createAndSwitch(r, name, start, create === "-C", "switch", o);
  }
  const [target] = names;
  if (!target) {
    o.err("fatal: missing branch or commit argument");
    return false;
  }
  if (detach) {
    const id = resolve(r, target);
    if (!id) {
      o.err(`fatal: invalid reference: ${target}`);
      return false;
    }
    if (!checkoutTo(r, id, { kind: "detached", id }, "checkout", o)) return false;
    o.out(`HEAD is now at ${describeCommit(r, id)}`);
    o.note("Detached HEAD: HEAD points at a commit, not a branch. New commits here belong to no branch until you create one.");
    return true;
  }
  return switchToBranch(r, target, "switch", o);
}

function switchToBranch(r: Repo, target: string, verb: string, o: Out): boolean {
  let name = target;
  if (target === "-") {
    if (!r.prev) {
      o.err("fatal: no previous branch");
      return false;
    }
    name = r.prev;
    if (!r.branches[name]) {
      const id = name;
      if (!checkoutTo(r, id, { kind: "detached", id }, "checkout", o)) return false;
      o.out(`HEAD is now at ${describeCommit(r, id)}`);
      return true;
    }
  }
  if (r.head.kind === "branch" && r.head.name === name) {
    o.out(`Already on '${name}'`);
    return false;
  }
  if (!r.branches[name]) {
    if (r.tracking[name]) {
      if (!checkoutTo(r, r.tracking[name], { kind: "branch", name }, verb, o)) return false;
      r.branches[name] = r.tracking[name];
      r.upstream[name] = name;
      o.out(`branch '${name}' set up to track 'origin/${name}'.\nSwitched to a new branch '${name}'`);
      o.note(`Git made a local branch ${name} from origin/${name}, because only the remote one existed.`);
      return true;
    }
    if (verb === "switch" && resolve(r, name)) {
      o.err(`fatal: a branch is expected, got commit '${name}'\nhint: If you want to detach HEAD at the commit, try again with the --detach option.`);
      return false;
    }
    o.err(`fatal: invalid reference: ${name}`);
    return false;
  }
  if (!checkoutTo(r, r.branches[name], { kind: "branch", name }, verb, o)) return false;
  o.out(`Switched to branch '${name}'`);
  o.note(`HEAD now points to ${name}. The working directory and staging area now match its latest commit ${short(r.branches[name])}.`);
  return true;
}

function createAndSwitch(r: Repo, name: string, start: string | undefined, force: boolean, verb: string, o: Out): boolean {
  if (!validName(name)) {
    o.err(`fatal: '${name}' is not a valid branch name`);
    return false;
  }
  if (r.branches[name] && !force) {
    o.err(`fatal: a branch named '${name}' already exists`);
    return false;
  }
  const at = start ? resolve(r, start) : headId(r);
  if (!at) {
    o.err(`fatal: invalid reference: ${start}`);
    return false;
  }
  if (!checkoutTo(r, at, { kind: "branch", name }, verb, o)) return false;
  r.branches[name] = at;
  if (start?.startsWith("origin/")) r.upstream[name] = start.slice(7);
  o.out(`Switched to a new branch '${name}'`);
  o.note(`Created ${name} at ${short(at)} and moved HEAD to it. Your next commit will move ${name}, not the branch you were on.`);
  return true;
}

function checkout(r: Repo, args: string[], o: Out): boolean {
  const dash = args.indexOf("--");
  if (dash >= 0) return restore(r, args.slice(dash + 1), o);
  const b = args.findIndex((a) => a === "-b" || a === "-B");
  if (b >= 0) {
    const [name, start] = args.filter((a, i) => i !== b && !a.startsWith("-"));
    if (!name) {
      o.err("error: switch `b' requires a value");
      return false;
    }
    return createAndSwitch(r, name, start, args[b] === "-B", "checkout", o);
  }
  const [target] = args.filter((a) => !a.startsWith("-") || a === "-");
  if (!target) {
    o.err("usage: git checkout <branch> | -b <new-branch> | -- <file>");
    return false;
  }
  if (r.branches[target] || target === "-" || (r.tracking[target] && !resolve(r, target)))
    return switchToBranch(r, target, "checkout", o);
  const id = resolve(r, target);
  if (id) {
    if (!checkoutTo(r, id, { kind: "detached", id }, "checkout", o)) return false;
    o.out(
      `Note: switching to '${target}'.\n\nYou are in 'detached HEAD' state. You can look around, make experimental\nchanges and commit them, and you can discard any commits you make in this\nstate without impacting any branches by switching back to a branch.\n\nHEAD is now at ${describeCommit(r, id)}`,
    );
    o.note("To keep commits made here, create a branch: git switch -c <name>.");
    return true;
  }
  if (target in r.work || target in r.index) return restore(r, [target], o);
  o.err(`error: pathspec '${target}' did not match any file(s) known to git`);
  return false;
}

// ───────────────────────────── merge ─────────────────────────────

function mergeLabel(r: Repo, spec: string, id: string) {
  const into = r.head.kind === "branch" && r.head.name !== "main" ? ` into ${r.head.name}` : "";
  if (r.branches[spec]) return `Merge branch '${spec}'${into}`;
  if (spec.startsWith("origin/") && r.tracking[spec.slice(7)]) return `Merge remote-tracking branch '${spec}'${into}`;
  if (r.tags[spec]) return `Merge tag '${spec}'${into}`;
  return `Merge commit '${short(id)}'${into}`;
}

function merge(r: Repo, args: string[], o: Out): boolean {
  if (args.includes("--abort")) {
    if (!r.merging) {
      o.err("fatal: There is no merge to abort (MERGE_HEAD missing).");
      return false;
    }
    r.index = { ...headTree(r) };
    r.work = { ...headTree(r), ...untrackedOnly(r) };
    r.merging = null;
    o.note("Merge aborted. Everything is back to how it was before git merge.");
    return true;
  }
  if (args.includes("--continue")) return commit(r, [], o);
  let message: string | null = null;
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "-m") message = args[++i] ?? null;
    else rest.push(args[i]);
  }
  const noff = rest.includes("--no-ff");
  const ffOnly = rest.includes("--ff-only");
  const squash = rest.includes("--squash");
  const [spec] = rest.filter((a) => !a.startsWith("-"));
  if (!spec) {
    o.err("fatal: No remote for the current branch.\nhint: Name what to merge, for example: git merge feature");
    return false;
  }
  return mergeRef(r, spec, { noff, ffOnly, squash, message }, o);
}

function untrackedOnly(r: Repo): Tree {
  const t: Tree = {};
  for (const p of trackedChanges(r).untracked) t[p] = r.work[p];
  return t;
}

function mergeRef(
  r: Repo,
  spec: string,
  opt: { noff?: boolean; ffOnly?: boolean; squash?: boolean; message?: string | null },
  o: Out,
): boolean {
  if (!needNoOperation(r, o)) return false;
  const theirs = resolve(r, spec);
  if (!theirs) {
    o.err(`merge: ${spec} - not something we can merge`);
    return false;
  }
  const ours = headId(r);
  if (isAncestor(r, theirs, ours)) {
    o.out("Already up to date.");
    return false;
  }
  if (isDirty(r)) {
    const cur = headTree(r);
    const touched = paths(cur, r.commits[theirs].tree).filter((p) => cur[p] !== r.commits[theirs].tree[p]);
    const { staged, unstaged } = trackedChanges(r);
    const clash = [...new Set([...staged, ...unstaged])].filter((p) => touched.includes(p));
    if (clash.length || staged.length) {
      o.err(
        `error: Your local changes to the following files would be overwritten by merge:\n${(clash.length ? clash : staged).map((p) => `\t${p}`).join("\n")}\nPlease commit your changes or stash them before you merge.\nAborting`,
      );
      return false;
    }
  }
  const ff = isAncestor(r, ours, theirs);
  if (ff && !opt.noff && !opt.squash) {
    const keep = changesOverlay(r);
    r.reflog.unshift({ id: theirs, message: `merge ${spec}: Fast-forward` });
    if (r.head.kind === "branch") r.branches[r.head.name] = theirs;
    else r.head = { kind: "detached", id: theirs };
    r.index = { ...r.commits[theirs].tree };
    r.work = { ...r.commits[theirs].tree, ...keep };
    o.out(`Updating ${short(ours)}..${short(theirs)}\nFast-forward`);
    o.note(`Fast-forward: ${headLabel(r)} had no new commits of its own, so Git just moved the label forward to ${short(theirs)}. No merge commit was needed.`);
    return true;
  }
  if (opt.ffOnly) {
    o.err("fatal: Not possible to fast-forward, aborting.");
    return false;
  }
  const base = mergeBase(r, ours, theirs);
  const m = merge3(base ? r.commits[base].tree : {}, headTree(r), r.commits[theirs].tree);
  const keep = changesOverlay(r);
  const label = opt.message ?? (opt.squash ? `Squashed commit of '${spec}'` : mergeLabel(r, spec, theirs));
  for (const p of paths(r.commits[theirs].tree)) if (m.conflicts.includes(p)) o.out(`Auto-merging ${p}`);
  if (m.conflicts.length) {
    r.index = m.tree;
    r.work = { ...m.work, ...keep };
    r.merging = { theirs: opt.squash ? null : theirs, label, conflicts: [...m.conflicts] };
    for (const p of m.conflicts) o.out(`CONFLICT (content): Merge conflict in ${p}`);
    o.err("Automatic merge failed; fix conflicts and then commit the result.");
    o.note(`Both sides changed ${m.conflicts.join(", ")}. Fix it with edit <file>, then git add <file> and git commit. Or run git merge --abort.`);
    return true;
  }
  if (opt.squash) {
    r.index = m.tree;
    r.work = { ...m.work, ...keep };
    o.out("Squash commit -- not updating HEAD\nAutomatic merge went well; stopped before committing as requested");
    o.note("--squash staged all the branch's changes as one change. Commit it yourself; the new commit will have one parent.");
    return true;
  }
  const c = newCommit(r, [ours, theirs], label, m.tree);
  moveHead(r, c.id, `merge ${spec}: Merge made by the 'ort' strategy.`);
  r.index = { ...c.tree };
  r.work = { ...c.tree, ...keep };
  o.out(`Merge made by the 'ort' strategy.`);
  o.note(`Created merge commit ${short(c.id)} with two parents: ${short(ours)} (${headLabel(r)}) and ${short(theirs)} (${spec}).`);
  return true;
}

/** Untracked files plus unstaged edits that a ref update must not lose. */
function changesOverlay(r: Repo): Tree {
  const t: Tree = untrackedOnly(r);
  for (const p of trackedChanges(r).unstaged) if (p in r.work) t[p] = r.work[p];
  return t;
}

// ───────────────────────────── rebase / cherry-pick / revert ─────────────────────────────

function rebase(r: Repo, args: string[], o: Out): boolean {
  if (args.includes("--abort") || args.includes("--continue") || args.includes("--skip")) {
    return sequencerControl(r, "rebase", args, o);
  }
  if (args.includes("-i") || args.includes("--interactive")) {
    o.err("Interactive rebase opens an editor to reorder, squash or drop commits. This sandbox doesn't support it; see the cheat sheet.");
    return false;
  }
  if (!needNoOperation(r, o)) return false;
  const [spec] = args.filter((a) => !a.startsWith("-"));
  let upstream: string | null;
  if (!spec) {
    const up = r.head.kind === "branch" ? r.upstream[r.head.name] : undefined;
    if (!up || !r.tracking[up]) {
      o.err("There is no tracking information for the current branch.\nPlease specify which branch you want to rebase against.");
      return false;
    }
    upstream = r.tracking[up];
  } else upstream = resolve(r, spec);
  if (!upstream) {
    o.err(`fatal: invalid upstream '${spec}'`);
    return false;
  }
  if (isDirty(r)) {
    o.err("error: cannot rebase: You have unstaged changes.\nerror: Please commit or stash them.");
    return false;
  }
  const ours = headId(r);
  const branchName = r.head.kind === "branch" ? r.head.name : null;
  if (isAncestor(r, upstream, ours)) {
    o.out(`Current branch ${branchName ?? "HEAD"} is up to date.`);
    return false;
  }
  const exclude = ancestors(r, upstream);
  const todo = [...ancestors(r, ours)]
    .filter((c) => !exclude.has(c) && r.commits[c].parents.length < 2)
    .sort((a, b) => r.commits[a].seq - r.commits[b].seq);
  r.seq = {
    kind: "rebase",
    todo,
    current: null,
    origHead: r.head,
    origId: ours,
    branch: branchName,
    onto: upstream,
    mainline: 1,
    conflicts: [],
    total: todo.length,
  };
  const keep = untrackedOnly(r);
  r.head = { kind: "detached", id: upstream };
  r.index = { ...r.commits[upstream].tree };
  r.work = { ...r.commits[upstream].tree, ...keep };
  r.reflog.unshift({ id: upstream, message: `rebase (start): checkout ${spec ?? "upstream"}` });
  return advance(r, o);
}

function sequenceCmd(r: Repo, kind: "cherry-pick" | "revert", args: string[], o: Out): boolean {
  if (args.includes("--abort") || args.includes("--continue") || args.includes("--skip")) {
    return sequencerControl(r, kind, args, o);
  }
  if (!needNoOperation(r, o)) return false;
  let mainline = 0;
  const specs: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "-m" || args[i] === "--mainline") mainline = Number(args[++i]);
    else if (!args[i].startsWith("-")) specs.push(args[i]);
  }
  if (!specs.length) {
    o.err(`usage: git ${kind} <commit>…`);
    return false;
  }
  const ids: string[] = [];
  for (const s of specs) {
    const id = resolve(r, s);
    if (!id) {
      o.err(`fatal: bad revision '${s}'`);
      return false;
    }
    const c = r.commits[id];
    if (c.parents.length > 1 && !mainline) {
      o.err(`error: commit ${id} is a merge but no -m option was given.\nfatal: ${kind} failed`);
      return false;
    }
    if (c.parents.length === 0) {
      o.err(`error: ${kind} of the root commit is not supported in this sandbox.`);
      return false;
    }
    ids.push(id);
  }
  if (isDirty(r)) {
    o.err(`error: your local changes would be overwritten by ${kind}.\nhint: commit your changes or stash them to proceed.\nfatal: ${kind} failed`);
    return false;
  }
  r.seq = {
    kind,
    todo: ids,
    current: null,
    origHead: r.head,
    origId: headId(r),
    branch: r.head.kind === "branch" ? r.head.name : null,
    onto: null,
    mainline: mainline || 1,
    conflicts: [],
    total: ids.length,
  };
  return advance(r, o);
}

function patchFor(r: Repo, seq: Sequencer, id: string) {
  const c = r.commits[id];
  const parent = r.commits[c.parents[seq.mainline - 1] ?? c.parents[0]].tree;
  if (seq.kind === "revert")
    return { base: c.tree, theirs: parent, message: `Revert "${c.message}"` };
  return { base: parent, theirs: c.tree, message: c.message };
}

/** Apply the remaining commits of a rebase, cherry-pick or revert, stopping at the first conflict. */
function advance(r: Repo, o: Out): boolean {
  const seq = r.seq!;
  while (seq.todo.length) {
    const id = seq.todo.shift()!;
    const { base, theirs, message } = patchFor(r, seq, id);
    const cur = headTree(r);
    const m = merge3(base, cur, theirs);
    const keep = untrackedOnly(r);
    if (seq.kind === "rebase") o.out(`Rebasing (${seq.total - seq.todo.length}/${seq.total})`);
    if (m.conflicts.length) {
      seq.current = id;
      seq.conflicts = [...m.conflicts];
      r.index = m.tree;
      r.work = { ...m.work, ...keep };
      for (const p of m.conflicts) o.out(`Auto-merging ${p}\nCONFLICT (content): Merge conflict in ${p}`);
      o.err(`error: could not ${seq.kind === "revert" ? "revert" : "apply"} ${short(id)}... ${r.commits[id].message}`);
      o.note(`Fix ${m.conflicts.join(", ")} with edit, then git add and git ${seq.kind} --continue. Or git ${seq.kind} --abort.`);
      return true;
    }
    if (treesEqual(m.tree, cur)) {
      o.note(`${short(id)} changes nothing here (already applied), so it was dropped.`);
      continue;
    }
    commitStep(r, m.tree, message, keep);
    if (seq.kind !== "rebase") o.out(`[${headLabel(r)} ${short(headId(r))}] ${message}`);
  }
  return finishSequence(r, o);
}

function commitStep(r: Repo, tree: Tree, message: string, keep: Tree) {
  const seq = r.seq!;
  const c = newCommit(r, [headId(r)], message, tree);
  moveHead(r, c.id, `${seq.kind}${seq.kind === "rebase" ? " (pick)" : ""}: ${message}`);
  r.index = { ...c.tree };
  r.work = { ...c.tree, ...keep };
}

function finishSequence(r: Repo, o: Out): boolean {
  const seq = r.seq!;
  r.seq = null;
  if (seq.kind === "rebase") {
    const tip = headId(r);
    if (seq.branch) {
      r.branches[seq.branch] = tip;
      r.head = { kind: "branch", name: seq.branch };
      r.reflog.unshift({ id: tip, message: `rebase (finish): returning to refs/heads/${seq.branch}` });
      o.out(`Successfully rebased and updated refs/heads/${seq.branch}.`);
    } else o.out("Successfully rebased.");
    o.note(
      `Rebase copied ${plural(seq.total, "commit")} onto ${short(seq.onto!)}. The copies have new ids; the originals are left behind (faded).`,
    );
  } else if (seq.kind === "cherry-pick") {
    o.note("Cherry-pick copied the change of each commit onto HEAD as a new commit with a new id.");
  } else {
    o.note("Revert added a new commit that undoes the change. History is not rewritten, so it is safe on shared branches.");
  }
  return true;
}

function sequencerControl(r: Repo, kind: Sequencer["kind"], args: string[], o: Out): boolean {
  const seq = r.seq;
  if (!seq || seq.kind !== kind) {
    o.err(kind === "rebase" ? "fatal: No rebase in progress?" : `error: no ${kind} in progress`);
    return false;
  }
  const keep = untrackedOnly(r);
  if (args.includes("--abort")) {
    r.seq = null;
    r.head = seq.origHead;
    if (seq.origHead.kind === "branch") r.branches[seq.origHead.name] = seq.origId;
    r.index = { ...r.commits[seq.origId].tree };
    r.work = { ...r.commits[seq.origId].tree, ...keep };
    r.reflog.unshift({ id: seq.origId, message: `${kind} (abort)` });
    o.note(`${kind} aborted. You are back where you started, at ${short(seq.origId)}.`);
    return true;
  }
  if (args.includes("--skip")) {
    r.index = { ...headTree(r) };
    r.work = { ...headTree(r), ...keep };
    seq.current = null;
    seq.conflicts = [];
    return advance(r, o);
  }
  if (seq.conflicts.length) {
    o.err(`error: you must resolve all conflicts first\n${seq.conflicts.map((p) => `\tboth modified: ${p}`).join("\n")}\nhint: edit the file, then git add it.`);
    return false;
  }
  if (seq.current) {
    const { message } = patchFor(r, seq, seq.current);
    if (!treesEqual(r.index, headTree(r))) {
      commitStep(r, r.index, message, keep);
      o.out(`[${headLabel(r)} ${short(headId(r))}] ${message}`);
    }
    seq.current = null;
  }
  return advance(r, o);
}

// ───────────────────────────── reset / restore / rm / mv ─────────────────────────────

function reset(r: Repo, args: string[], o: Out): boolean {
  const mode = args.includes("--hard") ? "hard" : args.includes("--soft") ? "soft" : "mixed";
  const plain = args.filter((a) => !a.startsWith("-"));
  const dash = args.indexOf("--");
  let target = "HEAD";
  let files: string[] = [];
  if (dash >= 0) {
    files = args.slice(dash + 1);
    target = plain.find((a) => args.indexOf(a) < dash) ?? "HEAD";
  } else if (plain.length) {
    if (resolve(r, plain[0])) {
      target = plain[0];
      files = plain.slice(1);
    } else files = plain;
  }
  const id = resolve(r, target);
  if (!id) {
    o.err(`fatal: ambiguous argument '${target}': unknown revision or path not in the working tree.`);
    return false;
  }
  if (files.length) {
    const src = r.commits[id].tree;
    for (const p of files) {
      if (!(p in src) && !(p in r.index)) {
        o.err(`error: pathspec '${p}' did not match any file(s) known to git`);
        return false;
      }
      setPath(r.index, p, src[p]);
    }
    o.out(`Unstaged changes after reset:\n${files.map((p) => `M\t${p}`).join("\n")}`);
    o.note("Resetting a file only unstages it. The working directory keeps your edits. git restore --staged does the same.");
    return true;
  }
  const keep = untrackedOnly(r);
  const before = headId(r);
  moveHead(r, id, `reset: moving to ${target}`);
  r.merging = null;
  r.seq = null;
  const tree = r.commits[id].tree;
  if (mode === "hard") {
    r.index = { ...tree };
    r.work = { ...tree, ...keep };
    o.out(`HEAD is now at ${describeCommit(r, id)}`);
    o.note(`--hard moved ${headLabel(r)} to ${short(id)} and overwrote the staging area and working directory. Uncommitted changes are gone; old commits stay in the reflog.`);
  } else if (mode === "mixed") {
    r.index = { ...tree };
    const { unstaged } = trackedChanges(r);
    if (unstaged.length) o.out(`Unstaged changes after reset:\n${unstaged.map((p) => `M\t${p}`).join("\n")}`);
    o.note(`--mixed (the default) moved ${headLabel(r)} to ${short(id)} and reset the staging area. Your files keep every change, unstaged.`);
  } else {
    o.note(`--soft moved only ${headLabel(r)} to ${short(id)}. The staging area still holds the old snapshot, so the undone commits' changes are staged and ready to recommit.`);
  }
  if (before !== id && !isAncestor(r, before, id)) o.note(`${short(before)} is no longer on a branch. Find it again with git reflog.`);
  return true;
}

function restore(r: Repo, args: string[], o: Out): boolean {
  let staged = false;
  let worktree = false;
  let source: string | null = null;
  const files: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--staged" || a === "-S") staged = true;
    else if (a === "--worktree" || a === "-W") worktree = true;
    else if (a === "-s" || a === "--source") source = args[++i] ?? null;
    else if (a.startsWith("--source=")) source = a.slice(9);
    else if (a !== "--") files.push(a);
  }
  if (!staged) worktree = true;
  if (!files.length) {
    o.err("fatal: you must specify path(s) to restore");
    return false;
  }
  let src: Tree;
  if (source) {
    const id = resolve(r, source);
    if (!id) {
      o.err(`fatal: could not resolve ${source}`);
      return false;
    }
    src = r.commits[id].tree;
  } else src = staged ? headTree(r) : r.index;
  const targets = files.includes(".") ? paths(src, staged ? r.index : {}, worktree ? r.index : {}) : files;
  for (const p of targets) {
    if (!(p in src) && !(p in r.index) && !(p in headTree(r))) {
      o.err(`error: pathspec '${p}' did not match any file(s) known to git`);
      return false;
    }
    if (staged) setPath(r.index, p, src[p]);
    if (worktree) setPath(r.work, p, src[p]);
  }
  if (staged && worktree) o.note(`Restored ${targets.join(", ")} in both the staging area and the working directory.`);
  else if (staged) o.note(`Unstaged ${targets.join(", ")}. The working directory still has your edits.`);
  else o.note(`Discarded the unstaged edits to ${targets.join(", ")}: the file now matches ${source ? source : "the staging area"}. This cannot be undone.`);
  return true;
}

function rm(r: Repo, args: string[], o: Out): boolean {
  const cached = args.includes("--cached");
  const files = args.filter((a) => !a.startsWith("-"));
  if (!files.length) {
    o.err("usage: git rm [--cached] <file>…");
    return false;
  }
  for (const p of files) {
    if (!(p in r.index)) {
      o.err(`fatal: pathspec '${p}' did not match any files`);
      return false;
    }
    delete r.index[p];
    if (!cached) delete r.work[p];
    o.out(`rm '${p}'`);
  }
  o.note(cached ? "Removed from Git's tracking only. The file stays on disk, now untracked (add it to .gitignore to keep it out)." : "Deleted the file and staged the deletion.");
  return true;
}

function mv(r: Repo, args: string[], o: Out): boolean {
  const [from, to] = args.filter((a) => !a.startsWith("-"));
  if (!from || !to) {
    o.err("usage: git mv <source> <destination>");
    return false;
  }
  if (!(from in r.index)) {
    o.err(`fatal: not under version control, source=${from}, destination=${to}`);
    return false;
  }
  if (to in r.work) {
    o.err(`fatal: destination exists, source=${from}, destination=${to}`);
    return false;
  }
  r.index[to] = r.index[from];
  delete r.index[from];
  r.work[to] = r.work[from] ?? r.index[to];
  delete r.work[from];
  r.versions[to] = r.versions[from] ?? 1;
  o.note(`Renamed ${from} to ${to} and staged the rename.`);
  return true;
}

// ───────────────────────────── stash ─────────────────────────────

function stash(r: Repo, args: string[], o: Out): boolean {
  const [action = "push", ...rest] = args[0]?.startsWith("-") ? ["push", ...args] : args;
  const pick = (a: string[]) => {
    const s = a.find((x) => !x.startsWith("-"));
    const m = s ? /^(?:stash@\{)?(\d+)\}?$/.exec(s) : null;
    return m ? Number(m[1]) : 0;
  };
  if (action === "list") {
    r.stash.forEach((s, i) => o.out(`stash@{${i}}: ${s.message}`));
    return false;
  }
  if (action === "push" || action === "save") {
    if (!needNoOperation(r, o)) return false;
    const withUntracked = rest.includes("-u") || rest.includes("--include-untracked");
    let message: string | null = null;
    const mi = rest.indexOf("-m");
    if (mi >= 0) message = rest[mi + 1] ?? null;
    if (action === "save") message = rest.filter((a) => !a.startsWith("-")).join(" ") || null;
    const { untracked } = trackedChanges(r);
    if (!isDirty(r) && !(withUntracked && untracked.length)) {
      o.out("No local changes to save");
      return false;
    }
    const head = headId(r);
    const work: Tree = { ...r.work };
    if (!withUntracked) for (const p of untracked) delete work[p];
    const branchName = headLabel(r);
    const msg = message ? `On ${branchName}: ${message}` : `WIP on ${branchName}: ${describeCommit(r, head)}`;
    r.stash.unshift({ message: msg, base: head, index: { ...r.index }, work });
    const keep: Tree = withUntracked ? {} : untrackedOnly(r);
    r.index = { ...headTree(r) };
    r.work = { ...headTree(r), ...keep };
    o.out(`Saved working directory and index state ${msg}`);
    o.note(`Your changes are saved in stash@{0} and the working directory is clean.${withUntracked ? "" : untracked.length ? " Untracked files stay (use -u to stash them)." : ""}`);
    return true;
  }
  if (action === "show") {
    const s = r.stash[pick(rest)];
    if (!s) {
      o.err("error: No stash entries found.");
      return false;
    }
    const base = r.commits[s.base].tree;
    for (const p of paths(base, s.work)) if (base[p] !== s.work[p]) o.out(` ${p} | ${base[p] ?? "new"} → ${s.work[p] ?? "deleted"}`);
    return false;
  }
  if (action === "drop" || action === "clear") {
    if (!r.stash.length) {
      o.err("error: No stash entries found.");
      return false;
    }
    if (action === "clear") r.stash = [];
    else {
      const n = pick(rest);
      if (!r.stash[n]) {
        o.err(`error: stash@{${n}} is not a valid reference`);
        return false;
      }
      o.out(`Dropped stash@{${n}}`);
      r.stash.splice(n, 1);
    }
    return true;
  }
  if (action === "apply" || action === "pop") {
    const n = pick(rest);
    const s = r.stash[n];
    if (!s) {
      o.err("error: No stash entries found.");
      return false;
    }
    if (!needNoOperation(r, o)) return false;
    const base = r.commits[s.base].tree;
    const changed = paths(base, s.work, s.index).filter((p) => base[p] !== s.work[p] || base[p] !== s.index[p]);
    const { staged, unstaged } = trackedChanges(r);
    const clash = changed.filter((p) => staged.includes(p) || unstaged.includes(p));
    if (clash.length) {
      o.err(`error: Your local changes to the following files would be overwritten by merge:\n${clash.map((p) => `\t${p}`).join("\n")}\nPlease commit your changes or stash them before you merge.\nAborting`);
      return false;
    }
    const cur = headTree(r);
    const conflicts: string[] = [];
    for (const p of changed) {
      const want = s.work[p];
      if (cur[p] === base[p] || cur[p] === want) {
        setPath(r.work, p, want);
        if (!(p in base) && want !== undefined) r.index[p] = want;
      } else {
        conflicts.push(p);
        r.work[p] = `${CONFLICT}${cur[p] ?? "deleted"}|${want ?? "deleted"}`;
      }
    }
    if (conflicts.length) {
      for (const p of conflicts) o.out(`CONFLICT (content): Merge conflict in ${p}`);
      o.out("The stash entry is kept in case you need it again.");
      o.note("Fix the conflict with edit, then git add. The stash was not dropped.");
      return true;
    }
    if (action === "pop") {
      r.stash.splice(n, 1);
      o.out(`Dropped refs/stash@{${n}}`);
      o.note("pop = apply, then drop. Your changes are back in the working directory.");
    } else o.note("apply put the changes back and kept the stash entry. git stash drop removes it.");
    return true;
  }
  o.err(`error: unknown subcommand: ${action}`);
  return false;
}

// ───────────────────────────── tags ─────────────────────────────

function tag(r: Repo, args: string[], o: Out): boolean {
  if (args.includes("-d") || args.includes("--delete")) {
    const names = args.filter((a) => !a.startsWith("-"));
    for (const n of names) {
      if (!r.tags[n]) {
        o.err(`error: tag '${n}' not found.`);
        return false;
      }
      o.out(`Deleted tag '${n}' (was ${short(r.tags[n])})`);
      delete r.tags[n];
    }
    return names.length > 0;
  }
  const plain: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "-m") i++;
    else if (!args[i].startsWith("-")) plain.push(args[i]);
  }
  if (!plain.length || args.includes("-l") || args.includes("--list")) {
    for (const t of Object.keys(r.tags).sort()) o.out(t);
    return false;
  }
  const [name, at] = plain;
  if (!validName(name)) {
    o.err(`fatal: '${name}' is not a valid tag name.`);
    return false;
  }
  if (r.tags[name] && !args.includes("-f")) {
    o.err(`fatal: tag '${name}' already exists`);
    return false;
  }
  const id = at ? resolve(r, at) : headId(r);
  if (!id) {
    o.err(`fatal: Failed to resolve '${at}' as a valid ref.`);
    return false;
  }
  r.tags[name] = id;
  o.note(`Tagged ${short(id)} as ${name}. Unlike a branch, a tag never moves. Push it with git push origin ${name}.`);
  return true;
}

// ───────────────────────────── history views ─────────────────────────────

function decorations(r: Repo, id: string): string {
  const d: string[] = [];
  for (const [n, c] of Object.entries(r.branches)) {
    if (c !== id) continue;
    d.push(r.head.kind === "branch" && r.head.name === n ? `HEAD -> ${n}` : n);
  }
  if (r.head.kind === "detached" && r.head.id === id) d.unshift("HEAD");
  for (const [n, c] of Object.entries(r.tracking)) if (c === id) d.push(`origin/${n}`);
  for (const [n, c] of Object.entries(r.tags)) if (c === id) d.push(`tag: ${n}`);
  return d.length ? ` (${d.join(", ")})` : "";
}

function log(r: Repo, args: string[], o: Out): boolean {
  let limit = Infinity;
  const specs: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "-n") limit = Number(args[++i]);
    else if (/^-\d+$/.test(a)) limit = Number(a.slice(1));
    else if (!a.startsWith("-")) specs.push(a);
  }
  const starts = args.includes("--all")
    ? [headId(r), ...Object.values(r.branches), ...Object.values(r.tracking), ...Object.values(r.tags)]
    : specs.length
      ? specs.map((s) => resolve(r, s))
      : [headId(r)];
  if (starts.some((s) => !s)) {
    o.err(`fatal: bad revision '${specs.find((s) => !resolve(r, s))}'`);
    return false;
  }
  const all = new Set<string>();
  for (const s of starts) for (const c of ancestors(r, s!)) all.add(c);
  const list = [...all].sort((a, b) => r.commits[b].seq - r.commits[a].seq).slice(0, limit);
  for (const id of list) o.out(`${short(id)}${decorations(r, id)} ${r.commits[id].message}`);
  if (args.includes("--graph")) o.note("The graph is drawn above, so this sandbox prints the list only.");
  return false;
}

function reflog(r: Repo, o: Out): boolean {
  r.reflog.slice(0, 20).forEach((e, i) => o.out(`${short(e.id)} HEAD@{${i}}: ${e.message}`));
  o.note("The reflog lists where HEAD has been. Use HEAD@{n} to get back to any of these, for example git reset --hard HEAD@{1}.");
  return false;
}

function show(r: Repo, args: string[], o: Out): boolean {
  const spec = args.find((a) => !a.startsWith("-")) ?? "HEAD";
  const id = resolve(r, spec);
  if (!id) {
    o.err(`fatal: ambiguous argument '${spec}': unknown revision or path not in the working tree.`);
    return false;
  }
  const c = r.commits[id];
  o.out(`commit ${id}${decorations(r, id)}`);
  if (c.parents.length > 1) o.out(`Merge: ${c.parents.map(short).join(" ")}`);
  o.out(`Author: ${c.by === "you" ? "You" : c.by === "teammate" ? "Teammate" : "GitHub"}\n\n    ${c.message}\n`);
  const base = c.parents[0] ? r.commits[c.parents[0]].tree : {};
  for (const p of paths(base, c.tree)) if (base[p] !== c.tree[p]) o.out(` ${p} | ${base[p] ?? "new"} → ${c.tree[p] ?? "deleted"}`);
  return false;
}

function diff(r: Repo, args: string[], o: Out): boolean {
  const specs = args.filter((a) => !a.startsWith("-"));
  let a: Tree;
  let b: Tree;
  if (args.includes("--staged") || args.includes("--cached")) {
    a = specs[0] ? (r.commits[resolve(r, specs[0]) ?? ""]?.tree ?? {}) : headTree(r);
    b = r.index;
  } else if (specs.length === 2 || (specs.length === 1 && specs[0].includes(".."))) {
    const [x, y] = specs.length === 2 ? specs : specs[0].split(/\.{2,3}/);
    const ix = resolve(r, x || "HEAD");
    const iy = resolve(r, y || "HEAD");
    if (!ix || !iy) {
      o.err("fatal: bad revision");
      return false;
    }
    a = r.commits[ix].tree;
    b = r.commits[iy].tree;
  } else if (specs.length === 1) {
    const ix = resolve(r, specs[0]);
    if (!ix) {
      o.err(`fatal: bad revision '${specs[0]}'`);
      return false;
    }
    a = r.commits[ix].tree;
    b = r.work;
  } else {
    a = r.index;
    b = r.work;
  }
  const changed = paths(a, b).filter((p) => a[p] !== b[p] && (p in a || !(b === r.work && !(p in r.index))));
  if (!changed.length) o.note("No differences.");
  for (const p of changed) o.out(` ${p} | ${a[p] ?? "new"} → ${b[p] ?? "deleted"}`);
  return false;
}

// ───────────────────────────── remote ─────────────────────────────

function markKnown(target: Record<string, true>, r: Repo, id: string) {
  for (const c of ancestors(r, id)) target[c] = true;
}

function push(r: Repo, args: string[], o: Out): boolean {
  const setUp = args.includes("-u") || args.includes("--set-upstream");
  const force = args.includes("-f") || args.includes("--force");
  const lease = args.includes("--force-with-lease");
  const del = args.includes("-d") || args.includes("--delete");
  const plain = args.filter((a) => !a.startsWith("-"));
  if (plain[0] && plain[0] !== "origin") {
    o.err(`fatal: '${plain[0]}' does not appear to be a git repository\nfatal: Could not read from remote repository.`);
    return false;
  }
  const specs = plain.slice(1);
  o.out(`To github.com:you/project.git`);
  if (del) {
    for (const b of specs) {
      if (!r.remote.branches[b]) {
        o.err(`error: unable to delete '${b}': remote ref does not exist`);
        return false;
      }
      delete r.remote.branches[b];
      delete r.tracking[b];
      o.out(` - [deleted]         ${b}`);
    }
    o.note("Deleted the branch on GitHub. Local branches are not affected.");
    return true;
  }
  if (args.includes("--tags")) {
    for (const [t, id] of Object.entries(r.tags)) {
      if (r.remote.tags[t] === id) continue;
      markKnown(r.remote.known, r, id);
      r.remote.tags[t] = id;
      o.out(` * [new tag]         ${t} -> ${t}`);
    }
    return true;
  }
  let src: string;
  let dst: string;
  if (specs.length) {
    [src, dst] = specs[0].includes(":") ? specs[0].split(":") : [specs[0], specs[0]];
    if (src === "HEAD") src = headLabel(r);
  } else {
    if (r.head.kind !== "branch") {
      o.lines.pop();
      o.err("fatal: You are not currently on a branch.\nTo push the history leading to the current (detached HEAD)\nstate now, use\n\n    git push origin HEAD:<name-of-remote-branch>");
      return false;
    }
    src = r.head.name;
    const up = r.upstream[src];
    if (!up && !setUp) {
      o.lines.pop();
      o.err(`fatal: The current branch ${src} has no upstream branch.\nTo push the current branch and set the remote as upstream, use\n\n    git push --set-upstream origin ${src}\n`);
      return false;
    }
    dst = up ?? src;
  }
  if (r.tags[src] && !r.branches[src]) {
    markKnown(r.remote.known, r, r.tags[src]);
    r.remote.tags[src] = r.tags[src];
    o.out(` * [new tag]         ${src} -> ${src}`);
    return true;
  }
  const local = resolve(r, src);
  if (!local) {
    o.lines.pop();
    o.err(`error: src refspec ${src} does not match any\nerror: failed to push some refs to 'github.com:you/project.git'`);
    return false;
  }
  const remoteTip = r.remote.branches[dst];
  if (remoteTip === local) {
    o.lines.pop();
    o.out("Everything up-to-date");
    if (setUp && r.branches[src]) r.upstream[src] = dst;
    return setUp;
  }
  let forced = false;
  if (remoteTip && !isAncestor(r, remoteTip, local)) {
    if (lease && r.tracking[dst] !== remoteTip) {
      o.err(` ! [rejected]        ${src} -> ${dst} (stale info)\nerror: failed to push some refs to 'github.com:you/project.git'`);
      o.note("--force-with-lease refused: GitHub has commits you have not fetched. A plain --force would have deleted them.");
      return false;
    }
    if (!force && !lease) {
      const fetchFirst = !r.known[remoteTip];
      o.err(
        ` ! [rejected]        ${src} -> ${dst} (${fetchFirst ? "fetch first" : "non-fast-forward"})\nerror: failed to push some refs to 'github.com:you/project.git'\nhint: Updates were rejected because ${fetchFirst ? "the remote contains work that you do not\nhint: have locally" : "the tip of your current branch is behind\nhint: its remote counterpart"}. Integrate the remote changes (e.g.\nhint: 'git pull ...') before pushing again.`,
      );
      return false;
    }
    forced = true;
  }
  markKnown(r.remote.known, r, local);
  r.remote.branches[dst] = local;
  r.tracking[dst] = local;
  if (!remoteTip) o.out(` * [new branch]      ${src} -> ${dst}`);
  else o.out(` ${forced ? "+" : " "} ${short(remoteTip)}${forced ? "..." : ".."}${short(local)}  ${src} -> ${dst}${forced ? " (forced update)" : ""}`);
  if (setUp && r.branches[src]) {
    r.upstream[src] = dst;
    o.out(`branch '${src}' set up to track 'origin/${dst}'.`);
  }
  o.note(
    forced
      ? `Force push replaced origin/${dst}. Commits only GitHub had are gone from the branch. Never force-push a shared branch.`
      : `GitHub's ${dst} now points to ${short(local)}, and so does your origin/${dst}.`,
  );
  return true;
}

function fetch(r: Repo, args: string[], o: Out, quietNote = false): boolean {
  const prune = args.includes("--prune") || args.includes("-p");
  const lines: string[] = [];
  for (const [b, id] of Object.entries(r.remote.branches)) {
    const old = r.tracking[b];
    if (old === id) continue;
    markKnown(r.known, r, id);
    r.tracking[b] = id;
    if (!old) lines.push(` * [new branch]      ${b}       -> origin/${b}`);
    else if (isAncestor(r, old, id)) lines.push(`   ${short(old)}..${short(id)}  ${b}       -> origin/${b}`);
    else lines.push(` + ${short(old)}...${short(id)} ${b}       -> origin/${b}  (forced update)`);
  }
  for (const [t, id] of Object.entries(r.remote.tags)) {
    if (r.tags[t]) continue;
    markKnown(r.known, r, id);
    r.tags[t] = id;
    lines.push(` * [new tag]         ${t}         -> ${t}`);
  }
  if (prune) {
    for (const b of Object.keys(r.tracking)) {
      if (r.remote.branches[b]) continue;
      delete r.tracking[b];
      lines.push(` - [deleted]         (none)     -> origin/${b}`);
    }
  }
  if (lines.length) o.out(`From github.com:you/project\n${lines.join("\n")}`);
  if (!quietNote)
    o.note(
      lines.length
        ? "fetch downloaded new commits and moved your origin/* labels. Your own branches did not move."
        : "Nothing new on GitHub.",
    );
  return true;
}

function pull(r: Repo, args: string[], o: Out): boolean {
  if (!needNoOperation(r, o)) return false;
  if (r.head.kind !== "branch") {
    o.err("You are not currently on a branch.\nPlease specify which branch you want to merge with.");
    return false;
  }
  const plain = args.filter((a) => !a.startsWith("-"));
  const branchName = plain[1] ?? r.upstream[r.head.name];
  if (!branchName) {
    o.err(`There is no tracking information for the current branch.\nPlease specify which branch you want to merge with.\n\n    git branch --set-upstream-to=origin/<branch> ${r.head.name}`);
    return false;
  }
  fetch(r, [], o, true);
  const theirs = r.tracking[branchName];
  if (!theirs) {
    o.err(`fatal: couldn't find remote ref ${branchName}`);
    return false;
  }
  const ours = headId(r);
  const wantRebase = args.includes("--rebase") || args.includes("-r") || (r.config["pull.rebase"] === "true" && !args.includes("--no-rebase"));
  const wantMerge = args.includes("--no-rebase") || r.config["pull.rebase"] === "false";
  const ffOnly = args.includes("--ff-only") || r.config["pull.ff"] === "only";
  if (isAncestor(r, theirs, ours)) {
    o.out("Already up to date.");
    return true;
  }
  const diverged = !isAncestor(r, ours, theirs);
  if (diverged && ffOnly) {
    o.err("fatal: Not possible to fast-forward, aborting.");
    return true;
  }
  if (diverged && !wantRebase && !wantMerge) {
    o.err(
      "hint: You have divergent branches and need to specify how to reconcile them.\nhint:   git config pull.rebase false  # merge\nhint:   git config pull.rebase true   # rebase\nhint:   git config pull.ff only       # fast-forward only\nfatal: Need to specify how to reconcile divergent branches.",
    );
    o.note("Your branch and GitHub's both have new commits. Choose: git pull --no-rebase (merge) or git pull --rebase.");
    return true;
  }
  if (wantRebase && diverged) return rebase(r, [`origin/${branchName}`], o);
  const done = mergeRef(r, `origin/${branchName}`, {}, o);
  if (done) o.note("pull = fetch + merge (or rebase). Your branch now includes GitHub's commits.");
  return true;
}

function remote(r: Repo, args: string[], o: Out): boolean {
  if (args.includes("-v")) o.out(`origin\t${r.remote.url} (fetch)\norigin\t${r.remote.url} (push)`);
  else if (args.length === 0) o.out("origin");
  else o.note("This sandbox has one remote, origin (GitHub). Adding or renaming remotes is in the cheat sheet.");
  return false;
}

function config(r: Repo, args: string[], o: Out): boolean {
  const plain = args.filter((a) => !a.startsWith("--"));
  const [key, value] = plain[0] === "set" ? plain.slice(1) : plain;
  if (!key) {
    o.err("usage: git config <key> [<value>]");
    return false;
  }
  if (value === undefined) {
    if (key === "user.name") o.out("You");
    else if (r.config[key] !== undefined) o.out(r.config[key]);
    return false;
  }
  if (!["pull.rebase", "pull.ff", "user.name", "user.email", "init.defaultBranch", "core.editor"].includes(key)) {
    o.err(`This sandbox only stores pull.rebase and pull.ff. '${key}' is explained in the cheat sheet.`);
    return false;
  }
  r.config[key] = value;
  o.note(`Set ${key} = ${value}${args.includes("--global") ? " for all your repositories" : " for this repository"}.`);
  return true;
}

// ───────────────────────────── simulated others ─────────────────────────────

function teammate(r: Repo, sub: string | undefined, args: string[], o: Out): boolean {
  if (sub !== "push") {
    o.err("usage: teammate push [file]   (a teammate pushes one commit to main on GitHub)");
    return false;
  }
  const file = args[0] ?? "notes.md";
  const parent = r.remote.branches.main;
  if (!parent) {
    o.err("GitHub has no main branch.");
    return false;
  }
  const n = (r.versions[file] ?? 0) + 1;
  r.versions[file] = n;
  const tree = { ...r.commits[parent].tree, [file]: `v${n}` };
  const c = newCommit(r, [parent], `Teammate updates ${file}`, tree, "teammate");
  r.remote.known[c.id] = true;
  r.remote.branches.main = c.id;
  o.out(`A teammate pushed ${short(c.id)} "Teammate updates ${file}" to main on GitHub.`);
  o.note("You can't see it in your repository yet. git fetch downloads it; git pull downloads and merges it.");
  return true;
}

function gh(r: Repo, sub: string | undefined, args: string[], o: Out): boolean {
  const [action, ...rest] = args;
  if (sub === "repo") {
    o.out(r.remote.url.replace(/\.git$/, ""));
    return false;
  }
  if (sub !== "pr") {
    o.err("This sandbox simulates gh pr create, gh pr list and gh pr merge.");
    return false;
  }
  if (action === "list") {
    const open = Object.entries(r.remote.prs);
    if (!open.length) o.out("no open pull requests in you/project");
    for (const [b, n] of open) o.out(`#${n}\t${r.commits[r.remote.branches[b]]?.message ?? b}\t${b}\tOPEN`);
    return false;
  }
  if (action === "create") {
    if (r.head.kind !== "branch") {
      o.err("could not determine the current branch: not on any branch");
      return false;
    }
    const b = r.head.name;
    if (b === "main") {
      o.err("must be on a branch named differently than \"main\"");
      return false;
    }
    if (!r.remote.branches[b]) {
      o.err(`aborted: you must first push the current branch to a remote, or use the --head flag\nhint: git push -u origin ${b}`);
      return false;
    }
    if (r.remote.prs[b]) {
      o.err(`a pull request for branch "${b}" into branch "main" already exists`);
      return false;
    }
    r.remote.prs[b] = r.remote.nextPr++;
    o.out(`https://github.com/you/project/pull/${r.remote.prs[b]}`);
    o.note(`Opened pull request #${r.remote.prs[b]}: ${b} → main. Teammates review it on GitHub; gh pr merge merges it there.`);
    return true;
  }
  if (action === "merge") {
    const target = rest.find((a) => !a.startsWith("-"));
    const b = target
      ? (Object.entries(r.remote.prs).find(([name, n]) => name === target || `${n}` === target.replace("#", ""))?.[0] ?? target)
      : r.head.kind === "branch"
        ? r.head.name
        : "";
    const n = r.remote.prs[b];
    if (!n) {
      o.err(`no pull requests found for branch "${b}"`);
      return false;
    }
    const tip = r.remote.branches[b];
    const main = r.remote.branches.main;
    const base = mergeBase(r, main, tip);
    const m = merge3(base ? r.commits[base].tree : {}, r.commits[main].tree, r.commits[tip].tree);
    if (m.conflicts.length) {
      o.err(`X Pull request #${n} is not mergeable: the merge commit cannot be cleanly created.`);
      o.note(`Conflict in ${m.conflicts.join(", ")}. Update your branch: git pull origin main (or rebase on origin/main), fix, push, then merge.`);
      return false;
    }
    const how = rest.includes("--squash") || rest.includes("-s") ? "squash" : rest.includes("--rebase") || rest.includes("-r") ? "rebase" : "merge";
    let newTip: string;
    if (how === "merge") {
      newTip = newCommit(r, [main, tip], `Merge pull request #${n} from you/${b}`, m.tree, "github").id;
    } else if (how === "squash") {
      newTip = newCommit(r, [main], `${r.commits[tip].message} (#${n})`, m.tree, "github").id;
    } else {
      const exclude = ancestors(r, main);
      const todo = [...ancestors(r, tip)]
        .filter((c) => !exclude.has(c) && r.commits[c].parents.length < 2)
        .sort((x, y) => r.commits[x].seq - r.commits[y].seq);
      newTip = main;
      for (const id of todo) {
        const c = r.commits[id];
        const mm = merge3(r.commits[c.parents[0]].tree, r.commits[newTip].tree, c.tree);
        newTip = newCommit(r, [newTip], c.message, mm.tree, "github").id;
      }
    }
    markKnown(r.remote.known, r, newTip);
    r.remote.branches.main = newTip;
    delete r.remote.prs[b];
    o.out(`✓ ${how === "merge" ? "Merged" : how === "squash" ? "Squashed and merged" : "Rebased and merged"} pull request #${n}`);
    o.note(
      `GitHub's main moved to ${short(newTip)}. Your local main and origin/main don't know yet: run git switch main and git pull.${how !== "merge" ? ` ${how === "squash" ? "Squash" : "Rebase"} merges create new commits, so your local ${b} will not look merged; delete it with git branch -D ${b}.` : ""}`,
    );
    return true;
  }
  o.err("usage: gh pr create | gh pr list | gh pr merge [branch] [--merge|--squash|--rebase]");
  return false;
}
