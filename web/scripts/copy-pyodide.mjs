// Copies the Pyodide runtime from node_modules into public/pyodide so the site serves it itself (no CDN).
// Runs before `next dev` and `next build`. public/pyodide is gitignored.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const src = dirname(require.resolve("pyodide/package.json"));
const version = JSON.parse(readFileSync(join(src, "package.json"), "utf8")).version;
const out = join(import.meta.dirname, "..", "public", "pyodide");
const stamp = join(out, "VERSION");
const files = ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"];

if (existsSync(stamp) && readFileSync(stamp, "utf8").trim() === version && files.every((f) => existsSync(join(out, f)))) {
  process.exit(0);
}
mkdirSync(out, { recursive: true });
for (const f of files) copyFileSync(join(src, f), join(out, f));
writeFileSync(stamp, version + "\n");
console.log(`pyodide ${version} copied to public/pyodide`);
