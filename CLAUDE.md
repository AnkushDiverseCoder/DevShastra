# DevShastra — notes for Claude

A free developer library (reading, no login) plus a learning portal at `/learn` (tracks, practice, progress, optional sign-in).
Plans: [PLAN.md](PLAN.md) for the library, [PORTAL-PLAN.md](PORTAL-PLAN.md) for the portal and its phases.

## Architecture

```
Browser ─▶ web (Next.js 16, App Router, Cache Components) ─/api/* proxy─▶ api (Spring Boot 4.2, Java 21) ─▶ PostgreSQL 17
```

In production web and api run in **one container** (root `Dockerfile`, `docker/start.sh`): only port 3000 is exposed, the API listens on `127.0.0.1:8080`, and both programs get their `PORT` from `start.sh`. PostgreSQL is a separate container. See DEPLOY.md. If the system can't resolve the database host (Tailscale MagicDNS on the server breaks lookups of Dokploy names inside containers), `common/DockerDnsSocketFactory` asks Docker's DNS `127.0.0.11` directly; it is the driver's default socket factory via `org/postgresql/driverconfig.properties`.

- **content/** in git is the seed. On first start (empty DB) the API imports it, and `POST /api/admin/content/import?confirm=REPLACE` re-imports it. After that, PostgreSQL is the source of truth for the library. Later starts only add library content that is new in the folder (`ContentImporter.addNewFromFolder`; `content_seen` remembers what was taken, so deleted or renamed pages stay gone). An edit in git to a stored page needs the re-import.
- **Portal tracks are the exception:** `TrackSync` re-reads `content/tracks/` on every API start and replaces the track tables (invalid content is logged and the stored tracks are kept). Tracks are not editable in the admin console yet.
- **Everything is live, nothing waits for approval** (user's decision, 24 Dec 2026). New content starts `PUBLISHED`; don't add draft, review or approval steps. `DRAFT` only means an admin pressed *Hide*. Every content page ends with `SourcesNote` (AI-assisted line plus source links, helpers in `web/src/lib/sources.ts`): add it to any new content page.
- **The API owns every rule.** `ContentLoader` parses and validates content. The completeness rules (15/20/15 questions, docs links) live in `QualityRules`: the admin console lists what is missing and `content:validate` fails on it, but they never block a save, a page or an import. Practice grading lives in `learn/Grading.java`, and it is authoritative: the server re-grades every attempt.
- **Code problems run in the browser, the API grades them.** JS/TS run in a bundled Web Worker (`web/src/lib/learn/run/`). Python runs with Pyodide in `web/public/runner/python.mjs`, a plain module worker (Pyodide refuses classic workers, and Turbopack bundles workers as classic). The page kills a worker that passes the time limit (Python gets 3×). The browser sends a SHA-256 of each normalised output; `ProblemGrading` compares it with the hidden expected output, which no endpoint returns.
  - `kind: sql` runs on PGlite 0.4.5 (= PostgreSQL 17.5) in `web/public/runner/sql.mjs`. `sql-core.mjs` (setup, statement split, result text) is shared with `verify-solutions`.
  - `kind: rest` runs against a mock API in the browser, not on the server. `web/public/runner/rest-mock.mjs` is the one engine: `fetch` in the JS worker, a `requests` stand-in (`REQUESTS_PY`) in Pyodide, and both in `verify-solutions` (Node preload; CPython through a local HTTP bridge). A test's `.in` is the fixture JSON.
  - Java and C++: `GET …/problems/{slug}/local-runner.zip` (`LocalRunnerPack`, templates in `api/src/main/resources/local-runner/`). `run.sh` prints `DEVSHASTRA1:<base64 JSON>`, which the page parses (`web/src/lib/learn/local-run.ts`) and submits like a browser run. Keep `run.sh`'s normalisation in step with `Grading.normalize`; `verify-solutions` runs it once to prove they match.
  - `SubmitRateLimiter`: 30 graded submissions per 5 minutes, per learner (`/me/submissions`, `/me/merge`) or per IP (guest `…/check`). IPs come from `X-Forwarded-For` (`forward-headers-strategy: framework`).
- **web** prerenders every public page (`'use cache'`, `cacheLife('max')`, tags). Pages never read the session on the server, so they stay static. Learner state is loaded on the client from `/api/me/*`.
  - **Memory:** the site has a 256 MB heap in production. `cacheMaxMemorySize` is 8 MB and finished pages are read from disk, so `web/.next` must belong to the app user in the image. Never put every question or topic on one page: `/tricky-code` is an index with one page per topic, because all puzzles together were 14 MB and crashed the site.
- **Proxy** (`web/src/app/api/[...path]/route.ts`):
  - forwards only the `ds_session` and `ds_oauth` cookies;
  - passes `Set-Cookie` back to the browser;
  - the admin API uses Bearer tokens instead of cookies.
- **Learner auth**:
  - Google (OIDC code flow with PKCE, done by the API) or a passkey (WebAuthn, shared with the admin console).
  - The session is a JWT in an HttpOnly `ds_session` cookie (SameSite=Lax, 30 days).
  - Unsafe methods on `/api/me/**` and `/api/auth/**` must carry an `Origin` matching `SITE_URL`, which protects them from CSRF.
- **Learner data references content by key strings** (`track/level/lesson`, item ids), never by foreign key. Re-importing content therefore never deletes progress.
- **Guests** keep progress in `localStorage` (`devshastra:learn:v1`). `GET /api/me` answers 204 for a guest (every other `/api/me/**` call answers 401). On first sign-in the guest data is merged with `POST /api/me/merge`, which re-grades every attempt.
- **Learning loop** (Phase 4):
  - **Checkpoints:** `<level>/checkpoint.yaml` is graded on the server (`Checkpoints.java`, pass mark from `tracks.yaml`). A signed-in learner can't open a level until the nearest earlier checkpoint, or a later one, is passed (403 "Level locked"). Guests are never gated. The rule is in `shared/gate-vectors.json`.
  - **Revision:** SM-2 (`Srs.java`, `web/src/lib/learn/srs.ts`, `shared/srs-vectors.json`). A wrong answer or a flashcard creates a card in `srs_card`; every later attempt updates it. `/learn/revision` shows what is due.
  - **Study plan:** generated in the browser (`plan.ts`), stored as JSON by `PUT /api/me/plan`. `/learn/plan`; "Today" shows on `/learn` and `/me`.
  - **Dashboard:** `GET /api/me/stats?tz=` returns activity per day and accuracy per topic. Streaks, heat-map, mastery and readiness are computed in the browser (`stats.ts`); readiness weights come from `content/targets.yaml`.
- **IAM evaluator:** `IamPolicy.java` and `web/src/lib/learn/iam.ts` decide one IAM user's request in one account (explicit deny, SCPs, resource policy, identity policy plus boundary), checked by `shared/iam-vectors.json`. A practice item with an `iam:` scenario must be an mcq with options `[Allowed, Denied]`; the loader rejects an answer the evaluator disagrees with. `/learn/iam-evaluator` is the playground.
- **Mock tests** (Phase 5):
  - `content/mocks/NN-slug.yaml`: sections of `{ref: <item id>}` (practice or checkpoint items, no flashcards) or inline items, plus problem keys (`track/level/slug`). Sections are all timed or none (then the mock has `minutes`). `MockLoader` validates, `MockStore` stores (V11), `Mocks` builds views without answers and grades.
  - Marks: right +question marks, wrong −`negative` × question marks, blank 0; a problem earns its marks × tests passed / total. A submission more than 2 minutes past the time limit is flagged late.
  - Composed mocks are not stored: the id is `c-` + base64url(spec with a seed), and the server rebuilds the same questions from it.
  - The runner (`MockRunner.tsx`) keeps the attempt in `localStorage` (`devshastra:mock-run:<slug>`), so a reload resumes it; section and total clocks come from timestamps, and the mock submits itself at zero. Signed in: `POST /api/me/mocks/{slug}/start` then `…/attempts/{id}/submit`; a guest's review is kept on the device (`devshastra:mocks:v1`).
  - Problems in mocks run in the browser only (JS, TS, Python, SQL, REST).
- **Ship** (Phase 6):
  - `/admin/tracks` (`AdminTracksController`): counts per level, `POST /api/admin/content/validate` (dry run) and `/api/admin/tracks/sync` (`TrackSync.syncWithReport`).
  - PWA: `web/src/app/manifest.ts`, `web/public/sw.js` (hand-written; pages network first, `/_next/static` cache first, `/api` and `/admin` never cached), `SaveOffline` on level pages, `/offline`. The worker registers in production builds only. Bump `VERSION` in `sw.js` when its caching rules change. The in-app browser pane cannot register service workers; test it in headless Chrome.
  - `RequestSizeLimitFilter`: API bodies over 2 MB (16 MB for `/api/me/merge`) get 413 before parsing.
  - The learner export (`/api/me/export`, `export.csv?part=`) includes mock attempts.
- **Speed engine:** `content/speed.yaml` sets seconds per question by topic. Mock answers and timed practice attempts feed `speed` in `/api/me/stats`; `/me` shows the slow topics and `/learn/speed` drills one topic against its target (`GET /api/learn/speed/drill`).

## Folders

| Path | What |
|---|---|
| `api/src/main/java/dev/devshastra/` | `catalog/` library entities, `content/` loader and importer, `learn/` portal (tracks, learners, attempts), `security/`, `publicapi/`, `admin/` |
| `api/src/main/resources/db/migration/` | Flyway migrations. Never edit an applied one; add `V<n+1>__name.sql` |
| `web/src/app/learn/` | Portal pages. `web/src/app/me/` is the learner dashboard, `web/src/app/signin/` the sign-in page |
| `web/src/lib/learn/` | Client stores (guest + server), grading (mirrors `Grading.java`), API calls |
| `content/<section>/NN-topic/` | Library topics: `meta.yaml`, `lesson.mdx`, `questions.yaml`, `cheatsheet.mdx` |
| `content/tracks.yaml`, `content/tracks/<track>/` | Portal tracks: `track.yaml`, then `<level>/lessons/NN-slug.mdx`, `<level>/practice/NN-slug.yaml`, `<level>/mistakes.mdx`, `<level>/checkpoint.yaml`, `<level>/problems/NN-slug/` (`problem.yaml`, `tests/`, `solutions/`) |
| `content/targets.yaml` | Readiness targets: weighted tracks up to a level |
| `content/mocks/`, `content/speed.yaml` | Mock tests and speed targets by topic |
| `scripts/gen-aptitude.py` | Generates the aptitude practice sets and the bank mock's Quant and Reasoning items (fixed seed: rerun gives the same files) |
| `scripts/verify-solutions.mjs` | Runs every reference solution on every test: Java, Python, JS, C++ for code; PGlite and psql for SQL; JS and CPython against the mock for REST |
| `web/src/lib/git/` | Git pages: `cheatsheet.ts` (`/git`), and for `/git/visualizer` the pure engine `engine.ts`, graph `layout.ts`, lessons `scenarios.ts` |
| `scripts/verify-git-cheatsheet.mjs` | Checks every cheat sheet flag against `man git-<cmd>` / `gh … --help`, and every link by title |
| `shared/*-vectors.json` | Cases that both the Java and the TypeScript code must pass: grading, gate, SM-2, IAM |

## Commands

| Task | Command |
|---|---|
| API dev | `cd api && ./mvnw spring-boot:run` (needs `api/.env`) |
| Web dev | `cd web && npm run dev` |
| API tests | `cd api && ./mvnw test` |
| Web unit tests | `cd web && npm test` |
| Lint | `cd web && npm run lint` |
| Type-check | `cd web && npm run typecheck` |
| Build | `cd web && npm run build` and `cd api && ./mvnw -DskipTests package` |
| Docker image | `docker build -t devshastra .` (repo root): API and site in one container, `docker/start.sh` starts both. The database is a separate container. No Compose. Docker is not installed on this Mac |
| Content validation | `npm run content:validate` (repo root). It runs `ContentValidationTest`, which loads `content/` with the real loader |
| Git cheat sheet | `npm run git:verify` (repo root; needs git man pages, gh, network; `--no-links` skips links). Not in CI |
| Reference solutions | `npm run solutions:verify` (repo root; needs JDK 21 on PATH, python3, node, g++, perl, psql with a PostgreSQL 17 server, and `npm install` in `web/`). `--write` fills missing `.out` files only when every runner agrees |
| CI | `.github/workflows/ci.yml` runs all of the above on push and pull request (Postgres 17 service for API tests) |

`JAVA_HOME` must point to JDK 21 (`/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home` on this Mac).

## Content rules

- **Facts:** every fact comes from official docs and links to the exact section.
  - Code facts are run before they are written: JDK 21 for Java, PostgreSQL 17 (`psql`) for SQL.
  - Check links by page title. Oracle redirects bad URLs to the docs home with HTTP 200, so the status code proves nothing.
- **Library topics:** 50 questions, split 15/20/15. For `output` and `debug` questions, `code` is the program or the symptom, never the fix.
- **Portal items:** practice items carry `docs:` (required). There is no `review:` field; the loader rejects it.
  - `output_prediction` answers are compared after trimming trailing spaces and blank edge lines. For SQL, ask for one value per line.
  - Lesson slugs `practice` and `mistakes` are reserved.
- **English track:** grammar and writing facts cite Purdue OWL, the Microsoft Style Guide or Digital.gov; exam formats cite the official notice PDF (check which post it is for: the 2026 SBI PDF is the Circle Based Officer advertisement, not PO); interview answers cite university career centres (MIT CAPD, UW); each vocabulary card links to its Oxford Learner's Dictionaries entry, checked for headword and part of speech. Cambridge, Merriam-Webster, Collins and British Council block scripts (403), and the RBI and UPSC PDFs sit behind bot checks, so don't cite what you couldn't read.
- **Cloud track:** facts cite docs.aws.amazon.com (or aws.amazon.com for the cloud models and shared responsibility). Every docs page has a Markdown copy at the same URL with `.md` instead of `.html`: read that, and check a link by its `# ` title and `<a name>` anchor.
  - Advanced and Interview-ready follow the DVA-C02 exam guide (four domains; the readiness target `aws-developer-associate` in `targets.yaml`). Interview-ready also has four build-and-deploy labs (static site, SAM API with Cognito, Fargate with RDS, GitHub OIDC deploys), each ending in cleanup.
  - Limits change often (Lambda's timeout is now 30 minutes): read the current quotas page before writing a number.
- **SQL and REST problems:** SQL facts are run on psql first. A SQL test `.in` builds its own tables; `sql.mode` is `query` or `script` (`check.sql` reads the result; it must be one SELECT, so a problem that tests constraints defines a PL/pgSQL function in `schema.sql` that tries each change and reports `accepted`/`rejected`, and `check.sql` calls it). A REST fixture is JSON: `collections`, `page_size` (3), `children` (`"parent/child": key`), `unlisted`, `faults` (`[{path, status: […]}]`), `empty_last_page`, `max_requests` (2000). Make traps real: pagination, retries and caching must each fail some test when skipped. PGlite in the browser is far slower than in `verify-solutions` (a 300k-row test passed in Node in 0.4 s and timed out in the browser), so keep a SQL test's data to about 100k rows and submit the reference solution once in the browser.
- **Problems:** original statements, stdin → stdout, exactly 3 hints (nudge → almost the answer), at least 5 tests including edge cases and large ones that make a slow solution time out, and reference solutions: Java, Python, JavaScript and C++ for code problems (standard headers only, no `bits/stdc++.h`), `solution.sql` for SQL, `solution.js` and `solution.py` for REST. Run `npm run solutions:verify` before committing.
- **Original work only:** never copy problem statements or solutions from other platforms.
- **Git pages:** every flag on `/git` must pass `npm run git:verify`. The visualizer engine never mutates its input (`run(repo, cmd)` returns a new repo), and its messages copy real Git output: run the command in a scratch repo before changing one. `engine.test.ts` runs every lesson as written.
- **YAML:**
  - quote any plain scalar containing `: `;
  - never start a value with `"` unless the whole value is quoted;
  - no `: ` inside list items.
  - quote the word `"null"` in lists; unquoted it is an empty value and the loader rejects it.
- **Mermaid:** diagrams render lazily, so scroll to a diagram before judging it broken. Keep LR flowcharts to about 4 boxes.
- **Style:** short, plain sentences. Keep the text under page titles to a minimum.

## Conventions

- Java: records for DTOs, `JdbcClient` for portal tables, `ApiExceptions` for errors (problem+json), constructor injection.
- TypeScript: server components by default, small client islands, design tokens from `web/DESIGN.md` (no one-off colours). Coloured small text uses the `-ink` tokens (`--green-ink`, `--rose-ink`, `--sky-ink`, `--orange-ink`, …), which pass 4.5:1; `--faint` is for decoration only, never for text that carries meaning.
- Don't name classes after Tailwind utilities (`ring`, `shadow`, `border`…): Tailwind styles them too.
- Read `web/AGENTS.md` before writing Next.js code. This Next.js version differs from older ones.
- Accessibility: semantic HTML, labelled controls, visible focus, keyboard-only flows must work.

## Security

- Never print or commit secrets (`api/.env`, `web/.env.local`).
- Store the minimum about learners: a display name and auth identities. Google is asked for `openid profile` only, so no email is stored.
- No user code runs on the server.

## Definition of done (every phase)

- API tests, web unit tests, lint, type-check, content validation and both builds pass.
- New pages pass an axe check, and their keyboard flows work.
- `CLAUDE.md` and `README.md` are updated.
- A short demo script exists in `docs/demo/phase-N.md`.
- The work is committed and pushed to `main` (never force-push).
