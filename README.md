# DevShastra

**Jugaad nahi, production-grade.**

A free, organised developer library: Java Core, full-stack Java (Spring Boot), OOP, DSA, system design, JavaScript, React/Next.js, Linux, Docker, AWS and deployment. Every topic goes from scratch to internals, with the top 50 interview questions (15 Medium, 20 Hard, 15 Advanced), an eye-catching cheat sheet, official docs links and production-grade mini projects you can download and plug in.

The library needs no account: readers mark topics as not started, in progress or completed, and that progress stays in their browser. The learning portal at `/learn` adds tracks from Basic to Interview-ready, practice sets and a mistake notebook, with optional sign-in (Google or passkey) to sync progress. See [PORTAL-PLAN.md](PORTAL-PLAN.md).

> Motto: quality over quantity.

## How it is built

| Part | Stack | Folder |
|---|---|---|
| Public site + admin console | Next.js 16 (Cache Components), React 19, Tailwind 4, MDX, Shiki, Mermaid | `web/` |
| API | Java 21, Spring Boot 4, Spring Security (JWT), Flyway, JPA | `api/` |
| Database | PostgreSQL 17 (full-text search) | |
| Seed content | YAML + MDX, imported when the database is empty | `content/` |

Pages are prerendered and cached. An admin save refreshes only the affected pages, in under a second. See [PLAN.md](PLAN.md) for the full content plan and [DEPLOY.md](DEPLOY.md) to deploy on Dokploy.

## Run it locally

Needs Java 21, Node 24+ and PostgreSQL 17.

```bash
createuser devshastra --pwprompt && createdb -O devshastra devshastra
```

Create `api/.env` (it is git-ignored):

```env
DB_PASSWORD=<your local postgres password>
DEVSHASTRA_ADMIN_USERNAME=admin
DEVSHASTRA_ADMIN_PASSWORD=<at least 12 characters>
DEVSHASTRA_JWT_SECRET=<openssl rand -base64 48>
REVALIDATE_SECRET=<openssl rand -base64 48>
WEB_INTERNAL_URL=http://localhost:3000
SITE_URL=http://localhost:3000
# Optional: Google sign-in for learners. Without these, only passkeys are offered.
# Create an OAuth client (Web application) with redirect URI <SITE_URL>/api/auth/google/callback.
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

Create `web/.env.local`:

```env
API_INTERNAL_URL=http://localhost:8080
REVALIDATE_SECRET=<same as in api/.env>
SITE_URL=http://localhost:3000
```

Start both:

```bash
cd api && ./mvnw spring-boot:run
```

```bash
cd web && npm install && npm run dev
```

Open http://localhost:3000, and http://localhost:3000/admin for the admin console. Use `localhost`, not `127.0.0.1`: browsers only allow passkeys on HTTPS sites and on `localhost`.

To deploy, build one image with the `Dockerfile` at the root (the API and the site run together in one container) and run PostgreSQL in its own container. [DEPLOY.md](DEPLOY.md) has the Dokploy steps and the plain `docker build` / `docker run` steps.

### Checks

| Check | Command |
|---|---|
| API tests (needs a local `devshastra_test` database) | `cd api && ./mvnw test` |
| Content validation | `npm run content:validate` |
| Web lint, types, unit tests | `cd web && npm run lint && npm run typecheck && npm test` |
| Reference solutions (JDK 21, Python 3, Node, g++, psql, perl; `npm install` in `web/`) | `npm run solutions:verify` |
| Git cheat sheet: flags and docs links (git with man pages, gh, network) | `npm run git:verify` |

GitHub Actions runs all of them except the Git cheat sheet check, plus both builds, on every push and pull request.

## Writing content

Each topic is a folder `content/<section>/<NN-topic-slug>/` with:

- `meta.yaml`: title, summary, read time, status, prerequisites, tags, official docs links
- `lesson.mdx`: the lesson (10–20 minutes). Markdown, tables, ```mermaid diagrams, and `<Callout type="tip|info|warn">`
- `cheatsheet.mdx`: `<Sheet>` with colour-coded `<Card title="…" color="saffron|indigo|sky|green|amber|rose|violet|slate">` cards
- `questions.yaml`: exactly 15 Medium, 20 Hard and 15 Advanced questions, each with a short answer, full answer, optional code, follow-ups, common mistakes and an official docs link

A topic can be published only when it is complete. The API checks this on import and on every save.

### Library entries

Cross-cutting reference pages live in `content/library/<kind>/<slug>/` with `entry.yaml` (title, summary, status, optional section, related topics, tags, official docs links) and `body.mdx`. Each kind has a fixed format, and an entry can be published only when its body has every required `##` section:

| Kind (URL) | Required sections |
|---|---|
| `compare` (X vs Y) | At a glance · When to use which |
| `errors` (error encyclopedia) | What it means · Why it happens · How to fix it · How to prevent it |
| `internals` (under the hood) | The big picture · Step by step, plus at least one ```mermaid diagram |
| `breakdowns` (system design) | Problem and myths · Requirements · Capacity estimation · Data model · API design · Architecture · Deep dives · Trade-offs and interview tips · Summary |

### Portal tracks

Tracks are listed in `content/tracks.yaml`. Each one is a folder `content/tracks/<track>/`:

- `track.yaml`: the roadmap and the four levels (title, summary, outcomes)
- `<level>/lessons/NN-slug.mdx`: front-matter (`title`, `summary`, `estimated_minutes`, `docs`, optional `prerequisites`, `tags`, `topic`) and the lesson
- `<level>/practice/NN-slug.yaml`: a practice set. Item types are `mcq`, `multi_select`, `output_prediction`, `fill_blank` (one `___` per blank) and `flashcard`. Every item needs `docs`
- `<level>/mistakes.mdx`: the common mistakes of that level
- `<level>/problems/NN-slug/`: a coding problem. `problem.yaml` (statement, input and output format, constraints, `examples` by test number, exactly 3 `hints`, `approach`, `complexity`, `limits.time_ms`, `docs`), `tests/01.in` + `tests/01.out` … (at least 5), and reference solutions `solutions/Main.java`, `solution.py`, `solution.js`, `solution.cpp`. Programs read standard input and write standard output

Learners run JavaScript, TypeScript and Python in the browser (Python with Pyodide, copied into `web/public/pyodide` by `npm run dev` and `npm run build`). Expected outputs stay on the API, which grades each submission (at most 30 per 5 minutes).

A problem's `kind` is `code` (the default), `sql` or `rest`:

- `sql`: the learner writes PostgreSQL, which runs in the browser on PGlite (PostgreSQL 17). Each test `.in` is SQL that builds and fills the tables. `problem.yaml` has a `sql:` block: `columns`, `ordered`, and `mode: query` or `script` (a script problem adds `check.sql`, whose result is compared). Reference solutions are `solutions/solution.sql`, checked on PGlite and on `psql`.
- `rest`: the learner calls a mock API at `https://api.devshastra.test` with `fetch` (JavaScript) or `requests` (Python). Each test `.in` is a JSON fixture: `collections`, `page_size`, `children`, `unlisted`, `faults`, `empty_last_page` and `max_requests`. Lists come back as `{data, next}`. Reference solutions are `solution.js` and `solution.py`.
- `code`: Java and C++ run on the learner's computer. The problem page offers a zip with every test input, the examples' outputs and `run.sh` (bash and perl). `run.sh` prints a `DEVSHASTRA1:` line that the learner pastes back to submit.

`npm run solutions:verify` needs `psql` with a local PostgreSQL 17 (set `PG*` variables if it is not the default) and `npm install` in `web/` for PGlite. Write missing `.out` files with `node scripts/verify-solutions.mjs --write <problem>`; it fills them only when all four languages agree.

The English track (`english`) teaches how grammar works, passage reading and critical reasoning, descriptive writing for bank and government exams and the workplace, timed letter-and-essay papers and structured spoken interview answers, with 500 vocabulary flashcards (daily, exam, corporate). Its sources are Purdue OWL, the Microsoft Style Guide, Digital.gov, the official SBI and IBPS notices, and the MIT and University of Washington career centres for interview answers; every word links to its Oxford Learner's Dictionaries entry.

A level may have a `checkpoint.yaml` (title, summary, minutes, 5 to 40 items, no flashcards). Signed-in learners must pass it to open the next level. `content/targets.yaml` lists readiness targets (weighted tracks up to a level) for the dashboard.

Wrong answers and flashcards go into an SM-2 revision queue (`/learn/revision`). `/learn/plan` builds a day-by-day study plan from hours per day, tracks and a target date. `/me` shows activity, streaks, mastery, readiness and weak topics.

Cloud Training (`cloud`) covers AWS from the AWS docs, in four levels. Advanced and Interview-ready follow the AWS Certified Developer - Associate (DVA-C02) exam guide, and Interview-ready ends with four labs that build and deploy real apps (a static site, a serverless API, a container app with a database, and CI/CD from GitHub) plus a 40-question exam-style checkpoint. A practice item can carry an `iam:` scenario (a request plus identity policies, and optionally a permissions boundary, SCPs and a resource policy); the loader checks its answer with the IAM evaluator, which learners can also use at `/learn/iam-evaluator`.

Mock tests live in `content/mocks/NN-slug.yaml`: a title, a track, `negative` (the share of a question's marks lost on a wrong answer), and sections with `title`, `minutes` (or one `minutes` for the whole mock), `marks`, optional `targetSeconds`, `items` (`{ref: <item id>}` or a full item) , `problems` (`track/level/slug`) and `problemMarks`. `/learn/mocks` lists them, `/learn/mocks/compose` builds a mock from any tracks, and each attempt ends in a review with solutions and time per question. `content/speed.yaml` sets the target seconds per question by topic, used by the review, `/me` and the drill at `/learn/speed`.

The Aptitude and Verbal track (`aptitude`) and the bank PO mock's Quant and Reasoning sections are generated by `python3 scripts/gen-aptitude.py` (fixed seed, so a rerun writes the same files). Facts link to OpenStax; the exam pattern comes from the IBPS PO notice.

Tracks are re-read from `content/` every time the API starts. Run `npm run content:validate` to check them, or use Admin → **Tracks**, which validates the folder and reloads tracks without a restart.

There are no drafts and no approval step: whatever is in the database is on the site. Every content page ends with a note that the information is AI-assisted, followed by its source links.

The site installs as an app (web manifest in `web/src/app/manifest.ts`, icons in `web/public/icons/`). `web/public/sw.js` keeps a copy of each page a learner opens, and each level has a *Save this level for offline* button that stores its lessons, practice sets and mistakes page; practice answers are checked in the browser, so they work offline too. `/offline` lists the saved pages. The worker only runs in production builds.

The Git and GitHub pages are code, not content. `/git` is a searchable cheat sheet (`web/src/lib/git/cheatsheet.ts`): about 200 commands in groups, recipes and `.gitignore` patterns, each linked to git-scm.com, the GitHub CLI manual or GitHub Docs. `/git/visualizer` is a sandbox: a pure Git model in the browser (`web/src/lib/git/engine.ts`) draws your repository and GitHub side by side, with the three file areas and 11 guided lessons (`scenarios.ts`, deep link `?lesson=<slug>`). Its messages follow real Git output. `npm run git:verify` checks every flag against the installed `git` and `gh` manuals and every link by page title.

Starter templates are projects with `kind: template` in `project.yaml`; they are listed on `/templates`. The tricky-code page (`/tricky-code`) lists the topics that have output questions, with one page of puzzles for each topic, and the prerequisite map (`/map`) is built from each topic's prerequisites, so neither needs its own content.

## License

- **Code** (the platform, project and template code, and code snippets): [MIT](LICENSE). Use it in any project, including commercial ones, as long as the copyright notice is kept.
- **Written content** in `content/` (lessons, questions, cheat sheets, library entries): [CC BY-SA 4.0](content/LICENSE.md). Share and adapt it with credit, under the same licence.
