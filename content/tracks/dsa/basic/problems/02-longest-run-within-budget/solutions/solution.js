const data = require("fs").readFileSync(0, "utf8").trim().split(/\s+/).map(Number);
const n = data[0];
const budget = data[1];
let sum = 0;
let best = 0;
let left = 0;
for (let right = 0; right < n; right++) {
  sum += data[2 + right];
  while (sum > budget) {
    sum -= data[2 + left];
    left++;
  }
  best = Math.max(best, right - left + 1);
}
console.log(String(best));
