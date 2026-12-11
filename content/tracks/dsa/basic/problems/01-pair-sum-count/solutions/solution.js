const data = require("fs").readFileSync(0, "utf8").trim().split(/\s+/).map(Number);
const n = data[0];
const k = data[1];
const seen = new Map();
let pairs = 0; // at most about 5e9 here, well inside Number's exact integer range
for (let i = 0; i < n; i++) {
  const x = data[2 + i];
  pairs += seen.get(k - x) ?? 0;
  seen.set(x, (seen.get(x) ?? 0) + 1);
}
console.log(String(pairs));
