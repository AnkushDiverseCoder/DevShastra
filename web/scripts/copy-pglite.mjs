// Copies the PGlite runtime (PostgreSQL in WebAssembly) from node_modules into public/pglite so the site serves
// it itself (no CDN). The SQL runner worker (public/runner/sql.mjs) imports /pglite/index.js.
// Runs before `next dev` and `next build`. public/pglite is gitignored.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
// The package does not export package.json, so resolve its main entry (dist/index.cjs) instead.
const dist = dirname(require.resolve("@electric-sql/pglite"));
const pkg = dirname(dist);
const version = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8")).version;
const out = join(import.meta.dirname, "..", "public", "pglite");
const stamp = join(out, "VERSION");
// The top of dist/ holds the ES modules and the WebAssembly; they import each other by relative path.
const files = readdirSync(dist).filter((f) => /\.(js|wasm|data)$/.test(f));

if (existsSync(stamp) && readFileSync(stamp, "utf8").trim() === version && files.every((f) => existsSync(join(out, f)))) {
  process.exit(0);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of files) copyFileSync(join(dist, f), join(out, f));
writeFileSync(stamp, version + "\n");
console.log(`pglite ${version} copied to public/pglite (${files.length} files)`);
