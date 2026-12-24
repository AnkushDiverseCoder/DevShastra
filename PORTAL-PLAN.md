# DevShastra Learning Portal — Phase 0 Plan

**Status:** approved 11 Dec 2026. Phase 1 built 11 Dec 2026 (passkey and Google sign-in still to be tried by hand in a browser). Phase 2 built 11 Dec 2026 (3 DSA Basic problems). Phase 3 built 12 Dec 2026 (SQL on PGlite, Database Intermediate, REST sandbox, Java/C++ local runner, submit limits). Phase 4 built 13 Dec 2026 (checkpoints and the gate, SM-2 revision, study plan, dashboard, Cloud Basic and Intermediate, IAM evaluator). Phase 5 built 13 Dec 2026 (mock tests, composer, speed engine, aptitude track, banking mock). Phase 6 built 13 Dec 2026 (admin tracks and review queue, PWA, axe audit, performance pass, security fixes, export of mock attempts; the `/seed` importer was dropped).
**What it is:** a practice and progress layer on top of the DevShastra library. Learners can follow tracks from Basic to Interview-ready, practise every day, get instant feedback and take timed mock tests.

---

## 1. Decisions

| # | Question | Decision | Source |
|---|---|---|---|
| 1 | Where it lives | Extend DevShastra. The library stays as it is, and the portal is added as an opt-in layer. | You chose |
| 2 | Backend | Keep the Spring Boot 4.2 API on PostgreSQL. Next.js stays the frontend. | You chose |
| 3 | Seed files | Dropped 13 Dec 2026: there are no seed packs. All content is written from official docs and sources; you add your own material only after you have read and checked it. | You chose |
| 4 | Languages | Java, Python, JavaScript/TypeScript and C++ from day one. Every reference solution is run in all four. | You chose |
| 5 | Code execution | **Browser only for now.** JavaScript/TypeScript, Python and SQL run in the browser. Java and C++ show tested reference solutions with "run it locally" steps. A server judge can be added later behind the same `Runner` interface (optional Phase 7). | You chose |
| 6 | Accounts | Public sign-up with Google or a passkey (Windows PIN, phone, password manager). No passwords are stored, so no email service is needed. Guest mode keeps progress in the browser. | You chose |
| 7 | Priority | Portal phases alternate with Java topics. The 28 Dec 2026 milestone moves (see §9). | You chose |
| 8 | Gating | **Hard gate** for signed-in learners: the next level's lessons and practice stay locked until its checkpoint is passed. Guests and search engines see everything, so SEO is unaffected. | You chose |
| 9 | New tracks | **Database training** and **Cloud training** become full tracks, each with hands-on practice (see §3.1 and §3.2). | You asked |

### Rule changes to PLAN.md (applied)

| Old rule | New rule |
|---|---|
| No accounts, no practice tools, no streaks or study paths | The library stays free and open with no login. The portal adds optional accounts, practice, streaks and daily plans. |
| Questions start at Medium (15/20/15) | Library topic questions keep 15/20/15. Track practice items use the track levels (Basic → Interview-ready), so freshers have a starting point. |
| Progress is stored in the browser only | Guests keep progress in the browser. Signed-in learners sync it to the server. Export as JSON or CSV in both cases. |
| Java first | Concepts are explained once. Code is shown in 4 language tabs, and the Java depth stays where it is. |

---

## 2. Architecture

```
Browser
 ├─ Next.js "web" (Dokploy app)
 │   ├─ library + lesson pages: prerendered, cached ('use cache'), PWA offline cache
 │   ├─ practice UI: Monaco (lazy), MCQ/speed engine, mock-test shell
 │   ├─ in-browser runners (Web Workers):
 │   │     JS/TS → sandboxed worker · Python → Pyodide · SQL → PGlite (PostgreSQL in WASM)
 │   └─ /api/* proxy ─────────────┐
 │                                ▼
 ├─ Spring Boot "api" (Dokploy app)
 │   ├─ content (existing), learners, auth (Google OIDC + passkeys)
 │   ├─ attempts, progress, mistakes, SRS, plans, checkpoints, mocks
 │   ├─ grading: compares submitted outputs with expected outputs kept on the server
 │   ├─ REST sandbox: built in the browser instead (see below)
 │   └─ rate limits (in memory, per learner or IP), structured JSON logs
 │                                ▼
 └─ PostgreSQL (Dokploy database)
```

No user code ever runs on the server.

**Key choices and why**

- **One Runner interface.** `Runner { run(code, lang, input, limits) }` is implemented in the browser by `WorkerRunner` (JS/TS), `PyodideRunner` and `PGliteRunner`, each in a Web Worker with a time limit (the worker is killed when it runs over) and an output cap. A future server judge (Piston or Judge0) would be one more implementation; nothing else changes.
- **How grading works without a server judge.**
  - **Run** executes in the browser against the visible examples and custom input.
  - **Submit:** the browser fetches the hidden test *inputs*, runs the code, and posts the *outputs* to the API. The API compares them with the expected outputs, which never leave the server, and records per-test verdicts.
  - **SQL** works the same way: the result set is posted and compared on the server.
  - **MCQ-type answers:** in practice, answers ship with the set so feedback is instant, even offline. In checkpoints and mocks they are graded on the server.
  - **Trade-off:** a determined learner could see the hidden inputs in devtools, but not the expected outputs.
- **Java and C++ without a judge.** Problems show the verified reference solution, the full test files to download, and a one-command local runner script. The validator still runs all four languages in CI, so every solution is proven correct. Checkpoints and mocks use JS, Python or SQL for coding sections until a judge exists.
- **PGlite instead of SQLite.** The DB track teaches PostgreSQL, and PGlite is real Postgres compiled to WASM. Window functions, CTEs, `EXPLAIN` and JSONB all behave as they do in production. It is lazy-loaded about 3 MB gzipped and cached by the PWA.
- **Hard gate.** Lesson pages stay prerendered and public. For a signed-in learner below the required level, the page shows a lock screen with the checkpoint link instead of the lesson body. The API refuses practice attempts for locked levels, so the lock cannot be bypassed by calling the API directly.
- **Auth.** Spring Security OAuth2 Login (Google) plus the existing WebAuthn passkey flow, extended from admin to learners. Sessions use an HttpOnly, Secure, SameSite=Lax cookie with a CSRF token. Guest progress lives in IndexedDB and merges into the account on first sign-in.

---

## 3. Curriculum

Every track has 4 levels: **Basic, Intermediate, Advanced, Interview-ready**. Each level has:
- a roadmap page;
- lessons;
- practice sets;
- a checkpoint test (pass mark 70%, configurable per track);
- a "common mistakes" page.

The existing DevShastra sections are reused, not duplicated.

| # | Track | Built from | Notes |
|---|---|---|---|
| 1 | Programming foundations | new | Big-O, reading constraints, debugging |
| 2 | DSA | `dsa` section + visualizer | 20 patterns, coding problems in 4 languages |
| 3 | OOP and LLD | `oop` + `system-design` LLD | parking lot, library, ATM, payroll |
| 4 | Language deep dives | `java-core`, `javascript`, new `python` | output prediction and traps per language |
| 5 | **Database training** | new, expanded (§3.1) | replaces the plain "SQL + DBMS" track |
| 6 | Backend and REST | `full-stack-java` + new Node/Express | REST sandbox |
| 7 | Frontend | `react-nextjs` + new HTML/CSS/TS | |
| 8 | Tools and ops | `linux`, `docker`, `deployment`, new Git and CI/CD | |
| 9 | **Cloud training** | `aws`, expanded (§3.2) | |
| 10 | CS fundamentals | new | OS, networks, security basics |
| 11 | System design | `system-design` | LLD first, then HLD basics |
| 12 | Aptitude and verbal | new | speed engine |
| 13 | Exam packs | new, pluggable | banking pack first |
| 14 | Interview skills | `first-job` + new | STAR, project explanation, test time management |
| 15 | English for work and exams | `english` | how grammar works, passage reading and reasoning, descriptive writing (letters, emails, essays, précis, situations), 500 words |

### 3.1 Database training (new full track)

| Level | Covers | Hands-on practice |
|---|---|---|
| Basic | `SELECT`, filtering, sorting, joins (all 4), `GROUP BY`/`HAVING`, NULL logic, DDL, constraints, reading an ER diagram | `sql` problems run on PGlite with seeded schemas. The result is compared ignoring row order unless `ORDER BY` is asked. |
| Intermediate | subqueries (correlated), CTEs (recursive), window functions, junction tables, upserts, views, normalisation 1NF→BCNF, keys | schema-reading drills, "fix this query" `error_spotting`, normalisation exercises |
| Advanced | indexes (B-tree, hash, GIN, partial, covering), `EXPLAIN ANALYZE`, transactions and ACID, isolation levels with anomalies, MVCC, locking, deadlocks, partitioning, JSONB, query tuning | plan-reading tasks on PGlite, and step-through isolation labs: two scripted sessions shown side by side, each anomaly reproduced as Postgres documents it |
| Interview-ready | replication, backups/PITR, connection pooling, sharding, SQL vs NoSQL, MongoDB data modelling, Redis data structures and caching patterns, ORM N+1, migrations | scenario questions, MongoDB/Redis command drills, a downloadable Docker Compose lab for real Mongo and Redis |

**Sources:** PostgreSQL manual (the main source), MongoDB and Redis docs.
**Engines:** SQL problems target PostgreSQL. Where MySQL or Oracle differ (`LIMIT` vs `FETCH FIRST`, auto-increment, upsert syntax), an engine note explains the difference. Many service-company tests use MySQL.

### 3.2 Cloud training (new full track)

| Level | Covers | Hands-on practice |
|---|---|---|
| Basic | cloud models (IaaS/PaaS/SaaS), regions and AZs, shared responsibility, IAM basics, EC2, S3, pricing models, free tier and billing alarms | scenario MCQs, flashcards, "which service?" drills |
| Intermediate | VPC (subnets, route tables, security groups vs NACLs), load balancers, Auto Scaling, RDS/Aurora, DynamoDB, CloudFront, Route 53, IAM policies | **IAM policy evaluator** (decide allow or deny for a request against JSON policies, using AWS's documented evaluation logic), subnet/CIDR drills, CLI `fill_blank` |
| Advanced (built 13 Dec 2026) | Lambda (invocation, errors, concurrency, versions), API Gateway, DynamoDB for developers, SQS/SNS/EventBridge/Step Functions/Kinesis, caching, SDK credentials and retries, Cognito, KMS and ACM, secrets and config | 81 practice items, a 25-item checkpoint, common mistakes |
| Interview-ready (built 13 Dec 2026) | CloudFormation, SAM and CDK; CI/CD and deployment strategies; observability; ECS, Fargate and ECR; four labs (static site, serverless API with Cognito, Fargate app with RDS, GitHub OIDC deploys); exam strategy | 64 practice items, a 40-item checkpoint weighted like the exam, common mistakes |

**Goal (changed 13 Dec 2026):** enough to pass AWS Certified Developer - Associate (DVA-C02) and to build and deploy your own web apps on AWS. Advanced and Interview-ready follow the DVA-C02 exam guide, with original questions only. Terraform, the Well-Architected deep dive and the Azure/GCP service map are out of scope for now.

**Labs:** each lab runs on the learner's own AWS free tier. The first step of every lab is a billing alarm, and every lab ends with a cleanup script. Where possible, a lab also runs locally against an emulator. The emulator's licence and free features must be confirmed before we depend on one (see §8).
**Sources:** AWS documentation. AWS is the main cloud; Azure and GCP appear only in the service map.
**Prices** are date-stamped and link to the official pricing page, because they change.

---

## 4. Content model (in the repo, imported into PostgreSQL as today)

```
content/
├── languages.yaml              # java, python, javascript, typescript, cpp: id, label, Monaco id, Piston runtime, file name
├── tracks.yaml                 # track list, levels, pass marks, targets (service/MNC/product/banking)
├── tracks/<track>/
│   ├── track.yaml              # roadmap, level descriptions
│   ├── <level>/
│   │   ├── lessons/<NN-slug>.mdx       # front-matter below; may point to an existing library topic
│   │   ├── practice/<set>.yaml         # typed items
│   │   ├── checkpoint.yaml
│   │   └── mistakes.mdx
├── problems/NN-slug/
│   ├── problem.yaml            # statement, constraints, I/O format, examples (by test number), limits, hints[3], approach, complexity, tags
│   ├── tests/                  # 01.in/01.out … hidden; examples are listed in problem.yaml
│   ├── solutions/              # Main.java, solution.py, solution.js, solution.cpp (stdin → stdout)
│   └── solutions/Main.java  solution.py  solution.js  solution.cpp
├── sql/<slug>/                 # schema.sql, seed.sql, problem.yaml (expected result, accepted alternatives, explanation)
├── sandbox/<slug>.yaml         # (built differently: REST problems are problems/ with kind: rest, each test .in is the mock data as JSON)
├── mocks/<slug>.yaml           # sections, timers, negative marking
└── packs/banking/…             # exam packs
```

**Lesson front-matter:** `id, track, level, title, order, prerequisites[], estimated_minutes, tags[], docs[]`. (The `review` flag was removed on 24 Dec 2026.)

**MDX components:** `<CodeTabs>` (one tab per language, driven by `languages.yaml`), `<Callout>`, Mermaid, `<PredictOutput>`, plus the existing `<Sheet>`/`<Card>`.

**Practice item types** (Zod schemas in `web`, matching Java records in `api`, both generated from one JSON Schema):
- `mcq`
- `multi_select`
- `output_prediction`
- `error_spotting`
- `fill_blank`
- `coding`
- `sql`
- `rest_api`
- `speed_drill`
- `flashcard`
- `iam_policy` (new, for Cloud)

**Content validator** (`npm run content:validate`, also run in CI). It fails when:
- front-matter or an item breaks its schema;
- a prerequisite or a link points at nothing;
- a problem lacks a reference solution in any language listed in `languages.yaml`;
- a reference solution fails its own tests (run locally with JDK 21, Python 3.12, Node 22 and g++ in CI);
- a SQL reference query's result differs from the expected result on PGlite;
- a docs URL is missing.

The existing 15/20/15 publish rule for library topics stays in the API.

---

## 5. Data model (Flyway migrations in `api`)

```
learner(id, display_name, created_at, deleted_at)
auth_identity(learner_id, provider[google|passkey], subject, created_at)
passkey_credential(...)                      -- existing table, now linked to learner
guest_merge(learner_id, merged_at, items)    -- audit of guest → account merges

lesson_progress(learner_id, lesson_id, status, completed_at)
bookmark(learner_id, lesson_id) · note(learner_id, lesson_id, body, updated_at)

attempt(id, learner_id, item_id, item_type, lang, answer jsonb, verdict, score,
        time_ms, hints_used, context[practice|checkpoint|mock], mock_attempt_id, created_at)
test_result(attempt_id, test_no, verdict, runtime_ms, memory_kb)   -- per-test, coding only
mistake(id, learner_id, attempt_id, topic, note, created_at)
srs_card(learner_id, card_ref, ease, interval_days, reps, due_on)  -- SM-2; card_ref = flashcard or mistake

checkpoint_result(learner_id, track, level, score, passed, skipped, attempt_ids, created_at)
study_plan(id, learner_id, hours_per_day, tracks[], start_on, target_on)
plan_day(plan_id, day_on, items jsonb, done jsonb)

mock_test(id, slug, sections jsonb)          -- imported from content
mock_attempt(id, learner_id, mock_id, started_at, submitted_at, auto_submitted, section_times jsonb, score)

daily_activity(learner_id, day_on, seconds, attempts, correct)     -- streaks, heat-map, time spent
```

- Content tables (track, lesson, practice_item, problem, problem_test) extend the existing importer.
- `problem_test` holds the hidden tests. Inputs are served only at submit time to a signed-in learner; expected outputs are never exposed by any endpoint.
- Readiness score per target is a weighted mastery over the tracks that target weights. It is computed, not stored.
- Deleting an account hard-deletes the learner and cascades to every row.

---

## 6. Features by phase

Each phase ends with:
- tests, lint and type-check green;
- the validator passing;
- the build passing;
- an axe accessibility check on new pages;
- CLAUDE.md and the README updated;
- a demo script;
- a commit and push.

Topic work (Java Core 5→) alternates with phases.

| Phase | Delivers | Acceptance |
|---|---|---|
| **1 — MVP** | `CLAUDE.md`; learner accounts (Google, passkey, guest + merge); track/level/lesson pages with progress rings, mark complete, notes, bookmarks; MCQ, multi-select, output-prediction, fill-blank and flashcard practice; attempts and progress API; mistake notebook; content validator v1; GitHub Actions (lint, type-check, Vitest, JUnit, validate, build). First content: track skeletons for all 14 tracks, the DB-training Basic level. | Sign in, read a lesson, answer a practice set, see progress and mistakes. |
| **2 — Code** (built) | CodeMirror 6 (see 7) with a language selector, custom input, Run/Submit; JS/TS worker runner and Pyodide; hidden tests (browser-graded, practice only); 3-level hints (tracked); per-test results with clear compile/WA/TLE/RE messages; solutions unlock after an attempt. | Solve a DSA problem in JS or Python and get accurate pass/fail per test. |
| **3 — SQL and REST** (built) | PGlite SQL runner and the full DB-training Intermediate level; REST sandbox with paginated, nested, deterministic mock data (empty pages, `next` links); Java/C++ local-runner scripts and downloadable tests; rate limits on submit; graceful errors when a runner fails to load, with retry. | Solve SQL and REST problems with server-checked results. |

**Phase 3 as built (differences from the plan):** the REST sandbox runs in the browser, not at `/api/sandbox/*`. One mock engine (`web/public/runner/rest-mock.mjs`) serves `fetch` in the JS worker and a `requests` stand-in in Pyodide, and the same engine runs in `verify-solutions`. No user code and no learner requests reach the server; the API still grades the output hashes. Rate limits are a small in-memory limiter, not Bucket4j.

| **4 — Learning loop** (built) | Checkpoint gating (hard, for signed-in learners); daily plan generator (hours/day, tracks, target date → editable day-by-day plan, "today" on home); SM-2 revision queue from flashcards and mistakes; dashboard (mastery heat-map, streaks, time, accuracy by topic, weak topics, readiness per target). Cloud training Basic + Intermediate, including the IAM policy evaluator. | Follow a generated plan for a week; failed items return in revision. |
| **5 — Tests** (built) | Mock-test composer (coding, SQL, MCQ, aptitude); global and section timers; auto-submit; negative marking; post-test review with solutions and time per question; speed engine with seconds-per-question vs target by topic; aptitude and verbal items; the banking exam pack. | Take a full timed mock and review it. |
| **6 — Ship** | `/seed` importer with a "could not convert" report; admin area (preview, run validator, import/export content and progress); PWA (cached lessons and MCQ sets); accessibility audit; performance pass (mid-range phone); security review; deployment guide update; JSON/CSV progress export; account deletion. | Import your seed files; install the PWA; pass the audit. |
| **7 — Server judge (optional, later)** | Piston or Judge0 on its own host with strict CPU, memory, time, network and filesystem limits; `PistonRunner`; Java and C++ run on the site; Java/C++ coding sections in mocks. Only when you decide on a host. | Run and submit Java and C++ on the site. |

**Phase 4 as built (differences from the plan):** the plan generator runs in the browser and the API only stores the plan as JSON. Streaks, the heat-map, mastery and readiness are computed in the browser from `/api/me/stats` and the targets in `content/targets.yaml`. The IAM evaluator models one IAM user in one account (no roles, sessions, RCPs or cross-account requests) and rejects what it does not model.

**Phase 6 as built (differences from the plan):**
- **Dropped: the `/seed` importer.** There are no seed packs (decided 13 Dec 2026). Content comes only from official docs and sources, written into `content/` and checked by the loaders.
- **Admin:** tracks stay edited in git. `/admin/tracks` validates the folder (dry run) and reloads tracks and mocks without a restart. The review queue it first had was removed on 24 Dec 2026: everything is live without approval, and every content page ends with an AI-assisted note and its sources. There is no admin export or import of all learners' progress: learners export their own (JSON and CSV), and the database is backed up with PostgreSQL backups.
- **PWA:** a hand-written service worker (`web/public/sw.js`) instead of Serwist, so there is no new dependency. Pages are network first with a saved copy as fallback; each level has a *Save for offline* button. Checkpoints, mocks and code runs still need the network.
- **Audit:** axe (WCAG 2.2 AA + best practice) on one page of every type, light and dark: 0 violations. Performance measured on an emulated mid-range phone (4× CPU, slow 4G): LCP under 2.3 s, CLS under 0.1 on every page checked.
- **Security review:** request body limits (413), CSP/HSTS/Permissions-Policy/COOP headers, `npm audit` at 0 (Vitest 5). Checked and fine: the proxy's cookie allow-list and path check, the `next` redirect check, actuator exposure (health and info only), rendering of learner text, the composer's input limits, rate-limiter bounds.

**Phase 5 as built (differences from the plan):** mocks are content (`content/mocks/NN-slug.yaml`) that reference practice and checkpoint items or carry their own, so the same items feed practice and mocks. A composed mock is not stored: its id (`c-` + the spec with a seed) rebuilds the same questions on the server. The timer runs in the browser; the server takes the attempt's start time and flags a submission more than 2 minutes late. Coding sections take browser languages only (JS, TS, Python, SQL), so Java and C++ wait for Phase 7. Aptitude items are generated by `scripts/gen-aptitude.py` (fixed seed).

**Seed content I write** (all problems original):
- a skeleton for each of the 14 tracks;
- 10 lessons and 30 practice items each for DSA, Java Collections, Database training, REST APIs and Cloud training;
- one complete mock test;
- a Basic checkpoint for every track.

---

## 7. Stack additions

| Need | Choice | Why |
|---|---|---|
| Editor | CodeMirror 6 (changed from Monaco in Phase 2) | about a tenth of Monaco's size, no CDN, works on phones, screen-reader friendly |
| Python in browser | Pyodide in a module worker, self-hosted from `public/pyodide` | official CPython-on-WASM; no CDN |
| Grading | browser posts a SHA-256 of each normalised output; the API compares | expected outputs never leave the server; guest submissions stay small |
| SQL in browser | PGlite in a worker | real PostgreSQL semantics |
| Server judge | none for now; Piston later (Phase 7) | you chose browser-only execution |
| Unit tests | Vitest (web), JUnit 5 + Testcontainers (api) | Testcontainers is already the plan for the API |
| Local runners | `run.sh` / `run.ps1` per problem (javac/java, g++) | Java and C++ learners run hidden-test files locally |
| E2E | Playwright (already used for PDFs) | sign-in, lesson complete, run, submit, mock test |
| Rate limiting | Bucket4j | in-process, no Redis needed yet |
| PWA | Serwist | maintained successor to next-pwa |
| Errors | Spring Boot structured JSON logs + self-hosted GlitchTip (Sentry-compatible), or Sentry free tier | free |
| Schemas | one JSON Schema per item type → Zod (web) and Java records (api) | one source, no drift between the two |

---

## 8. Risks

| Risk | Mitigation |
|---|---|
| **Four languages doubles the verification work.** | Every solution is run by the validator in CI. Problems are only published when all four pass. |
| **The local machine lacks the toolchains.** Python is 3.9 (Pyodide uses 3.12+), and Docker is not installed (needed for Testcontainers and the Mongo/Redis lab). | Install Python 3.12 and Docker Desktop (or OrbStack) before Phase 2. |
| **No Java or C++ execution on the site** weakens the Java-first promise. | Verified reference solutions, downloadable tests and one-command local runners. Phase 7 adds a judge once a host is chosen. |
| **Hidden test inputs are visible in devtools.** | Expected outputs never leave the server, and grading happens on the server. Checkpoint and mock tests can be served one at a time and timed. |
| **Infinite loops or huge memory in browser code.** | Every runner lives in a Worker that is terminated on timeout; output is capped; Pyodide runs with a memory ceiling. |
| **PGlite weight** (about 3 MB). | Loaded only on SQL pages, then cached by the service worker. |
| **The cloud emulator's licence or features may change.** | Labs target the real AWS free tier with billing alarms and cleanup. The emulator is optional and verified before use. |
| **Cloud facts go stale** (prices, quotas, exam codes). | Date-stamp them, link the official page, and add a yearly review task in the validator (warn on items older than 12 months). |
| **The IAM evaluator must match AWS exactly.** | Implement only the documented evaluation logic: explicit deny, SCP/boundary/identity/resource, default deny. Test it against the examples in the AWS docs. Unsupported condition keys are shown as "not modelled". |
| **Scope**: 14 tracks × 4 levels is a very large amount of content. | Skeletons first, then depth by priority: DSA, Database, Java, REST, Cloud. |
| **Accounts bring privacy duties.** | Store only a display name and auth identities. Account deletion, data export and a privacy page ship in Phase 1. |
| **The "verified from official docs" rule** is harder for aptitude and verbal content. | Aptitude and verbal items are original. Their answers are checked by worked solutions, and grammar rules cite a standard grammar reference. They are marked `needs-human-review`. |
| **Lesson SEO** must not regress behind login. | Lessons stay public and prerendered. Only practice state needs an account. |

---

## 9. Milestones (alternating with Java Core topics)

| Target | Done |
|---|---|
| 31 Dec 2026 | Phase 1 + Java Core topic 5 |
| mid-Jan 2027 | Phase 2 + topics 6–7 |
| end-Jan 2027 | Phase 3 + topics 8–9 |
| mid-Feb 2027 | Phase 4 + topics 10–11 |
| end-Feb 2027 | Phase 5 + topics 12–13 |
| mid-Mar 2027 | Phase 6, deploy (seed import dropped) |

The "Java Core sections 1–4 by 28 Dec 2026" milestone in PLAN.md moves to these dates.
