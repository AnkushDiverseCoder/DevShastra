import { describe, expect, it } from "vitest";

import { outputHash } from "./hash";
import { execJs, inspect } from "./js-exec";

describe("execJs", () => {
  it("reads stdin with fs and prints with console.log", async () => {
    const r = await execJs(`const [a, b] = require("fs").readFileSync(0, "utf8").trim().split(/\\s+/).map(Number);\nconsole.log(a + b);`, "2 3\n");
    expect(r.status).toBe("ok");
    expect(r.stdout).toBe("5\n");
  });

  it("supports readline events, for await and process.stdin", async () => {
    const rlEvents = `const rl = require("readline").createInterface({ input: process.stdin });
const lines = []; rl.on("line", (l) => lines.push(l)); rl.on("close", () => console.log(lines.length, lines[1]));`;
    expect((await execJs(rlEvents, "a\nb\nc\n")).stdout).toBe("3 b\n");
    const forAwait = `const rl = require("node:readline").createInterface({ input: process.stdin });
let n = 0; for await (const line of rl) n += Number(line); console.log(n);`;
    expect((await execJs(forAwait, "1\n2\n3")).stdout).toBe("6\n");
    const stdin = `let s = ""; process.stdin.on("data", (c) => (s += c)); process.stdin.on("end", () => process.stdout.write(s.toUpperCase()));`;
    expect((await execJs(stdin, "hi")).stdout).toBe("HI");
  });

  it("strips TypeScript types and allows ES imports", async () => {
    const ts = `import { readFileSync } from "fs";\nconst n: number = Number(readFileSync(0, "utf8"));\nconsole.log(n * 2);`;
    const r = await execJs(ts, "21", true);
    expect(r.stderr).toBe("");
    expect(r.stdout).toBe("42\n");
  });

  it("reports compile and runtime errors with a line number", async () => {
    expect((await execJs("let x = ;", "")).status).toBe("compile_error");
    expect((await execJs("const x: number = 1;", "", true)).status).toBe("ok");
    expect((await execJs("const x: = 1;", "", true)).status).toBe("compile_error");
    const r = await execJs("const a = 1;\nnull.x;", "");
    expect(r.status).toBe("runtime_error");
    expect(r.stderr).toMatch(/^TypeError/);
    expect((await execJs('require("http")', "")).stderr).toContain("not available");
    expect((await execJs("process.exit(1)", "")).status).toBe("runtime_error");
    expect((await execJs("console.log(1); process.exit(0); console.log(2)", "")).stdout).toBe("1\n");
  });

  it("stops runaway output", async () => {
    expect((await execJs('while (true) console.log("spam spam spam spam")', "")).status).toBe("output_limit");
  });

  it("formats values like Node.js", () => {
    expect(inspect([1, "a", [2]])).toBe("[ 1, 'a', [ 2 ] ]");
    expect(inspect(BigInt(5))).toBe("5n");
    expect(inspect({ a: 1 })).toBe("{ a: 1 }");
    expect(inspect([])).toBe("[]");
  });
});

describe("outputHash", () => {
  it("hashes the normalised output exactly like the API", async () => {
    // Same value as ProblemGradingTest (printf '1\n2' | shasum -a 256).
    const h = "b598b3a62a3f7cedb17e66d1cb31d53dffeebaf5c07e2c60d5e31971936fd35e";
    expect(await outputHash("1\n2")).toBe(h);
    expect(await outputHash("\n1  \r\n2\n\n")).toBe(h);
  });
});
