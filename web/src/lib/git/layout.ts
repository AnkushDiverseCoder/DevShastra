import { ancestors, headId, type Commit, type Repo } from "./engine";

export type RefKind = "head" | "branch" | "current" | "remote" | "tag";

export interface RefLabel {
  name: string;
  kind: RefKind;
}

export interface GraphNode {
  id: string;
  x: number;
  y: number;
  lane: number;
  faded: boolean;
  isHead: boolean;
  by: Commit["by"];
  message: string;
  merge: boolean;
  refs: RefLabel[];
}

export interface GraphEdge {
  key: string;
  d: string;
  faded: boolean;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  width: number;
  height: number;
}

interface View {
  commits: Record<string, Commit>;
  known: Record<string, true>;
  refs: { id: string; label: RefLabel }[];
  head: string | null;
  spine: string | undefined;
}

export const COL_W = 78;
const PAD_X = 40;
const PAD_TOP = 34;
const LABEL_H = 17;

export function localView(r: Repo): View {
  const refs: View["refs"] = [];
  if (r.head.kind === "detached") refs.push({ id: r.head.id, label: { name: "HEAD", kind: "head" } });
  for (const [name, id] of Object.entries(r.branches).sort()) {
    const current = r.head.kind === "branch" && r.head.name === name;
    refs.push({ id, label: { name: current ? `HEAD → ${name}` : name, kind: current ? "current" : "branch" } });
  }
  for (const [name, id] of Object.entries(r.tracking).sort()) refs.push({ id, label: { name: `origin/${name}`, kind: "remote" } });
  for (const [name, id] of Object.entries(r.tags).sort()) refs.push({ id, label: { name, kind: "tag" } });
  return { commits: r.commits, known: r.known, refs, head: headId(r), spine: r.branches.main ?? r.tracking.main };
}

export function remoteView(r: Repo): View {
  const refs: View["refs"] = [];
  for (const [name, id] of Object.entries(r.remote.branches).sort()) refs.push({ id, label: { name, kind: "branch" } });
  for (const [name, id] of Object.entries(r.remote.tags).sort()) refs.push({ id, label: { name, kind: "tag" } });
  return { commits: r.commits, known: r.remote.known, refs, head: null, spine: r.remote.branches.main };
}

export function layout(v: View): Graph {
  const fake = { commits: v.commits } as Repo;
  const ids = Object.keys(v.known).sort((a, b) => v.commits[a].seq - v.commits[b].seq);
  const col = new Map(ids.map((id, i) => [id, i]));

  const reachable = new Set<string>();
  for (const tip of [...v.refs.map((r) => r.id), ...(v.head ? [v.head] : [])]) for (const c of ancestors(fake, tip)) reachable.add(c);

  const lane = new Map<string, number>();
  const occupied: [number, number][][] = [];
  const place = (tip: string | undefined) => {
    const chain: string[] = [];
    let c: string | undefined = tip;
    while (c && v.known[c] && !lane.has(c)) {
      chain.push(c);
      c = v.commits[c].parents[0];
    }
    if (!chain.length) return;
    const start = c && lane.has(c) ? col.get(c)! : col.get(chain[chain.length - 1])!;
    const end = col.get(chain[0])!;
    let l = 0;
    while (occupied[l]?.some(([a, b]) => !(b < start || a > end))) l++;
    (occupied[l] ??= []).push([start, end]);
    for (const id of chain) lane.set(id, l);
  };
  place(v.spine);
  const tips = [...new Set(v.refs.map((r) => r.id).concat(v.head ? [v.head] : []))].sort((a, b) => col.get(a)! - col.get(b)!);
  for (const t of tips) place(t);
  for (const id of [...ids].reverse()) place(id);

  const labels = new Map<string, RefLabel[]>();
  for (const { id, label } of v.refs) if (v.known[id]) labels.set(id, [...(labels.get(id) ?? []), label]);
  const maxLabels = Math.max(1, ...[...labels.values()].map((l) => l.length));
  const laneH = 34 + LABEL_H * maxLabels + 8;
  const lanes = Math.max(1, ...[...lane.values()].map((l) => l + 1));

  const pos = (id: string) => ({ x: PAD_X + col.get(id)! * COL_W, y: PAD_TOP + lane.get(id)! * laneH });
  const nodes: GraphNode[] = ids.map((id) => {
    const c = v.commits[id];
    return {
      id,
      ...pos(id),
      lane: lane.get(id)!,
      faded: !reachable.has(id),
      isHead: v.head === id,
      by: c.by,
      message: c.message,
      merge: c.parents.length > 1,
      refs: labels.get(id) ?? [],
    };
  });

  const edges: GraphEdge[] = [];
  for (const id of ids) {
    const child = pos(id);
    v.commits[id].parents.forEach((p, i) => {
      if (!v.known[p]) return;
      const par = pos(p);
      let d: string;
      if (par.y === child.y) d = `M${par.x},${par.y} L${child.x},${child.y}`;
      else if (i === 0) {
        const bend = Math.min(child.x, par.x + COL_W);
        d = `M${par.x},${par.y} C${(par.x + bend) / 2},${par.y} ${(par.x + bend) / 2},${child.y} ${bend},${child.y} L${child.x},${child.y}`;
      } else {
        const bend = Math.max(par.x, child.x - COL_W);
        d = `M${par.x},${par.y} L${bend},${par.y} C${(bend + child.x) / 2},${par.y} ${(bend + child.x) / 2},${child.y} ${child.x},${child.y}`;
      }
      edges.push({ key: `${p}-${id}`, d, faded: !reachable.has(id) });
    });
  }

  return {
    nodes,
    edges,
    width: PAD_X * 2 + Math.max(0, ids.length - 1) * COL_W + 60,
    height: PAD_TOP + (lanes - 1) * laneH + 22 + LABEL_H * maxLabels + 6,
  };
}
