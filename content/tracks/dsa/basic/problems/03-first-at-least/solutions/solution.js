const data = require("fs").readFileSync(0, "utf8").trim().split(/\s+/).map(Number);
const n = data[0];
const q = data[1];
const out = [];
for (let j = 0; j < q; j++) {
  const x = data[2 + n + j];
  let lo = 0;
  let hi = n; // first index in [lo, hi) with a[index] >= x; hi = n means none
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (data[2 + mid] >= x) hi = mid;
    else lo = mid + 1;
  }
  out.push(lo === n ? -1 : lo + 1);
}
console.log(out.join("\n"));
