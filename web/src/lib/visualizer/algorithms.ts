/**
 * DSA visualizer engine. Each algorithm records every step up front as a Frame: the array state,
 * what to highlight, the pointers, and the Java line being run. Lines are referenced by labels
 * written in the Java source as trailing `//@label` comments (stripped before display), so the
 * highlighted line can never drift from the code.
 *
 * Plain TypeScript with no imports, so it runs in the browser, on the server and in node tests.
 */

export type Mark = "dim" | "active" | "compare" | "swap" | "window" | "found" | "done" | "pivot";

export type Frame = {
  line: number;
  array: number[];
  marks: Record<number, Mark>;
  pointers: Record<string, number>;
  /** A second row under the array, e.g. the answer array. null = empty cell. */
  row?: { label: string; values: Array<number | null> };
  /** Stack contents, bottom first. */
  stack?: { label: string; values: string[] };
  vars: Record<string, string | number>;
  note: string;
};

export type Input = { array: number[]; target: number; k: number };

export type Algorithm = {
  slug: string;
  title: string;
  category: string;
  summary: string;
  time: string;
  space: string;
  code: string;
  /** Which extra inputs the form shows. */
  needs: { target?: boolean; k?: boolean; sorted?: boolean; nonEmpty?: boolean };
  defaults: Input;
  docs?: { title: string; url: string };
  topic?: string;
  run: (input: Input) => Frame[];
};

export const MAX_LENGTH = 14;
const MAX_FRAMES = 3000;

function source(raw: string) {
  const labels: Record<string, number> = {};
  const lines = raw
    .replace(/^\n/, "")
    .trimEnd()
    .split("\n")
    .map((l, i) => {
      const m = /\s*\/\/@(\w+)$/.exec(l);
      if (!m) return l;
      labels[m[1]] = i + 1;
      return l.slice(0, m.index);
    });
  const at = (label: string) => {
    const n = labels[label];
    if (!n) throw new Error(`Unknown line label ${label}`);
    return n;
  };
  return { code: lines.join("\n"), at };
}

/** Collects frames; copies the array each time so later changes do not leak into earlier frames. */
function recorder() {
  const frames: Frame[] = [];
  return {
    frames,
    push(f: Omit<Frame, "array" | "marks" | "pointers" | "vars"> & Partial<Frame> & { array: number[] }) {
      if (frames.length >= MAX_FRAMES) return;
      frames.push({
        marks: {},
        pointers: {},
        vars: {},
        ...f,
        array: [...f.array],
        row: f.row ? { label: f.row.label, values: [...f.row.values] } : undefined,
        stack: f.stack ? { label: f.stack.label, values: [...f.stack.values] } : undefined,
      });
    },
  };
}

const range = (from: number, to: number, mark: Mark, into: Record<number, Mark> = {}) => {
  for (let i = from; i <= to; i++) into[i] = mark;
  return into;
};

// ───────────────────────── Binary search ─────────────────────────

const binarySrc = source(`
int binarySearch(int[] a, int target) {
    int lo = 0, hi = a.length - 1; //@init
    while (lo <= hi) { //@loop
        int mid = lo + (hi - lo) / 2;   // no int overflow //@mid
        if (a[mid] == target) { //@eq
            return mid; //@found
        } else if (a[mid] < target) { //@less
            lo = mid + 1; //@moveLo
        } else {
            hi = mid - 1; //@moveHi
        }
    }
    return -1; //@notFound
}`);

function runBinary({ array, target }: Input): Frame[] {
  const a = [...array].sort((x, y) => x - y);
  const { at } = binarySrc;
  const r = recorder();
  let lo = 0;
  let hi = a.length - 1;
  const outside = () => {
    const m: Record<number, Mark> = {};
    a.forEach((_, i) => {
      if (i < lo || i > hi) m[i] = "dim";
    });
    return m;
  };
  r.push({ line: at("init"), array: a, pointers: { lo, hi }, vars: { target }, note: `Search the whole sorted array for ${target}.` });
  while (true) {
    r.push({ line: at("loop"), array: a, marks: outside(), pointers: { lo, hi }, vars: { target, lo, hi }, note: lo <= hi ? `lo ≤ hi, so ${hi - lo + 1} candidates are left.` : "lo > hi: no candidates left." });
    if (lo > hi) break;
    const mid = lo + Math.floor((hi - lo) / 2);
    r.push({ line: at("mid"), array: a, marks: { ...outside(), [mid]: "active" }, pointers: { lo, mid, hi }, vars: { target, lo, hi, mid }, note: `Middle of [${lo}, ${hi}] is index ${mid}.` });
    r.push({ line: at("eq"), array: a, marks: { ...outside(), [mid]: "compare" }, pointers: { lo, mid, hi }, vars: { target, mid, "a[mid]": a[mid] }, note: `Compare a[${mid}] = ${a[mid]} with ${target}.` });
    if (a[mid] === target) {
      r.push({ line: at("found"), array: a, marks: { ...outside(), [mid]: "found" }, pointers: { mid }, vars: { result: mid }, note: `Found ${target} at index ${mid}.` });
      return r.frames;
    }
    if (a[mid] < target) {
      r.push({ line: at("less"), array: a, marks: { ...outside(), [mid]: "compare" }, pointers: { lo, mid, hi }, vars: { target, "a[mid]": a[mid] }, note: `${a[mid]} < ${target}: the target can only be to the right.` });
      lo = mid + 1;
      r.push({ line: at("moveLo"), array: a, marks: outside(), pointers: { lo, hi }, vars: { target, lo, hi }, note: `Drop the left half: lo = ${lo}.` });
    } else {
      r.push({ line: at("less"), array: a, marks: { ...outside(), [mid]: "compare" }, pointers: { lo, mid, hi }, vars: { target, "a[mid]": a[mid] }, note: `${a[mid]} > ${target}: the target can only be to the left.` });
      hi = mid - 1;
      r.push({ line: at("moveHi"), array: a, marks: outside(), pointers: { lo, hi }, vars: { target, lo, hi }, note: `Drop the right half: hi = ${hi}.` });
    }
  }
  r.push({ line: at("notFound"), array: a, marks: range(0, a.length - 1, "dim"), vars: { result: -1 }, note: `${target} is not in the array.` });
  return r.frames;
}

// ───────────────────────── Two pointers ─────────────────────────

const twoSrc = source(`
int[] pairWithSum(int[] a, int target) {      // a is sorted
    int i = 0, j = a.length - 1; //@init
    while (i < j) { //@loop
        int sum = a[i] + a[j]; //@sum
        if (sum == target) { //@eq
            return new int[] { i, j }; //@found
        } else if (sum < target) { //@less
            i++;                    // need a bigger sum //@moveI
        } else {
            j--;                    // need a smaller sum //@moveJ
        }
    }
    return new int[] { -1, -1 }; //@notFound
}`);

function runTwoPointers({ array, target }: Input): Frame[] {
  const a = [...array].sort((x, y) => x - y);
  const { at } = twoSrc;
  const r = recorder();
  let i = 0;
  let j = a.length - 1;
  const dims = () => {
    const m: Record<number, Mark> = {};
    a.forEach((_, x) => {
      if (x < i || x > j) m[x] = "dim";
    });
    return m;
  };
  r.push({ line: at("init"), array: a, pointers: { i, j }, vars: { target }, note: "Start with the smallest and the largest value." });
  while (true) {
    r.push({ line: at("loop"), array: a, marks: dims(), pointers: { i, j }, vars: { target, i, j }, note: i < j ? "The pointers have not met yet." : "The pointers met: every pair was ruled out." });
    if (i >= j) break;
    const sum = a[i] + a[j];
    r.push({ line: at("sum"), array: a, marks: { ...dims(), [i]: "compare", [j]: "compare" }, pointers: { i, j }, vars: { target, sum }, note: `${a[i]} + ${a[j]} = ${sum}.` });
    r.push({ line: at("eq"), array: a, marks: { ...dims(), [i]: "compare", [j]: "compare" }, pointers: { i, j }, vars: { target, sum }, note: `Is ${sum} equal to ${target}?` });
    if (sum === target) {
      r.push({ line: at("found"), array: a, marks: { ...dims(), [i]: "found", [j]: "found" }, pointers: { i, j }, vars: { result: `[${i}, ${j}]` }, note: `Found: a[${i}] + a[${j}] = ${target}.` });
      return r.frames;
    }
    r.push({ line: at("less"), array: a, marks: { ...dims(), [i]: "compare", [j]: "compare" }, pointers: { i, j }, vars: { target, sum }, note: sum < target ? `${sum} < ${target}: a[${j}] is already the largest left, so a[${i}] can't be in any pair. Move i right.` : `${sum} > ${target}: a[${i}] is already the smallest left, so a[${j}] can't be in any pair. Move j left.` });
    if (sum < target) {
      i++;
      r.push({ line: at("moveI"), array: a, marks: dims(), pointers: { i, j }, vars: { target, i, j }, note: `i = ${i}.` });
    } else {
      j--;
      r.push({ line: at("moveJ"), array: a, marks: dims(), pointers: { i, j }, vars: { target, i, j }, note: `j = ${j}.` });
    }
  }
  r.push({ line: at("notFound"), array: a, marks: range(0, a.length - 1, "dim"), vars: { result: "[-1, -1]" }, note: `No pair adds up to ${target}.` });
  return r.frames;
}

// ───────────────────────── Sliding window ─────────────────────────

const windowSrc = source(`
int maxSumOfK(int[] a, int k) {             // 1 ≤ k ≤ a.length
    int window = 0; //@init
    for (int i = 0; i < k; i++) { //@firstLoop
        window += a[i]; //@firstAdd
    }
    int best = window; //@best
    for (int i = k; i < a.length; i++) { //@slideLoop
        window += a[i] - a[i - k];   // add right, drop left //@slide
        best = Math.max(best, window); //@max
    }
    return best; //@done
}`);

function runWindow({ array: a, k: rawK }: Input): Frame[] {
  const k = Math.min(Math.max(1, rawK), a.length);
  const { at } = windowSrc;
  const r = recorder();
  let window = 0;
  r.push({ line: at("init"), array: a, vars: { k, window }, note: `Find the largest sum of ${k} neighbouring values.` });
  for (let i = 0; i < k; i++) {
    window += a[i];
    r.push({ line: at("firstAdd"), array: a, marks: range(0, i, "window"), pointers: { i }, vars: { k, window }, note: `Build the first window: add a[${i}] = ${a[i]}.` });
  }
  let best = window;
  let bestStart = 0;
  r.push({ line: at("best"), array: a, marks: range(0, k - 1, "window"), vars: { k, window, best }, note: `First window [0, ${k - 1}] sums to ${window}.` });
  for (let i = k; i < a.length; i++) {
    const marks = range(i - k + 1, i, "window");
    marks[i - k] = "dim";
    window += a[i] - a[i - k];
    r.push({ line: at("slide"), array: a, marks, pointers: { left: i - k + 1, i }, vars: { k, window, best }, note: `Slide right: add a[${i}] = ${a[i]}, drop a[${i - k}] = ${a[i - k]}. O(1) per step instead of re-adding k values.` });
    const better = window > best;
    if (better) {
      best = window;
      bestStart = i - k + 1;
    }
    r.push({ line: at("max"), array: a, marks: range(i - k + 1, i, better ? "found" : "window"), pointers: { left: i - k + 1, i }, vars: { k, window, best }, note: better ? `${window} is a new best.` : `${window} does not beat ${best}.` });
  }
  r.push({ line: at("done"), array: a, marks: range(bestStart, bestStart + k - 1, "found"), vars: { result: best }, note: `Best window is [${bestStart}, ${bestStart + k - 1}] with sum ${best}.` });
  return r.frames;
}

// ───────────────────────── Kadane ─────────────────────────

const kadaneSrc = source(`
int maxSubarraySum(int[] a) {               // a is not empty
    int current = a[0], best = a[0]; //@init
    for (int i = 1; i < a.length; i++) { //@loop
        // extend the running subarray, or start fresh at i
        current = Math.max(a[i], current + a[i]); //@current
        best = Math.max(best, current); //@best
    }
    return best; //@done
}`);

function runKadane({ array: a }: Input): Frame[] {
  const { at } = kadaneSrc;
  const r = recorder();
  let current = a[0];
  let best = a[0];
  let start = 0;
  let bestFrom = 0;
  let bestTo = 0;
  r.push({ line: at("init"), array: a, marks: { 0: "window" }, vars: { current, best }, note: "The best subarray so far is just a[0]." });
  for (let i = 1; i < a.length; i++) {
    const extend = current + a[i];
    const fresh = extend < a[i];
    if (fresh) start = i;
    current = Math.max(a[i], extend);
    r.push({ line: at("current"), array: a, marks: range(start, i, "window"), pointers: { start, i }, vars: { "a[i]": a[i], "current + a[i]": extend, current, best }, note: fresh ? `Starting fresh at ${a[i]} beats extending (${extend}): the old run only hurts.` : `Extending gives ${extend}, which beats starting fresh at ${a[i]}.` });
    const better = current > best;
    if (better) {
      best = current;
      bestFrom = start;
      bestTo = i;
    }
    r.push({ line: at("best"), array: a, marks: range(start, i, better ? "found" : "window"), pointers: { start, i }, vars: { current, best }, note: better ? `New best: ${best} for [${bestFrom}, ${bestTo}].` : `Best stays ${best}.` });
  }
  r.push({ line: at("done"), array: a, marks: range(bestFrom, bestTo, "found"), vars: { result: best }, note: `Maximum subarray sum is ${best}, from index ${bestFrom} to ${bestTo}.` });
  return r.frames;
}

// ───────────────────────── Insertion sort ─────────────────────────

const insertionSrc = source(`
void insertionSort(int[] a) {
    for (int i = 1; i < a.length; i++) { //@outer
        int key = a[i]; //@key
        int j = i - 1; //@j
        while (j >= 0 && a[j] > key) { //@while
            a[j + 1] = a[j];       // shift right //@shift
            j--; //@dec
        }
        a[j + 1] = key; //@place
    }
}`);

function runInsertion({ array }: Input): Frame[] {
  const a = [...array];
  const { at } = insertionSrc;
  const r = recorder();
  for (let i = 1; i < a.length; i++) {
    const key = a[i];
    r.push({ line: at("key"), array: a, marks: { ...range(0, i - 1, "done"), [i]: "active" }, pointers: { i }, vars: { i, key }, note: `[0, ${i - 1}] is sorted. Take key = ${key} and insert it there.` });
    let j = i - 1;
    r.push({ line: at("j"), array: a, marks: { ...range(0, i - 1, "done"), [i]: "active" }, pointers: { i, j }, vars: { key, j }, note: "Walk left from the end of the sorted part." });
    while (true) {
      const go = j >= 0 && a[j] > key;
      r.push({ line: at("while"), array: a, marks: { ...range(0, i, "done"), ...(j >= 0 ? { [j]: "compare" } : {}) }, pointers: j >= 0 ? { i, j } : { i }, vars: { key, j }, note: j < 0 ? "Reached the start." : go ? `${a[j]} > ${key}: shift it right.` : `${a[j]} ≤ ${key}: the key goes after it.` });
      if (!go) break;
      a[j + 1] = a[j];
      r.push({ line: at("shift"), array: a, marks: { ...range(0, i, "done"), [j + 1]: "swap" }, pointers: { i, j }, vars: { key, j }, note: `Copy ${a[j]} to index ${j + 1}.` });
      j--;
    }
    a[j + 1] = key;
    r.push({ line: at("place"), array: a, marks: { ...range(0, i, "done"), [j + 1]: "found" }, pointers: { i }, vars: { key }, note: `Put ${key} at index ${j + 1}. Now [0, ${i}] is sorted.` });
  }
  r.push({ line: at("outer"), array: a, marks: range(0, a.length - 1, "done"), note: "Sorted." });
  return r.frames;
}

// ───────────────────────── Quicksort (Lomuto) ─────────────────────────

const quickSrc = source(`
void quickSort(int[] a, int lo, int hi) {
    if (lo >= hi) return; //@base
    int p = partition(a, lo, hi); //@partition
    quickSort(a, lo, p - 1); //@left
    quickSort(a, p + 1, hi); //@right
}

int partition(int[] a, int lo, int hi) {
    int pivot = a[hi]; //@pivot
    int i = lo;                      // next slot for a smaller value //@i
    for (int j = lo; j < hi; j++) { //@loop
        if (a[j] < pivot) { //@cmp
            swap(a, i, j); //@swap
            i++; //@inc
        }
    }
    swap(a, i, hi);                  // pivot to its final place //@place
    return i; //@ret
}`);

function runQuick({ array }: Input): Frame[] {
  const a = [...array];
  const { at } = quickSrc;
  const r = recorder();
  const done = new Set<number>();
  const base = (lo: number, hi: number) => {
    const m: Record<number, Mark> = {};
    a.forEach((_, x) => {
      if (done.has(x)) m[x] = "done";
      else if (x < lo || x > hi) m[x] = "dim";
    });
    return m;
  };
  const sort = (lo: number, hi: number) => {
    r.push({ line: at("base"), array: a, marks: base(lo, hi), pointers: lo <= hi ? { lo, hi } : {}, vars: { lo, hi }, note: lo >= hi ? (lo === hi ? `One element: index ${lo} is in place.` : "Empty range: nothing to do.") : `Sort [${lo}, ${hi}].` });
    if (lo >= hi) {
      if (lo === hi) done.add(lo);
      return;
    }
    const pivot = a[hi];
    r.push({ line: at("pivot"), array: a, marks: { ...base(lo, hi), [hi]: "pivot" }, pointers: { lo, hi }, vars: { pivot }, note: `Pivot = last value, ${pivot}.` });
    let i = lo;
    r.push({ line: at("i"), array: a, marks: { ...base(lo, hi), [hi]: "pivot" }, pointers: { i, hi }, vars: { pivot, i }, note: `Values smaller than ${pivot} will be packed from index ${lo}.` });
    for (let j = lo; j < hi; j++) {
      const small = a[j] < pivot;
      r.push({ line: at("cmp"), array: a, marks: { ...base(lo, hi), ...range(lo, i - 1, "window"), [hi]: "pivot", [j]: "compare" }, pointers: { i, j }, vars: { pivot, i, j }, note: small ? `${a[j]} < ${pivot}: move it into the small part.` : `${a[j]} ≥ ${pivot}: leave it.` });
      if (small) {
        [a[i], a[j]] = [a[j], a[i]];
        r.push({ line: at("swap"), array: a, marks: { ...base(lo, hi), ...range(lo, i - 1, "window"), [hi]: "pivot", [i]: "swap", [j]: "swap" }, pointers: { i, j }, vars: { pivot, i, j }, note: i === j ? `Already in place (i = j = ${i}).` : `Swap a[${i}] and a[${j}].` });
        i++;
        r.push({ line: at("inc"), array: a, marks: { ...base(lo, hi), ...range(lo, i - 1, "window"), [hi]: "pivot" }, pointers: { i, j }, vars: { pivot, i }, note: `Small part is now [${lo}, ${i - 1}].` });
      }
    }
    [a[i], a[hi]] = [a[hi], a[i]];
    done.add(i);
    r.push({ line: at("place"), array: a, marks: { ...base(lo, hi), ...range(lo, i - 1, "window"), [i]: "found" }, pointers: { i }, vars: { pivot, p: i }, note: `Swap the pivot to index ${i}: everything left is smaller, everything right is not.` });
    r.push({ line: at("left"), array: a, marks: base(lo, i - 1), pointers: {}, vars: { p: i }, note: `Recurse into the left part [${lo}, ${i - 1}].` });
    sort(lo, i - 1);
    r.push({ line: at("right"), array: a, marks: base(i + 1, hi), pointers: {}, vars: { p: i }, note: `Recurse into the right part [${i + 1}, ${hi}].` });
    sort(i + 1, hi);
  };
  sort(0, a.length - 1);
  r.push({ line: at("ret"), array: a, marks: range(0, a.length - 1, "done"), note: "Sorted." });
  return r.frames;
}

// ───────────────────────── Monotonic stack ─────────────────────────

const stackSrc = source(`
int[] nextGreater(int[] a) {
    int[] ans = new int[a.length]; //@ans
    Arrays.fill(ans, -1); //@fill
    Deque<Integer> stack = new ArrayDeque<>();   // indices, values decreasing //@stack
    for (int i = 0; i < a.length; i++) { //@loop
        while (!stack.isEmpty() && a[stack.peek()] < a[i]) { //@while
            ans[stack.pop()] = a[i]; //@pop
        }
        stack.push(i); //@push
    }
    return ans; //@done
}`);

function runMonotonic({ array: a }: Input): Frame[] {
  const { at } = stackSrc;
  const r = recorder();
  const ans: Array<number | null> = a.map(() => -1);
  const stack: number[] = [];
  const view = () => ({ label: "stack (index: value)", values: stack.map((x) => `${x}: ${a[x]}`) });
  const row = () => ({ label: "ans", values: ans });
  r.push({ line: at("fill"), array: a, row: row(), stack: view(), note: "Every answer starts as -1 (no greater value to the right)." });
  for (let i = 0; i < a.length; i++) {
    r.push({ line: at("loop"), array: a, marks: { [i]: "active" }, pointers: { i }, row: row(), stack: view(), vars: { i, "a[i]": a[i] }, note: `Look at a[${i}] = ${a[i]}.` });
    while (true) {
      const top = stack[stack.length - 1];
      const go = stack.length > 0 && a[top] < a[i];
      r.push({ line: at("while"), array: a, marks: { [i]: "active", ...(stack.length ? { [top]: "compare" } : {}) }, pointers: { i }, row: row(), stack: view(), vars: { i, "a[i]": a[i] }, note: stack.length === 0 ? "Stack is empty." : go ? `${a[top]} < ${a[i]}: ${a[i]} is the next greater value for index ${top}.` : `${a[top]} ≥ ${a[i]}: stop. The stack stays decreasing.` });
      if (!go) break;
      stack.pop();
      ans[top] = a[i];
      r.push({ line: at("pop"), array: a, marks: { [i]: "active", [top]: "found" }, pointers: { i }, row: row(), stack: view(), vars: { i }, note: `Pop ${top}, set ans[${top}] = ${a[i]}.` });
    }
    stack.push(i);
    r.push({ line: at("push"), array: a, marks: { [i]: "window" }, pointers: { i }, row: row(), stack: view(), vars: { i }, note: `Push ${i}: it waits for a greater value.` });
  }
  r.push({ line: at("done"), array: a, row: row(), stack: view(), note: `Indices left on the stack have no greater value to their right. Each index was pushed and popped at most once: O(n).` });
  return r.frames;
}

// ───────────────────────── Registry ─────────────────────────

export const ALGORITHMS: Algorithm[] = [
  {
    slug: "binary-search",
    title: "Binary search",
    category: "Searching",
    summary: "Halve the search range on every comparison. Works on sorted data, or any yes/no condition that flips once.",
    time: "O(log n)",
    space: "O(1)",
    code: binarySrc.code,
    needs: { target: true, sorted: true },
    defaults: { array: [2, 5, 8, 12, 16, 23, 38, 56, 72, 91], target: 23, k: 3 },
    docs: { title: "Arrays.binarySearch (Java SE 21)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Arrays.html#binarySearch(int%5B%5D,int)" },
    run: runBinary,
  },
  {
    slug: "two-pointers",
    title: "Two pointers: pair with a given sum",
    category: "Two pointers",
    summary: "One pointer at each end of a sorted array. Each step rules out one value for good, so one pass is enough.",
    time: "O(n)",
    space: "O(1)",
    code: twoSrc.code,
    needs: { target: true, sorted: true },
    defaults: { array: [1, 3, 4, 6, 8, 11, 14, 17], target: 20, k: 3 },
    run: runTwoPointers,
  },
  {
    slug: "sliding-window",
    title: "Sliding window: largest sum of k values",
    category: "Sliding window",
    summary: "Keep a running total of the window. Sliding adds one value and drops one, instead of re-adding all k.",
    time: "O(n)",
    space: "O(1)",
    code: windowSrc.code,
    needs: { k: true, nonEmpty: true },
    defaults: { array: [4, 2, 12, 1, 3, 9, 7, 1, 8, 2], target: 0, k: 3 },
    run: runWindow,
  },
  {
    slug: "kadane",
    title: "Kadane's algorithm: maximum subarray",
    category: "Dynamic programming",
    summary: "At each index, either extend the best subarray ending before it or start fresh. Keep the best seen.",
    time: "O(n)",
    space: "O(1)",
    code: kadaneSrc.code,
    needs: { nonEmpty: true },
    defaults: { array: [-2, 1, -3, 4, -1, 2, 1, -5, 4], target: 0, k: 3 },
    run: runKadane,
  },
  {
    slug: "insertion-sort",
    title: "Insertion sort",
    category: "Sorting",
    summary: "Grow a sorted prefix by inserting the next value into place. Fast on small or nearly sorted arrays.",
    time: "O(n²), O(n) when nearly sorted",
    space: "O(1)",
    code: insertionSrc.code,
    needs: {},
    defaults: { array: [7, 3, 9, 1, 6, 2, 8], target: 0, k: 3 },
    docs: { title: "Arrays.sort (Java SE 21)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Arrays.html#sort(int%5B%5D)" },
    run: runInsertion,
  },
  {
    slug: "quick-sort",
    title: "Quicksort (Lomuto partition)",
    category: "Sorting",
    summary: "Put a pivot in its final place with smaller values to its left, then sort both sides the same way.",
    time: "O(n log n) average, O(n²) worst",
    space: "O(log n) stack on average",
    code: quickSrc.code,
    needs: {},
    defaults: { array: [9, 4, 7, 1, 8, 2, 6, 3, 5], target: 0, k: 3 },
    docs: { title: "Arrays.sort (Java SE 21)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Arrays.html#sort(int%5B%5D)" },
    run: runQuick,
  },
  {
    slug: "monotonic-stack",
    title: "Monotonic stack: next greater element",
    category: "Stacks",
    summary: "Keep indices whose answer is still unknown on a stack with decreasing values. A bigger value answers them all at once.",
    time: "O(n)",
    space: "O(n)",
    code: stackSrc.code,
    needs: {},
    defaults: { array: [2, 7, 3, 5, 4, 6, 8, 1], target: 0, k: 3 },
    docs: { title: "ArrayDeque (Java SE 21)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayDeque.html" },
    run: runMonotonic,
  },
];

export const findAlgorithm = (slug: string) => ALGORITHMS.find((a) => a.slug === slug);

/** Parses "5, 3 9" into numbers. Returns an error message for bad input. */
export function parseArray(text: string): number[] | string {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  if (parts.length === 0) return "Enter at least one number.";
  if (parts.length > MAX_LENGTH) return `Use at most ${MAX_LENGTH} numbers so every step fits on screen.`;
  const nums = parts.map(Number);
  if (nums.some((n) => !Number.isInteger(n) || Math.abs(n) > 999)) return "Use whole numbers between -999 and 999.";
  return nums;
}
