# Demo: Git and GitHub

1. Open `/git`. The stat strip shows about 200 commands, 12 recipes and 11 visual lessons.
2. Type `force` in **Search commands**. Two commands and two recipes stay; both commands carry a **Careful** note.
3. Clear the search, click **Undo** in the jump links, then **Try it** next to `git reset --soft HEAD~1`. The visualizer opens on the Undo lesson.
4. Press **Run step 1** until the lesson ends. After `git reset --hard HEAD~1` the dropped commit turns dashed (no branch points to it); `git reflog` finds it and `git reset --hard HEAD@{1}` brings it back.
5. Pick **Merge conflicts** in the Lesson list. Run the steps: the graph shows MERGING and the file table marks `README.md` as a conflict until `git add`.
6. Pick **Rejected push and pull --rebase**. Type the commands instead of pressing Run: `teammate push`, `edit README.md`, `git commit -am "x"`, `git push` (rejected), `git pull --rebase`, `git push`. The GitHub graph updates only after the push.
7. Choose **Free sandbox** and try anything, for example `git switch --detach HEAD`, `edit a.txt`, `git commit -am "lost?"`, `git switch main`. Git's warning about the left-behind commit appears.
8. Keyboard only: Tab to the terminal input, use ↑ and ↓ for history, and type `help` for the command list.
