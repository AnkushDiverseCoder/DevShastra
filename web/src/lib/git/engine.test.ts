import { describe, expect, it } from "vitest";

import { ancestors, headId, initialRepo, isConflict, type Repo, resolve, run, tokenize } from "./engine";
import { layout, localView, remoteView } from "./layout";
import { SCENARIOS } from "./scenarios";

function play(cmds: string[], start: Repo = initialRepo()) {
  let repo = start;
  const errors: string[] = [];
  for (const c of cmds) {
    const res = run(repo, c);
    repo = res.repo;
    errors.push(...res.lines.filter((l) => l.kind === "err").map((l) => `${c}: ${l.text}`));
  }
  return { repo, errors };
}

function step(repo: Repo, cmd: string) {
  const res = run(repo, cmd);
  return { repo: res.repo, text: res.lines.map((l) => l.text).join("\n"), err: res.lines.some((l) => l.kind === "err") };
}

const msg = (r: Repo, id = headId(r)) => r.commits[id].message;

describe("scenarios", () => {
  for (const s of SCENARIOS) {
    it(`${s.slug} runs as written`, () => {
      const setup = play(s.setup);
      expect(setup.errors).toEqual([]);
      let repo = setup.repo;
      for (const st of s.steps) {
        const res = step(repo, st.cmd);
        expect(res.err, `${st.cmd}\n${res.text}`).toBe(!!st.fails);
        repo = res.repo;
      }
    });
  }

  it("scenario slugs are unique", () => {
    expect(new Set(SCENARIOS.map((s) => s.slug)).size).toBe(SCENARIOS.length);
  });
});

describe("tokenizer and revisions", () => {
  it("keeps quoted text together", () => {
    expect(tokenize(`git commit -m "fix the login bug"`)).toEqual(["git", "commit", "-m", "fix the login bug"]);
    expect(tokenize(`git commit -m ''`)).toEqual(["git", "commit", "-m", ""]);
    expect(tokenize(`git commit -m "oops`)).toBe("Unclosed quote.");
  });

  it("resolves ~, ^, HEAD@{n}, tags and origin/x", () => {
    const { repo } = play([
      "edit a.txt",
      "git add a.txt",
      'git commit -m "two"',
      "git switch -c side HEAD~1",
      "edit b.txt",
      "git add b.txt",
      'git commit -m "side"',
      "git switch main",
      "git merge side --no-ff",
      "git tag v1",
    ]);
    expect(msg(repo, resolve(repo, "HEAD^1")!)).toBe("two");
    expect(msg(repo, resolve(repo, "HEAD^2")!)).toBe("side");
    expect(msg(repo, resolve(repo, "HEAD~2")!)).toBe("Initial commit");
    expect(resolve(repo, "v1")).toBe(headId(repo));
    expect(resolve(repo, "origin/main")).toBe(repo.remote.branches.main);
    expect(msg(repo, resolve(repo, "HEAD@{1}")!)).toBe("two");
    expect(resolve(repo, "HEAD~9")).toBeNull();
    expect(resolve(repo, headId(repo).slice(0, 5))).toBe(headId(repo));
  });
});

describe("staging and commits", () => {
  it("tracks the three areas", () => {
    let r = initialRepo();
    r = step(r, "edit README.md").repo;
    expect(r.work["README.md"]).toBe("v2");
    expect(r.index["README.md"]).toBe("v1");
    r = step(r, "git add README.md").repo;
    expect(r.index["README.md"]).toBe("v2");
    const c = step(r, 'git commit -m "readme"');
    expect(c.text).toContain("[main ");
    expect(c.repo.commits[headId(c.repo)].tree["README.md"]).toBe("v2");
  });

  it("refuses an empty commit and an empty message", () => {
    expect(step(initialRepo(), 'git commit -m "x"').text).toContain("nothing to commit, working tree clean");
    const r = step(initialRepo(), "edit README.md").repo;
    expect(step(r, 'git commit -m "x"').text).toContain("no changes added to commit");
    expect(step(step(r, "git add .").repo, "git commit").text).toContain("empty commit message");
  });

  it("--amend replaces the last commit and leaves the old one unreachable", () => {
    const { repo } = play(["edit a.txt", "git add a.txt", 'git commit -m "tpyo"']);
    const old = headId(repo);
    const after = step(repo, 'git commit --amend -m "typo"').repo;
    expect(msg(after)).toBe("typo");
    expect(after.commits[headId(after)].parents).toEqual(repo.commits[old].parents);
    const g = layout(localView(after));
    expect(g.nodes.find((n) => n.id === old)?.faded).toBe(true);
  });

  it("restore and restore --staged", () => {
    let r = play(["edit README.md", "git add README.md", "edit README.md"]).repo;
    expect([r.index["README.md"], r.work["README.md"]]).toEqual(["v2", "v3"]);
    r = step(r, "git restore README.md").repo;
    expect(r.work["README.md"]).toBe("v2");
    r = step(r, "git restore --staged README.md").repo;
    expect([r.index["README.md"], r.work["README.md"]]).toEqual(["v1", "v2"]);
  });

  it("rm --cached keeps the file but untracks it", () => {
    const r = step(initialRepo(), "git rm --cached README.md").repo;
    expect("README.md" in r.index).toBe(false);
    expect(r.work["README.md"]).toBe("v1");
  });
});

describe("branches and switching", () => {
  it("switch carries non-clashing changes and refuses clashing ones", () => {
    const base = play(["git switch -c f", "edit README.md", 'git commit -am "f"', "git switch main"]).repo;
    const carry = step(step(base, "edit other.txt").repo, "git switch f");
    expect(carry.err).toBe(false);
    expect(carry.repo.work["other.txt"]).toBe("v1");
    const clash = step(step(base, "edit README.md").repo, "git switch f");
    expect(clash.err).toBe(true);
    expect(clash.text).toContain("would be overwritten by checkout");
  });

  it("branch -d refuses an unmerged branch, -D forces it", () => {
    const r = play(["git switch -c f", "edit x.txt", "git add x.txt", 'git commit -m "x"', "git switch main"]).repo;
    expect(step(r, "git branch -d f").text).toContain("is not fully merged");
    expect(step(r, "git branch -D f").repo.branches.f).toBeUndefined();
  });

  it("switching to a branch that exists only on origin creates a tracking branch", () => {
    let r = play(["git switch -c f", "edit x.txt", "git add x.txt", 'git commit -m "x"', "git push -u origin f", "git switch main", "git branch -D f"]).repo;
    const res = step(r, "git switch f");
    r = res.repo;
    expect(res.text).toContain("set up to track 'origin/f'");
    expect(r.branches.f).toBe(r.tracking.f);
  });

  it("warns when leaving commits behind on a detached HEAD", () => {
    const r = play(["git checkout HEAD", "edit x.txt", "git add x.txt", 'git commit -m "lost"']).repo;
    expect(step(r, "git switch main").text).toContain("you are leaving 1 commit behind");
  });
});

describe("merge", () => {
  it("fast-forwards when possible and makes a two-parent commit otherwise", () => {
    let r = play(["git switch -c f", "edit a.txt", "git add a.txt", 'git commit -m "a"', "git switch main"]).repo;
    const ff = step(r, "git merge f");
    expect(ff.text).toContain("Fast-forward");
    expect(headId(ff.repo)).toBe(r.branches.f);
    r = play(["edit README.md", 'git commit -am "main"', "git merge f"], r).repo;
    expect(r.commits[headId(r)].parents).toHaveLength(2);
    expect(msg(r)).toBe("Merge branch 'f'");
    expect(r.work["a.txt"]).toBe("v1");
  });

  it("stops on a conflict, then commits after git add", () => {
    let r = play([
      "git switch -c f",
      "edit README.md",
      'git commit -am "f"',
      "git switch main",
      "edit README.md",
      'git commit -am "m"',
    ]).repo;
    const before = headId(r);
    const m = step(r, "git merge f");
    expect(m.text).toContain("CONFLICT (content): Merge conflict in README.md");
    r = m.repo;
    expect(isConflict(r.work["README.md"])).toBe(true);
    expect(headId(r)).toBe(before);
    expect(step(r, 'git commit -m "x"').text).toContain("unmerged files");
    r = play(["edit README.md", "git add README.md", "git commit --no-edit"], r).repo;
    expect(r.commits[headId(r)].parents).toEqual([before, r.branches.f]);
    expect(r.merging).toBeNull();
  });

  it("merge --abort restores the pre-merge state", () => {
    const r = play(["git switch -c f", "edit README.md", 'git commit -am "f"', "git switch main", "edit README.md", 'git commit -am "m"', "git merge f"]).repo;
    const a = step(r, "git merge --abort").repo;
    expect(a.merging).toBeNull();
    expect(a.work["README.md"]).toBe(a.commits[headId(a)].tree["README.md"]);
  });

  it("--squash stages the changes without a second parent", () => {
    const r = play(["git switch -c f", "edit a.txt", "git add a.txt", 'git commit -m "a"', "git switch main", "edit README.md", 'git commit -am "m"', "git merge --squash f", 'git commit -m "squashed"']).repo;
    expect(r.commits[headId(r)].parents).toHaveLength(1);
    expect(r.commits[headId(r)].tree["a.txt"]).toBe("v1");
  });
});

describe("rebase, cherry-pick, revert", () => {
  it("rebase copies commits onto the new base", () => {
    const r = play(SCENARIOS.find((s) => s.slug === "rebase")!.setup).repo;
    const oldTip = r.branches.feature;
    const after = step(r, "git rebase main").repo;
    const tip = after.branches.feature;
    expect(tip).not.toBe(oldTip);
    expect(ancestors(after, tip).has(after.branches.main)).toBe(true);
    expect(msg(after, tip)).toBe("Cart part 2");
    expect(after.head).toEqual({ kind: "branch", name: "feature" });
  });

  it("rebase stops on a conflict and continues after git add", () => {
    let r = play(["git switch -c f", "edit README.md", 'git commit -am "f1"', "git switch main", "edit README.md", 'git commit -am "m1"', "git switch f"]).repo;
    const res = step(r, "git rebase main");
    expect(res.text).toContain("could not apply");
    r = res.repo;
    expect(r.seq?.kind).toBe("rebase");
    expect(step(r, "git rebase --continue").err).toBe(true);
    r = play(["edit README.md", "git add README.md", "git rebase --continue"], r).repo;
    expect(r.seq).toBeNull();
    expect(r.head).toEqual({ kind: "branch", name: "f" });
    expect(r.commits[r.commits[headId(r)].parents[0]].message).toBe("m1");
  });

  it("rebase --abort returns to the original commit", () => {
    const r = play(["git switch -c f", "edit README.md", 'git commit -am "f1"', "git switch main", "edit README.md", 'git commit -am "m1"', "git switch f", "git rebase main"]).repo;
    const orig = r.seq!.origId;
    const a = step(r, "git rebase --abort").repo;
    expect(a.head).toEqual({ kind: "branch", name: "f" });
    expect(headId(a)).toBe(orig);
  });

  it("cherry-pick copies one change", () => {
    const r = play(SCENARIOS.find((s) => s.slug === "cherry-pick")!.setup).repo;
    const after = step(r, "git cherry-pick experiments~1").repo;
    expect(msg(after)).toBe("Useful helper");
    expect(after.work["util.js"]).toBeDefined();
    expect(after.work["idea.js"]).toBeUndefined();
  });

  it("revert undoes a commit with a new commit, and needs -m for merges", () => {
    let r = play(["edit README.md", 'git commit -am "change"']).repo;
    r = step(r, "git revert HEAD").repo;
    expect(msg(r)).toBe('Revert "change"');
    expect(r.work["README.md"]).toBe("v1");
    const m = play(["git switch -c f", "edit a.txt", "git add a.txt", 'git commit -m "a"', "git switch main", "git merge --no-ff f"]).repo;
    expect(step(m, "git revert HEAD").text).toContain("is a merge but no -m option was given");
    const reverted = step(m, "git revert -m 1 HEAD").repo;
    expect(reverted.work["a.txt"]).toBeUndefined();
  });
});

describe("reset and reflog", () => {
  const base = () => play(["edit README.md", 'git commit -am "two"', "edit README.md", 'git commit -am "three"']).repo;

  it("--soft keeps changes staged", () => {
    const r = step(base(), "git reset --soft HEAD~1").repo;
    expect(msg(r)).toBe("two");
    expect(r.index["README.md"]).toBe("v3");
  });

  it("--mixed keeps changes unstaged", () => {
    const r = step(base(), "git reset HEAD~1").repo;
    expect([r.index["README.md"], r.work["README.md"]]).toEqual(["v2", "v3"]);
  });

  it("--hard resets files but keeps untracked ones; the reflog brings the commit back", () => {
    let r = step(base(), "edit notes.txt").repo;
    r = step(r, "git reset --hard HEAD~1").repo;
    expect(r.work["README.md"]).toBe("v2");
    expect(r.work["notes.txt"]).toBe("v1");
    r = step(r, "git reset --hard HEAD@{1}").repo;
    expect(msg(r)).toBe("three");
  });

  it("reset <file> unstages a file", () => {
    const r = play(["edit README.md", "git add README.md", "git reset README.md"]).repo;
    expect(r.index["README.md"]).toBe("v1");
    expect(r.work["README.md"]).toBe("v2");
  });
});

describe("stash", () => {
  it("push and pop", () => {
    let r = play(["edit README.md", "edit new.txt", "git stash"]).repo;
    expect(r.work["README.md"]).toBe("v1");
    expect(r.work["new.txt"]).toBe("v1");
    expect(r.stash).toHaveLength(1);
    r = step(r, "git stash pop").repo;
    expect(r.work["README.md"]).toBe("v2");
    expect(r.stash).toHaveLength(0);
  });

  it("-u stashes untracked files too", () => {
    const r = play(["edit new.txt", "git stash -u"]).repo;
    expect(r.work["new.txt"]).toBeUndefined();
    expect(step(r, "git stash pop").repo.work["new.txt"]).toBe("v1");
  });

  it("reports nothing to save", () => {
    expect(step(initialRepo(), "git stash").text).toContain("No local changes to save");
  });
});

describe("remote", () => {
  it("push needs an upstream for a new branch", () => {
    const r = play(["git switch -c f", "edit a.txt", "git add a.txt", 'git commit -m "a"']).repo;
    expect(step(r, "git push").text).toContain("has no upstream branch");
    const p = step(r, "git push -u origin f").repo;
    expect(p.remote.branches.f).toBe(p.branches.f);
    expect(p.upstream.f).toBe("f");
  });

  it("rejects a push behind the remote; --force-with-lease refuses stale info; --force overwrites", () => {
    const r = play(["teammate push", "edit README.md", 'git commit -am "mine"']).repo;
    expect(step(r, "git push").text).toContain("(fetch first)");
    expect(step(r, "git push --force-with-lease").text).toContain("(stale info)");
    const forced = step(r, "git push --force").repo;
    expect(forced.remote.branches.main).toBe(headId(forced));
  });

  it("fetch moves origin/main only; pull asks how to reconcile diverged branches", () => {
    let r = play(["teammate push"]).repo;
    const theirs = r.remote.branches.main;
    expect(r.known[theirs]).toBeUndefined();
    r = step(r, "git fetch").repo;
    expect(r.tracking.main).toBe(theirs);
    expect(r.branches.main).not.toBe(theirs);
    r = play(["edit README.md", 'git commit -am "mine"'], r).repo;
    expect(step(r, "git pull").text).toContain("Need to specify how to reconcile divergent branches");
    const merged = step(r, "git pull --no-rebase").repo;
    expect(merged.commits[headId(merged)].parents).toHaveLength(2);
    const rebased = step(r, "git pull --rebase").repo;
    expect(rebased.commits[headId(rebased)].parents).toEqual([theirs]);
    const configured = play(["git config pull.rebase true", "git pull"], r).repo;
    expect(configured.commits[headId(configured)].parents).toEqual([theirs]);
  });

  it("gh pr merge --squash puts one new commit on GitHub's main", () => {
    let r = play(["git switch -c f", "edit a.txt", "git add a.txt", 'git commit -m "a1"', "edit a.txt", 'git commit -am "a2"', "git push -u origin f", "gh pr create"]).repo;
    r = step(r, "gh pr merge f --squash").repo;
    const main = r.remote.branches.main;
    expect(r.commits[main].parents).toHaveLength(1);
    expect(r.commits[main].message).toBe("a2 (#1)");
    expect(r.known[main]).toBeUndefined();
    r = play(["git switch main", "git pull"], r).repo;
    expect(headId(r)).toBe(main);
  });

  it("push --delete removes the remote branch", () => {
    const r = play(["git switch -c f", "edit a.txt", "git add a.txt", 'git commit -m "a"', "git push -u origin f", "git push origin --delete f"]).repo;
    expect(r.remote.branches.f).toBeUndefined();
    expect(r.tracking.f).toBeUndefined();
  });
});

describe("layout", () => {
  it("keeps main on lane 0 and never stacks two commits on one spot", () => {
    const { repo } = play([
      ...SCENARIOS.find((s) => s.slug === "branch-and-merge")!.steps.map((s) => s.cmd),
      "teammate push",
      "git fetch",
    ]);
    for (const g of [layout(localView(repo)), layout(remoteView(repo))]) {
      const spots = new Set(g.nodes.map((n) => `${n.x},${n.y}`));
      expect(spots.size).toBe(g.nodes.length);
      for (const n of g.nodes) {
        expect(n.x).toBeLessThanOrEqual(g.width);
        expect(n.y).toBeLessThanOrEqual(g.height);
      }
    }
    const local = layout(localView(repo));
    for (const id of ancestors(repo, repo.branches.main)) {
      if (repo.commits[id].parents.length < 2 && id === repo.branches.main) expect(local.nodes.find((n) => n.id === id)?.lane).toBe(0);
    }
  });
});

describe("safety", () => {
  it("never mutates the input repo", () => {
    const r = initialRepo();
    const snapshot = JSON.stringify(r);
    run(r, "edit README.md");
    run(r, "git commit -am x");
    expect(JSON.stringify(r)).toBe(snapshot);
  });

  it("rejects unknown commands without changing state", () => {
    const r = initialRepo();
    expect(run(r, "rm -rf /").repo).toBe(r);
    expect(run(r, "git frobnicate").lines.some((l) => l.kind === "err")).toBe(true);
  });
});
