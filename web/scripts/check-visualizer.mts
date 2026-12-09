// Checks every visualizer algorithm against a plain implementation on random inputs.
// Run: node scripts/check-visualizer.mts
import { ALGORITHMS, type Input } from "../src/lib/visualizer/algorithms.ts";

const rand = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 41) - 20);
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
let failures = 0;

function expectLast(slug: string, input: Input, check: (last: ReturnType<(typeof ALGORITHMS)[number]["run"]>[number]) => boolean) {
  const algo = ALGORITHMS.find((a) => a.slug === slug)!;
  const frames = algo.run(input);
  const lines = algo.code.split("\n").length;
  if (frames.some((f) => f.line < 1 || f.line > lines)) {
    failures++;
    console.error(slug, "line out of range", input);
  }
  if (!check(frames[frames.length - 1])) {
    failures++;
    console.error(slug, "wrong result", JSON.stringify(input), JSON.stringify(frames[frames.length - 1]));
  }
}

for (let t = 0; t < 400; t++) {
  const n = 1 + Math.floor(Math.random() * 14);
  const a = rand(n);
  const s = sorted(a);
  const target = s[Math.floor(Math.random() * n)] + (Math.random() < 0.3 ? 1 : 0);
  const k = 1 + Math.floor(Math.random() * n);

  expectLast("binary-search", { array: a, target, k }, (f) => (s.includes(target) ? s[Number(f.vars.result)] === target : f.vars.result === -1));

  const hasPair = s.some((x, i) => s.some((y, j) => i < j && x + y === target));
  expectLast("two-pointers", { array: a, target, k }, (f) => (f.vars.result === "[-1, -1]") === !hasPair);

  let bestK = -Infinity;
  for (let i = 0; i + k <= n; i++) bestK = Math.max(bestK, a.slice(i, i + k).reduce((x, y) => x + y, 0));
  expectLast("sliding-window", { array: a, target, k }, (f) => f.vars.result === bestK);

  let bestSub = -Infinity;
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) bestSub = Math.max(bestSub, a.slice(i, j + 1).reduce((x, y) => x + y, 0));
  expectLast("kadane", { array: a, target, k }, (f) => f.vars.result === bestSub);

  expectLast("insertion-sort", { array: a, target, k }, (f) => JSON.stringify(f.array) === JSON.stringify(s));
  expectLast("quick-sort", { array: a, target, k }, (f) => JSON.stringify(f.array) === JSON.stringify(s));

  const nge = a.map((x, i) => a.slice(i + 1).find((y) => y > x) ?? -1);
  expectLast("monotonic-stack", { array: a, target, k }, (f) => JSON.stringify(f.row!.values) === JSON.stringify(nge));
}
for (const algo of ALGORITHMS) {
  const frames = algo.run(algo.defaults);
  console.log(`${algo.slug.padEnd(16)} ${String(frames.length).padStart(4)} steps (default input)`);
}
console.log(failures === 0 ? "All checks passed." : `${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
