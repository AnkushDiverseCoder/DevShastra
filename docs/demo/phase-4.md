# Phase 4 demo: the learning loop

Start the API and the web app (see the README). About 15 minutes. Step 1 needs a signed-in learner; the rest also work as a guest (a guest keeps everything in the browser).

## 1. Checkpoints and the gate (3 min)

1. Sign in and open http://localhost:3000/learn/database/intermediate. The page reads "Pass the Basic checkpoint to open it." with a button to that checkpoint, and another to skip ahead with the Intermediate checkpoint.
2. Its practice and problem APIs answer 403 "Level locked" until then.
3. Open the Basic checkpoint. The header reads `N questions · about M min · pass mark 70%`.
4. Answer a few wrong and submit. The result shows your score, the topics you missed and a link to retry.
5. Pass it. Intermediate opens. Sign out: a guest sees every level open.

## 2. Revision (3 min)

1. In any practice set, answer two questions wrong and rate a flashcard **Hard**.
2. Open http://localhost:3000/learn/revision. Those items are due. Answer one right: it moves out (next review in 1 day, then 6, then longer).
3. Answer one wrong again: it stays due tomorrow.
4. At the end, **Go over the N missed** repeats the misses without saving.

## 3. Study plan (3 min)

1. Open http://localhost:3000/learn/plan. Choose 1 hour a day, Database and Cloud Training, and a target date four weeks away. **Generate**.
2. The plan alternates the two tracks, keeps a revision slot each day, and says when the last task is.
3. Move a task to the next day, remove one, and reload: the changes stay (signed in, they are saved to your account).
4. Open http://localhost:3000/learn and http://localhost:3000/me: **Today** lists today's tasks. Finishing a lesson ticks its task.

## 4. Dashboard (2 min)

1. Open http://localhost:3000/me.
2. **Activity:** a year heat-map, the current and longest streak, and time spent.
3. **Readiness:** a meter per target (service company, product company, backend developer, bank exams), with coverage shown apart.
4. **Mastery** per level and **Topics** with accuracy; the weakest topics come first.

## 5. Cloud Training and the IAM evaluator (4 min)

1. Open http://localhost:3000/learn/cloud/basic: 5 lessons (cloud models, Regions and shared responsibility, IAM, EC2, S3 and billing), 2 practice sets, the mistakes page and a checkpoint.
2. Open http://localhost:3000/learn/cloud/intermediate/practice/iam-policy-puzzles. Each question shows a scenario as JSON. Answer **Denied** on the first one: right, because an explicit Deny wins.
3. Open http://localhost:3000/learn/iam-evaluator. Press each example: identity allow, explicit deny, boundary, SCP, bucket policy, TLS condition. Each shows the decision, why, and the statement that decided it.
4. Edit the JSON: change `"s3:GetObject"` to `"s3:PutObject"` in the request and press Ctrl+Enter (⌘+Enter on a Mac): Denied, nothing allows it.
5. Break the JSON: "Not valid JSON …". Use a role ARN as the principal: "request.principal must be an IAM user ARN".

Keyboard only: Tab moves through the example buttons, the scenario box and **Evaluate**; Enter runs them. The result is announced through a live region.

## Acceptance

Follow a generated plan for a week: each day, open **Today**, do the tasks, then the revision queue. Anything you got wrong comes back in revision on the next days.
