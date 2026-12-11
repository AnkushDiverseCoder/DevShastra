/**
 * The Git and GitHub cheat sheet. Every flag here is checked against the installed Git and gh
 * manuals by `scripts/verify-git-cheatsheet.mjs`, and every link by page title.
 *
 * `docs`: "git-<cmd>" → git-scm.com/docs, "gh_<cmd>" → cli.github.com/manual, or a full URL.
 */
export interface CsEntry {
  cmd: string;
  does: string;
  docs: string;
  warn?: string;
  lesson?: string;
}

export interface CsGroup {
  id: string;
  title: string;
  lesson?: string;
  entries: CsEntry[];
}

export interface Recipe {
  id: string;
  title: string;
  when: string;
  steps: { cmd: string; why: string }[];
  docs: string;
  lesson?: string;
}

export function docsUrl(d: string): string {
  if (d.startsWith("http")) return d;
  if (d.startsWith("gh_") || d === "gh") return `https://cli.github.com/manual/${d}`;
  return `https://git-scm.com/docs/${d}`;
}

const GH = "https://docs.github.com/en";
const REWRITES = "Rewrites history. Only for commits you haven't pushed, or a branch only you use.";

export const GROUPS: CsGroup[] = [
  {
    id: "setup",
    title: "Set up Git",
    entries: [
      { cmd: "git --version", does: "Show the installed Git version.", docs: "git" },
      { cmd: 'git config --global user.name "Your Name"', does: "Set the name recorded in your commits.", docs: "git-config" },
      {
        cmd: 'git config --global user.email "you@example.com"',
        does: "Set the email recorded in your commits. GitHub's noreply address keeps your real one private.",
        docs: `${GH}/account-and-profile/setting-up-and-managing-your-personal-account-on-github/managing-email-preferences/setting-your-commit-email-address`,
      },
      { cmd: "git config --global init.defaultBranch main", does: "Name the first branch main in new repositories.", docs: "git-config" },
      { cmd: 'git config --global core.editor "code --wait"', does: "Use VS Code for commit messages and interactive rebase.", docs: "git-config" },
      { cmd: "git config --global pull.rebase true", does: "Make git pull rebase your commits instead of merging.", docs: "git-config" },
      { cmd: 'git config --global alias.lg "log --oneline --graph --all"', does: "Create a shortcut, so git lg prints the whole graph.", docs: "git-config" },
      { cmd: "git config --list --show-origin", does: "List every setting and the file it comes from.", docs: "git-config" },
      { cmd: "git config --global --edit", does: "Open your global settings file in the editor.", docs: "git-config" },
      { cmd: "git help <command>", does: "Open the full manual for a command.", docs: "git-help" },
      { cmd: "git <command> -h", does: "Print a short usage summary.", docs: "git-help" },
    ],
  },
  {
    id: "start",
    title: "Start a repository",
    entries: [
      { cmd: "git init", does: "Turn the current folder into a Git repository.", docs: "git-init" },
      { cmd: "git init <folder>", does: "Create a new folder with an empty repository in it.", docs: "git-init" },
      { cmd: "git clone <url>", does: "Copy a repository with its full history. The source becomes the remote origin.", docs: "git-clone" },
      { cmd: "git clone <url> <folder>", does: "Clone into a folder with a name you choose.", docs: "git-clone" },
      { cmd: "git clone --depth 1 <url>", does: "Shallow clone: only the latest commit. Fast, but no history.", docs: "git-clone" },
      { cmd: "git clone --branch <name> <url>", does: "Clone and check out a given branch or tag.", docs: "git-clone" },
      { cmd: "git clone --recurse-submodules <url>", does: "Clone and also fetch every submodule.", docs: "git-clone" },
    ],
  },
  {
    id: "commit",
    title: "Stage and commit",
    lesson: "three-areas",
    entries: [
      { cmd: "git status", does: "Show the branch, staged changes, unstaged changes and untracked files.", docs: "git-status", lesson: "three-areas" },
      { cmd: "git status -s", does: "Short status: one line per file, staged column then unstaged column.", docs: "git-status" },
      { cmd: "git add <file>", does: "Stage a file: copy its current content to the staging area.", docs: "git-add", lesson: "three-areas" },
      { cmd: "git add .", does: "Stage every change (new, modified, deleted) in this folder and below.", docs: "git-add" },
      { cmd: "git add -A", does: "Stage every change in the whole repository.", docs: "git-add" },
      { cmd: "git add -u", does: "Stage changes to tracked files only; new files stay untracked.", docs: "git-add" },
      { cmd: "git add -p", does: "Review each change (hunk) and choose which ones to stage.", docs: "git-add" },
      { cmd: 'git commit -m "message"', does: "Save the staging area as a new commit.", docs: "git-commit", lesson: "three-areas" },
      { cmd: 'git commit -am "message"', does: "Stage changed tracked files and commit in one step. New files are not included.", docs: "git-commit" },
      { cmd: 'git commit --amend -m "message"', does: "Replace the last commit with a new one: new message, plus anything staged.", docs: "git-commit", warn: REWRITES },
      { cmd: "git commit --amend --no-edit", does: "Add the staged changes to the last commit and keep its message.", docs: "git-commit", warn: REWRITES },
      { cmd: 'git commit --allow-empty -m "message"', does: "Commit with no changes, for example to re-run CI.", docs: "git-commit" },
      { cmd: "git rm <file>", does: "Delete a file and stage the deletion.", docs: "git-rm" },
      { cmd: "git rm --cached <file>", does: "Stop tracking a file but keep it on disk.", docs: "git-rm" },
      { cmd: "git mv <old> <new>", does: "Rename or move a file and stage the change.", docs: "git-mv" },
    ],
  },
  {
    id: "history",
    title: "See changes and history",
    entries: [
      { cmd: "git diff", does: "Unstaged changes: working directory compared with the staging area.", docs: "git-diff" },
      { cmd: "git diff --staged", does: "Staged changes: what the next commit will contain. Same as --cached.", docs: "git-diff" },
      { cmd: "git diff HEAD", does: "Every change since the last commit, staged or not.", docs: "git-diff" },
      { cmd: "git diff main feature", does: "Compare the latest commits of two branches.", docs: "git-diff" },
      { cmd: "git diff main...feature", does: "What feature changed since it split from main (three dots: from the merge base).", docs: "git-diff" },
      { cmd: "git diff --stat", does: "Summary: which files changed and how many lines.", docs: "git-diff" },
      { cmd: "git log", does: "Commit history of the current branch, newest first.", docs: "git-log" },
      { cmd: "git log --oneline", does: "One line per commit: short id and message.", docs: "git-log", lesson: "rebase" },
      { cmd: "git log --oneline --graph --all", does: "Every branch as a text graph.", docs: "git-log" },
      { cmd: "git log -p <file>", does: "Each commit that touched a file, with its changes.", docs: "git-log" },
      { cmd: "git log --stat", does: "Each commit with the files it changed.", docs: "git-log" },
      { cmd: "git log -5", does: "Only the last 5 commits.", docs: "git-log" },
      { cmd: 'git log --author="name"', does: "Commits by one author.", docs: "git-log" },
      { cmd: 'git log --since="2 weeks ago"', does: "Commits from a time period.", docs: "git-log" },
      { cmd: 'git log --grep="fix"', does: "Commits whose message matches a pattern.", docs: "git-log" },
      { cmd: 'git log -S "text"', does: "Commits that added or removed this text (the pickaxe).", docs: "git-log" },
      { cmd: "git log main..feature", does: "Commits on feature that are not on main.", docs: "gitrevisions" },
      { cmd: "git log --follow <file>", does: "History of a file, across renames.", docs: "git-log" },
      { cmd: "git show <commit>", does: "A commit's message and changes.", docs: "git-show", lesson: "cherry-pick" },
      { cmd: "git show <commit>:<file>", does: "A file exactly as it was in that commit.", docs: "git-show" },
      { cmd: "git blame <file>", does: "Who last changed each line, and in which commit.", docs: "git-blame" },
      { cmd: "git blame -L 10,20 <file>", does: "Blame only lines 10 to 20.", docs: "git-blame" },
      { cmd: "git shortlog -sn", does: "Number of commits per author.", docs: "git-shortlog" },
      { cmd: "git reflog", does: "Every position HEAD has had, including commits no branch points to.", docs: "git-reflog", lesson: "undo" },
      { cmd: "git describe --tags", does: "Name a commit by its nearest tag, such as v1.2-3-gabc1234.", docs: "git-describe" },
      { cmd: 'git grep "text"', does: "Search tracked files for text.", docs: "git-grep" },
    ],
  },
  {
    id: "branches",
    title: "Branches",
    lesson: "branch-and-merge",
    entries: [
      { cmd: "git branch", does: "List local branches. * marks the current one.", docs: "git-branch" },
      { cmd: "git branch -a", does: "List local and remote-tracking branches.", docs: "git-branch" },
      { cmd: "git branch -vv", does: "List branches with their last commit and upstream.", docs: "git-branch" },
      { cmd: "git branch <name>", does: "Create a branch at the current commit. You stay where you are.", docs: "git-branch" },
      { cmd: "git branch <name> <commit>", does: "Create a branch at another commit.", docs: "git-branch", lesson: "detached-head" },
      { cmd: "git switch <branch>", does: "Move HEAD to a branch; your files change to match it.", docs: "git-switch", lesson: "branch-and-merge" },
      { cmd: "git switch -c <name>", does: "Create a branch and switch to it.", docs: "git-switch", lesson: "branch-and-merge" },
      { cmd: "git switch -", does: "Go back to the previous branch.", docs: "git-switch" },
      { cmd: "git switch --detach <commit>", does: "Look at an old commit. HEAD points at the commit, not a branch.", docs: "git-switch", lesson: "detached-head" },
      { cmd: "git checkout <branch>", does: "The older way to switch branches. Same as git switch.", docs: "git-checkout" },
      { cmd: "git checkout -b <name>", does: "The older way to create and switch. Same as git switch -c.", docs: "git-checkout" },
      { cmd: "git branch -m <new-name>", does: "Rename the current branch.", docs: "git-branch" },
      { cmd: "git branch -d <name>", does: "Delete a branch whose commits are merged.", docs: "git-branch", lesson: "branch-and-merge" },
      {
        cmd: "git branch -D <name>",
        does: "Delete a branch even if it is not merged.",
        docs: "git-branch",
        warn: "Its unmerged commits are then reachable only through the reflog.",
      },
      { cmd: "git branch --merged", does: "Branches already merged into the current one: safe to delete.", docs: "git-branch" },
      { cmd: "git branch --no-merged", does: "Branches with commits not yet merged into the current one.", docs: "git-branch" },
      { cmd: "git branch -u origin/<branch>", does: "Set the upstream of the current branch.", docs: "git-branch" },
    ],
  },
  {
    id: "integrate",
    title: "Merge, rebase, cherry-pick",
    entries: [
      { cmd: "git merge <branch>", does: "Bring another branch's commits into the current branch.", docs: "git-merge", lesson: "branch-and-merge" },
      { cmd: "git merge --no-ff <branch>", does: "Always create a merge commit, even when a fast-forward is possible.", docs: "git-merge" },
      { cmd: "git merge --ff-only <branch>", does: "Merge only if it is a fast-forward; otherwise stop.", docs: "git-merge" },
      { cmd: "git merge --squash <branch>", does: "Stage all of the branch's changes as one change. You then commit.", docs: "git-merge" },
      { cmd: "git merge --abort", does: "Stop a merge that hit conflicts and go back to before it.", docs: "git-merge", lesson: "merge-conflict" },
      { cmd: "git merge --continue", does: "Finish a merge after resolving conflicts (same as git commit).", docs: "git-merge", lesson: "merge-conflict" },
      { cmd: "git mergetool", does: "Open your configured merge tool on each conflicted file.", docs: "git-mergetool" },
      { cmd: "git rebase <branch>", does: "Replay your commits on top of another branch for a straight history.", docs: "git-rebase", warn: REWRITES, lesson: "rebase" },
      { cmd: "git rebase -i HEAD~3", does: "Edit the last 3 commits: reorder, squash, reword or drop them.", docs: "git-rebase", warn: REWRITES },
      { cmd: "git rebase --continue", does: "Continue after fixing a conflict and staging the fix.", docs: "git-rebase" },
      { cmd: "git rebase --skip", does: "Drop the commit that conflicts and continue.", docs: "git-rebase" },
      { cmd: "git rebase --abort", does: "Stop the rebase and return to where you started.", docs: "git-rebase" },
      { cmd: "git rebase --onto <new-base> <old-base>", does: "Move the commits after old-base so they sit on new-base.", docs: "git-rebase", warn: REWRITES },
      { cmd: "git cherry-pick <commit>", does: "Copy one commit's change onto the current branch as a new commit.", docs: "git-cherry-pick", lesson: "cherry-pick" },
      { cmd: "git cherry-pick <a>..<b>", does: "Copy every commit after a, up to and including b.", docs: "git-cherry-pick" },
      { cmd: "git cherry-pick --no-commit <commit>", does: "Apply the change to your files without committing.", docs: "git-cherry-pick" },
      { cmd: "git cherry-pick --abort", does: "Stop a cherry-pick that hit a conflict.", docs: "git-cherry-pick" },
    ],
  },
  {
    id: "undo",
    title: "Undo",
    lesson: "undo",
    entries: [
      { cmd: "git restore <file>", does: "Discard unstaged changes to a file.", docs: "git-restore", warn: "The discarded edits cannot be recovered.", lesson: "undo" },
      { cmd: "git restore --staged <file>", does: "Unstage a file. Your edits stay in the file.", docs: "git-restore" },
      { cmd: "git restore --source=<commit> <file>", does: "Bring back a file as it was in an older commit.", docs: "git-restore" },
      { cmd: "git reset <file>", does: "Unstage a file (same as git restore --staged).", docs: "git-reset" },
      { cmd: "git reset --soft HEAD~1", does: "Undo the last commit; its changes stay staged.", docs: "git-reset", warn: REWRITES, lesson: "undo" },
      { cmd: "git reset HEAD~1", does: "Undo the last commit; its changes stay in your files, unstaged (--mixed).", docs: "git-reset", warn: REWRITES },
      {
        cmd: "git reset --hard HEAD~1",
        does: "Undo the last commit and throw away its changes.",
        docs: "git-reset",
        warn: "Uncommitted work is lost for good. Committed work stays in the reflog for a while.",
        lesson: "undo",
      },
      { cmd: "git reset --hard origin/main", does: "Make your branch and files match GitHub's main exactly.", docs: "git-reset", warn: "Your local commits and uncommitted changes on this branch are dropped." },
      { cmd: "git reset --hard HEAD@{1}", does: "Go back to where HEAD was one move ago (undo a reset or rebase).", docs: "git-reset", lesson: "undo" },
      { cmd: "git revert <commit>", does: "Make a new commit that undoes a commit. Safe for pushed commits.", docs: "git-revert", lesson: "undo" },
      { cmd: "git revert -m 1 <merge-commit>", does: "Undo a merge, keeping the side of its first parent.", docs: "git-revert" },
      { cmd: "git clean -n", does: "Preview which untracked files git clean would delete.", docs: "git-clean" },
      { cmd: "git clean -fd", does: "Delete untracked files and folders.", docs: "git-clean", warn: "Deleted files do not go to the trash." },
    ],
  },
  {
    id: "stash",
    title: "Stash",
    lesson: "stash",
    entries: [
      { cmd: "git stash", does: "Save uncommitted changes to tracked files and clean your working directory.", docs: "git-stash", lesson: "stash" },
      { cmd: 'git stash push -m "message"', does: "Stash with a description.", docs: "git-stash" },
      { cmd: "git stash -u", does: "Also stash untracked files.", docs: "git-stash" },
      { cmd: "git stash push <file>", does: "Stash only the given files.", docs: "git-stash" },
      { cmd: "git stash list", does: "List stashes: stash@{0} is the newest.", docs: "git-stash", lesson: "stash" },
      { cmd: "git stash show -p stash@{0}", does: "Show the changes inside a stash.", docs: "git-stash" },
      { cmd: "git stash pop", does: "Apply the newest stash and remove it from the list.", docs: "git-stash", lesson: "stash" },
      { cmd: "git stash apply stash@{1}", does: "Apply a stash and keep it in the list.", docs: "git-stash" },
      { cmd: "git stash drop stash@{1}", does: "Delete one stash.", docs: "git-stash" },
      { cmd: "git stash clear", does: "Delete every stash.", docs: "git-stash", warn: "Stashes deleted this way are very hard to recover." },
      { cmd: "git stash branch <name>", does: "Create a branch at the stash's starting commit and apply the stash there.", docs: "git-stash" },
    ],
  },
  {
    id: "remote",
    title: "Remotes: push, fetch, pull",
    lesson: "github-flow",
    entries: [
      { cmd: "git remote -v", does: "List remotes and their URLs.", docs: "git-remote" },
      { cmd: "git remote add origin <url>", does: "Connect your repository to one on GitHub.", docs: "git-remote" },
      { cmd: "git remote add upstream <url>", does: "In a fork, add the original repository as upstream.", docs: "git-remote" },
      { cmd: "git remote set-url origin <url>", does: "Change a remote's URL, for example from HTTPS to SSH.", docs: "git-remote" },
      { cmd: "git remote rename <old> <new>", does: "Rename a remote.", docs: "git-remote" },
      { cmd: "git remote remove <name>", does: "Remove a remote and its remote-tracking branches.", docs: "git-remote" },
      { cmd: "git remote show origin", does: "Details about a remote: URLs, branches, upstreams.", docs: "git-remote" },
      { cmd: "git fetch", does: "Download new commits and move origin/* labels. Your own branches do not move.", docs: "git-fetch", lesson: "sync-conflicts" },
      { cmd: "git fetch --prune", does: "Fetch, and delete origin/* labels for branches deleted on GitHub.", docs: "git-fetch" },
      { cmd: "git fetch --all", does: "Fetch from every remote.", docs: "git-fetch" },
      { cmd: "git pull", does: "Fetch, then merge (or rebase) the upstream branch into yours.", docs: "git-pull", lesson: "github-flow" },
      { cmd: "git pull --rebase", does: "Fetch, then replay your local commits on top of the remote ones.", docs: "git-pull", lesson: "sync-conflicts" },
      { cmd: "git pull --ff-only", does: "Pull only if it is a fast-forward; otherwise stop.", docs: "git-pull" },
      { cmd: "git push", does: "Upload your commits to the branch's upstream on GitHub.", docs: "git-push", lesson: "github-flow" },
      { cmd: "git push -u origin <branch>", does: "First push of a new branch. -u remembers origin/<branch> as its upstream.", docs: "git-push", lesson: "github-flow" },
      { cmd: "git push origin HEAD", does: "Push the current branch to a branch of the same name.", docs: "git-push" },
      {
        cmd: "git push --force-with-lease",
        does: "Force-push only if GitHub's branch is still where your last fetch saw it.",
        docs: "git-push",
        warn: "Still replaces the remote branch. Use after a rebase of your own branch, never on main.",
      },
      { cmd: "git push --force", does: "Overwrite the remote branch with yours.", docs: "git-push", warn: "Deletes commits others pushed. Prefer --force-with-lease." },
      { cmd: "git push origin --delete <branch>", does: "Delete a branch on GitHub.", docs: "git-push" },
    ],
  },
  {
    id: "tags",
    title: "Tags and releases",
    lesson: "tags",
    entries: [
      { cmd: "git tag", does: "List tags.", docs: "git-tag" },
      { cmd: 'git tag -l "v1.*"', does: "List tags that match a pattern.", docs: "git-tag" },
      { cmd: "git tag v1.0", does: "Lightweight tag: a fixed name for the current commit.", docs: "git-tag" },
      { cmd: 'git tag -a v1.0 -m "First release"', does: "Annotated tag: also stores a message, author and date. Use these for releases.", docs: "git-tag", lesson: "tags" },
      { cmd: "git tag -a v1.0 <commit>", does: "Tag an older commit.", docs: "git-tag" },
      { cmd: "git push origin v1.0", does: "Push one tag. Tags are not pushed with branches.", docs: "git-push", lesson: "tags" },
      { cmd: "git push origin --tags", does: "Push all your tags.", docs: "git-push" },
      { cmd: "git tag -d v1.0", does: "Delete a tag locally.", docs: "git-tag" },
      { cmd: "git push origin --delete v1.0", does: "Delete a tag on GitHub.", docs: "git-push" },
    ],
  },
  {
    id: "power",
    title: "Debug and power tools",
    entries: [
      { cmd: "git bisect start", does: "Start a binary search for the commit that introduced a bug.", docs: "git-bisect" },
      { cmd: "git bisect bad", does: "Mark the current commit as broken.", docs: "git-bisect" },
      { cmd: "git bisect good <commit>", does: "Mark a commit as working. Git checks out the middle commit to test next.", docs: "git-bisect" },
      { cmd: "git bisect run <script>", does: "Let a test script mark good and bad automatically.", docs: "git-bisect" },
      { cmd: "git bisect reset", does: "End the search and return to where you started.", docs: "git-bisect" },
      { cmd: "git worktree add ../hotfix hotfix", does: "Check out another branch in a second folder, without stashing.", docs: "git-worktree" },
      { cmd: "git worktree list", does: "List your worktrees.", docs: "git-worktree" },
      { cmd: "git worktree remove ../hotfix", does: "Remove a worktree folder.", docs: "git-worktree" },
      { cmd: "git submodule add <url> <path>", does: "Include another repository inside this one at a fixed commit.", docs: "git-submodule" },
      { cmd: "git submodule update --init --recursive", does: "Fetch and check out every submodule after cloning.", docs: "git-submodule" },
      { cmd: "git sparse-checkout set <folder>", does: "Check out only some folders of a large repository.", docs: "git-sparse-checkout" },
      { cmd: "git archive --format=zip -o out.zip HEAD", does: "Export the files of a commit as a zip, without the .git folder.", docs: "git-archive" },
      { cmd: "git rev-parse HEAD", does: "Print the full id of a revision.", docs: "git-rev-parse" },
      { cmd: "git cat-file -p <commit>", does: "Show a raw Git object: a commit's tree, parents and message.", docs: "git-cat-file" },
      { cmd: "git ls-files", does: "List the files Git tracks.", docs: "git-ls-files" },
      { cmd: "git check-ignore -v <file>", does: "Show which .gitignore rule ignores a file.", docs: "git-check-ignore" },
      { cmd: "git status --ignored", does: "Show ignored files too.", docs: "git-status" },
      { cmd: "git rm -r --cached <folder>", does: "Stop tracking a folder you have just added to .gitignore.", docs: "git-rm" },
      { cmd: "git config --global rerere.enabled true", does: "Remember how you resolved a conflict and reuse it next time.", docs: "git-rerere" },
      { cmd: "git gc", does: "Clean up and compress the repository's storage.", docs: "git-gc" },
      { cmd: "git fsck", does: "Check the repository for damage and find unreachable objects.", docs: "git-fsck" },
    ],
  },
  {
    id: "gh",
    title: "GitHub CLI (gh)",
    entries: [
      { cmd: "gh auth login", does: "Sign in to GitHub from the terminal.", docs: "gh_auth_login" },
      { cmd: "gh auth status", does: "Show which account you are signed in with.", docs: "gh_auth_status" },
      { cmd: "gh repo create <name> --public --source=. --push", does: "Create a GitHub repository from this folder and push it.", docs: "gh_repo_create" },
      { cmd: "gh repo clone <owner>/<repo>", does: "Clone a repository by its GitHub name.", docs: "gh_repo_clone" },
      { cmd: "gh repo fork --clone", does: "Fork the current repository to your account and clone the fork.", docs: "gh_repo_fork" },
      { cmd: "gh repo view --web", does: "Open the repository on github.com.", docs: "gh_repo_view" },
      { cmd: "gh pr create --fill", does: "Open a pull request, using your commits for the title and body.", docs: "gh_pr_create", lesson: "github-flow" },
      { cmd: "gh pr create --draft", does: "Open a draft pull request: visible but not ready to merge.", docs: "gh_pr_create" },
      { cmd: "gh pr list", does: "List open pull requests.", docs: "gh_pr_list" },
      { cmd: "gh pr status", does: "Your pull requests and the ones waiting for your review.", docs: "gh_pr_status" },
      { cmd: "gh pr checkout <number>", does: "Check out a pull request's branch locally.", docs: "gh_pr_checkout" },
      { cmd: "gh pr view --web", does: "Open the pull request for the current branch on github.com.", docs: "gh_pr_view" },
      { cmd: "gh pr diff", does: "Show the pull request's changes.", docs: "gh_pr_diff" },
      { cmd: "gh pr checks", does: "Show the CI checks of the pull request.", docs: "gh_pr_checks" },
      { cmd: "gh pr review --approve", does: "Approve a pull request.", docs: "gh_pr_review" },
      { cmd: 'gh pr review --request-changes -b "comment"', does: "Ask for changes, with a comment.", docs: "gh_pr_review" },
      { cmd: "gh pr merge --squash --delete-branch", does: "Squash-merge the pull request and delete its branch.", docs: "gh_pr_merge", lesson: "github-flow" },
      { cmd: "gh issue create", does: "Open an issue.", docs: "gh_issue_create" },
      { cmd: "gh issue list --assignee @me", does: "Issues assigned to you.", docs: "gh_issue_list" },
      { cmd: "gh issue close <number>", does: "Close an issue.", docs: "gh_issue_close" },
      { cmd: "gh run list", does: "Recent GitHub Actions runs.", docs: "gh_run_list" },
      { cmd: "gh run watch", does: "Follow a running workflow until it finishes.", docs: "gh_run_watch" },
      { cmd: "gh run view --log-failed", does: "Show the logs of the failed steps of a run.", docs: "gh_run_view" },
      { cmd: "gh workflow run <workflow>", does: "Start a workflow that has a workflow_dispatch trigger.", docs: "gh_workflow_run" },
      { cmd: "gh release create v1.0 --generate-notes", does: "Publish a release for a tag, with notes generated from merged PRs.", docs: "gh_release_create" },
      { cmd: "gh browse", does: "Open the repository in the browser.", docs: "gh_browse" },
    ],
  },
  {
    id: "github",
    title: "GitHub essentials",
    entries: [
      {
        cmd: 'ssh-keygen -t ed25519 -C "you@example.com"',
        does: "Create an SSH key. Add the public key to GitHub to push without a password.",
        docs: `${GH}/authentication/connecting-to-github-with-ssh/generating-a-new-ssh-key-and-adding-it-to-the-ssh-agent`,
      },
      { cmd: "ssh -T git@github.com", does: "Test your SSH connection to GitHub.", docs: `${GH}/authentication/connecting-to-github-with-ssh/testing-your-ssh-connection` },
      {
        cmd: "Closes #12",
        does: "Written in a pull request description, closes issue 12 when the PR is merged into the default branch.",
        docs: `${GH}/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue`,
      },
      {
        cmd: "Merge commit · Squash · Rebase",
        does: "GitHub's three ways to merge a PR: keep every commit plus a merge commit, combine into one commit, or replay the commits.",
        docs: `${GH}/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/about-merge-methods-on-github`,
      },
      {
        cmd: ".github/workflows/ci.yml",
        does: "A GitHub Actions workflow: jobs that run on push or pull request, such as tests.",
        docs: `${GH}/actions/get-started/quickstart`,
      },
      {
        cmd: ".github/CODEOWNERS",
        does: "Names the people or teams asked to review changes to each path.",
        docs: `${GH}/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners`,
      },
      {
        cmd: "Branch protection rules",
        does: "Require reviews and passing checks before anything merges into main.",
        docs: `${GH}/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches`,
      },
      { cmd: ".gitignore", does: "Lists files Git should not track: build output, logs, secrets.", docs: "gitignore" },
    ],
  },
];

export const IGNORE_PATTERNS: { pattern: string; means: string }[] = [
  { pattern: "*.log", means: "every file ending in .log, in any folder" },
  { pattern: "build/", means: "every folder named build, and everything in it" },
  { pattern: "/config.local", means: "only config.local at the top of the repository" },
  { pattern: "!keep.log", means: "do track keep.log, even though *.log is ignored" },
  { pattern: "docs/**/*.pdf", means: "PDFs anywhere under docs" },
  { pattern: ".env", means: "your secrets file: never commit it" },
];

export const RECIPES: Recipe[] = [
  {
    id: "feature-pr",
    title: "Feature branch to pull request",
    when: "The everyday GitHub flow.",
    steps: [
      { cmd: "git switch main && git pull", why: "Start from the latest main." },
      { cmd: "git switch -c feature/login", why: "One branch per change." },
      { cmd: "git add -A && git commit -m \"Add login form\"", why: "Commit in small steps." },
      { cmd: "git push -u origin feature/login", why: "Publish the branch." },
      { cmd: "gh pr create --fill", why: "Open the pull request for review." },
    ],
    docs: `${GH}/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/about-pull-requests`,
    lesson: "github-flow",
  },
  {
    id: "update-branch",
    title: "Update your branch with the latest main",
    when: "main moved on while you worked.",
    steps: [
      { cmd: "git fetch", why: "Get the latest origin/main." },
      { cmd: "git rebase origin/main", why: "Replay your commits on top. Or git merge origin/main to keep history as it is." },
      { cmd: "git push --force-with-lease", why: "Only after a rebase, and only on your own branch." },
    ],
    docs: "git-rebase",
    lesson: "sync-conflicts",
  },
  {
    id: "undo-local",
    title: "Undo the last commit (not pushed)",
    when: "You committed too early or on the wrong files.",
    steps: [
      { cmd: "git reset --soft HEAD~1", why: "The commit is gone; its changes stay staged." },
      { cmd: "git restore --staged <file>", why: "Unstage what shouldn't be in it." },
      { cmd: "git commit -m \"Better commit\"", why: "Commit again." },
    ],
    docs: "git-reset",
    lesson: "undo",
  },
  {
    id: "undo-pushed",
    title: "Undo a pushed commit",
    when: "The bad commit is already on GitHub.",
    steps: [
      { cmd: "git revert <commit>", why: "A new commit that undoes it. Nobody's history breaks." },
      { cmd: "git push", why: "Publish the undo." },
    ],
    docs: "git-revert",
    lesson: "undo",
  },
  {
    id: "fix-message",
    title: "Fix the last commit message (not pushed)",
    when: "A typo in the message, or a forgotten file.",
    steps: [
      { cmd: "git add <forgotten-file>", why: "Optional: stage anything you forgot." },
      { cmd: "git commit --amend -m \"Correct message\"", why: "Replaces the last commit." },
    ],
    docs: "git-commit",
  },
  {
    id: "recover",
    title: "Recover a lost commit or deleted branch",
    when: "After reset --hard, a bad rebase or branch -D.",
    steps: [
      { cmd: "git reflog", why: "Find the commit id from before the mistake." },
      { cmd: "git branch rescued <commit>", why: "Give it a branch, so it is safe again." },
    ],
    docs: "git-reflog",
    lesson: "detached-head",
  },
  {
    id: "conflict",
    title: "Resolve a merge conflict",
    when: "git merge or git pull stopped with CONFLICT.",
    steps: [
      { cmd: "git status", why: "Lists the files under Unmerged paths." },
      { cmd: "(edit each file)", why: "Keep the right lines and delete the <<<<<<<, ======= and >>>>>>> markers." },
      { cmd: "git add <file>", why: "Marks the file as resolved." },
      { cmd: "git commit", why: "Finishes the merge. Or git merge --abort to give up." },
    ],
    docs: "git-merge",
    lesson: "merge-conflict",
  },
  {
    id: "wrong-branch",
    title: "Move commits made on main to a new branch (not pushed)",
    when: "You forgot to create a branch first.",
    steps: [
      { cmd: "git branch feature", why: "A new label on your latest commit keeps the work." },
      { cmd: "git reset --hard origin/main", why: "Put main back where GitHub has it." },
      { cmd: "git switch feature", why: "Continue on the branch." },
    ],
    docs: "git-reset",
  },
  {
    id: "squash-branch",
    title: "Squash your branch into one commit",
    when: "Before review, to replace many small commits with one.",
    steps: [
      { cmd: "git fetch", why: "Get the latest origin/main." },
      { cmd: "git reset --soft $(git merge-base HEAD origin/main)", why: "Undo the branch's commits; keep all their changes staged." },
      { cmd: "git commit -m \"Add login\"", why: "One commit with everything." },
      { cmd: "git push --force-with-lease", why: "Your own branch only." },
    ],
    docs: "git-merge-base",
  },
  {
    id: "sync-fork",
    title: "Sync a fork with the original repository",
    when: "You contribute through a fork.",
    steps: [
      { cmd: "git remote add upstream <original-url>", why: "Once per clone." },
      { cmd: "git fetch upstream", why: "Get the original's latest commits." },
      { cmd: "git switch main && git merge upstream/main", why: "Bring them into your main." },
      { cmd: "git push", why: "Update your fork on GitHub." },
    ],
    docs: `${GH}/pull-requests/collaborating-with-pull-requests/working-with-forks/syncing-a-fork`,
  },
  {
    id: "untrack",
    title: "Stop tracking a file you just ignored",
    when: "A file was committed before it was added to .gitignore.",
    steps: [
      { cmd: "echo \".env\" >> .gitignore", why: "Ignore it from now on." },
      { cmd: "git rm --cached .env", why: "Untrack it; the file stays on disk." },
      { cmd: "git commit -m \"Stop tracking .env\"", why: "If it held secrets, rotate them: they are still in history." },
    ],
    docs: "gitignore",
  },
  {
    id: "bisect",
    title: "Find the commit that broke something",
    when: "It worked in v1.0 and is broken now.",
    steps: [
      { cmd: "git bisect start", why: "Begin the search." },
      { cmd: "git bisect bad", why: "The current commit is broken." },
      { cmd: "git bisect good v1.0", why: "This one worked. Git checks out the middle." },
      { cmd: "git bisect good   (or bad)", why: "Test and answer until Git names the first bad commit." },
      { cmd: "git bisect reset", why: "Return to where you started." },
    ],
    docs: "git-bisect",
  },
];

export const ENTRY_COUNT = GROUPS.reduce((n, g) => n + g.entries.length, 0);
