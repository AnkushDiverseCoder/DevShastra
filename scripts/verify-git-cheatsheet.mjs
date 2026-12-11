#!/usr/bin/env node
// Checks the Git cheat sheet (web/src/lib/git/cheatsheet.ts):
//  1. every flag of every git/gh command appears in the installed manual (man git-<cmd>, gh … --help);
//  2. every docs link answers 200 and its page title names the right thing.
// Needs git (with man pages), gh, and network. Run: npm run git:verify   (add --no-links to skip 2)
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { GROUPS, RECIPES, docsUrl } = await import(pathToFileURL(path.join(root, "web/src/lib/git/cheatsheet.ts")).href);

const manCache = new Map();
function manual(cmd) {
  if (manCache.has(cmd)) return manCache.get(cmd);
  let text = "";
  try {
    if (cmd[0] === "gh") text = execFileSync("gh", [...cmd.slice(1), "--help"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    else {
      const page = cmd[1] ? `git-${cmd[1]}` : "git";
      const raw = execFileSync("man", [page], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, MANPAGER: "cat", MANWIDTH: "200" } });
      text = raw.replace(/.\x08/g, "");
    }
  } catch (e) {
    text = "";
  }
  manCache.set(cmd, text);
  return text;
}

const GH_GROUPS = new Set(["auth", "repo", "pr", "issue", "run", "workflow", "release", "gist"]);
const problems = [];
let checked = 0;

function checkCommand(cmd) {
  const toks = cmd.match(/"[^"]*"|\S+/g) ?? [];
  if (toks[0] !== "git" && toks[0] !== "gh") return;
  if (toks[1]?.startsWith("<")) return;
  const isGh = toks[0] === "gh";
  const sub = isGh ? (GH_GROUPS.has(toks[1]) ? ["gh", toks[1], toks[2]] : ["gh", toks[1]]) : ["git", toks[1]?.startsWith("-") ? undefined : toks[1]];
  const text = manual(sub.filter(Boolean));
  if (!text) {
    problems.push(`${cmd}: no manual found for ${sub.filter(Boolean).join(" ")}`);
    return;
  }
  for (const t of toks.slice(1)) {
    if (!t.startsWith("-") || t === "-" || t === "--") continue;
    const flag = t.split("=")[0];
    checked++;
    if (/^-\d+$/.test(flag)) {
      if (!text.includes("-<number>")) problems.push(`${cmd}: ${flag} (-<number>) not in manual`);
      continue;
    }
    const has = (f) => new RegExp(`(^|[\\s,\\[(|])${f.replace(/[-]/g, "\\-")}(?![\\w-])`, "m").test(text);
    if (has(flag)) continue;
    // combined short flags such as -sn or -fd
    if (/^-[a-zA-Z]{2,}$/.test(flag) && [...flag.slice(1)].every((c) => has(`-${c}`))) continue;
    problems.push(`${cmd}: ${flag} not found in the ${sub.filter(Boolean).join(" ")} manual`);
  }
}

for (const g of GROUPS) for (const e of g.entries) checkCommand(e.cmd);
for (const r of RECIPES) for (const s of r.steps) for (const part of s.cmd.split("&&")) checkCommand(part.trim());
console.log(`Flags: ${checked} checked, ${problems.length} problems`);

if (!process.argv.includes("--no-links")) {
  const urls = new Set();
  for (const g of GROUPS) for (const e of g.entries) urls.add(docsUrl(e.docs));
  for (const r of RECIPES) urls.add(docsUrl(r.docs));
  const expect = (u) => {
    if (u.includes("git-scm.com/docs/")) return u.split("/docs/")[1];
    if (u.includes("cli.github.com/manual/")) return u.split("/manual/")[1].replace(/_/g, " ");
    return null;
  };
  const results = await Promise.all(
    [...urls].map(async (u) => {
      try {
        const res = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 (link check)" }, redirect: "follow" });
        const html = await res.text();
        const title = (/<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? "").replace(/\s+/g, " ").trim();
        const h1 = (/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
        const want = expect(u);
        // gh manual pages share one <title>; each names its command in an <h2 id="gh-pr-create">.
        const okTitle = !want
          ? title.length > 0
          : u.includes("cli.github.com")
            ? html.includes(`id="${want.replace(/ /g, "-")}"`)
            : `${title} ${h1}`.toLowerCase().includes(want.toLowerCase());
        return { u, status: res.status, title: title || h1, ok: res.status === 200 && okTitle };
      } catch (e) {
        return { u, status: 0, title: String(e), ok: false };
      }
    }),
  );
  for (const r of results.sort((a, b) => a.u.localeCompare(b.u))) {
    if (process.argv.includes("--verbose") || !r.ok) console.log(`${r.ok ? "ok " : "BAD"} ${r.status} ${r.u} -> ${r.title}`);
    if (!r.ok) problems.push(`link ${r.u}: ${r.status} "${r.title}"`);
  }
  console.log(`Links: ${results.length} checked, ${results.filter((r) => !r.ok).length} problems`);
}

if (problems.length) {
  console.log(problems.join("\n"));
  process.exit(1);
}
