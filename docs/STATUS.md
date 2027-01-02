# DevShastra content status

Counted from `content/` on 2 Jan 2027 (library) and 14 Dec 2026 (portal). Rerun the counts before trusting this page later.

**Words used here**
- **Notes** = lessons (portal) or lesson + cheat sheet (library).
- **Practice** = practice sets (MCQ, fill-in, output prediction, flashcards).
- **Mistakes** = the level's common-mistakes page.
- **Checkpoint** = the graded test at the end of a level (it unlocks the next level for signed-in learners).
- **Problems** = coding, SQL or REST assignments with hidden tests and reference solutions.

**Two things apply to everything below**
1. **Everything is live.** There are no drafts, no review flags and no approval step (since 24 Dec 2026). Every content page ends with an AI-assisted note and its source links.
2. **No person has checked the content yet.** It was written with AI from the linked official sources; code, SQL and reference solutions were run.

## Summary

| Area | Complete | Partly done | Not started |
|---|---|---|---|
| Library sections (14) | Java Core: 31 of 31 pages | Full-Stack Java: 4 of 18 planned topics, AI Engineering: 12 of 12, DevOps: 9 of 9, Docker: 4 of 4, Deployment: 3 of 5 | the other 8 sections |
| Portal tracks (16) | Cloud, Linux, English, Database (all 4 levels) | Aptitude, DSA, Backend | Foundations, OOP & LLD, Languages, Frontend, Tools & Ops, CS Fundamentals, System Design, Banking pack, Interview skills |
| Mock tests | 2 mocks | — | — |
| Library extras | — | 1 entry each in breakdowns, compare, errors, internals; 4 projects | — |

## Library (reading section)

| Section | Status | Topics |
|---|---|---|
| Java Core | **31 of 31 done** | each has lesson, cheat sheet and 50 questions (15 medium / 20 hard / 15 advanced) |
| Full-Stack Java | **4 of 18 done** | same format; programs run on Spring Boot 4.2 and Framework 7.1 |
| AI Engineering | **12 of 12 done** | same format; no real model was called, facts about providers come from their docs (December 2026) |
| DevOps | **9 of 9 done** | same format; workflows checked with actionlint, not run on GitHub; Kubernetes run on a local kind cluster, Terraform with OpenTofu and no cloud, Helm on the same cluster, PromQL and alert rules with promtool; Argo CD, Flux, Alertmanager and Grafana from their docs |
| OOP: The 4 Pillars | not started | — |
| DSA in Java | not started | — |
| System Design | not started | — |
| JavaScript Core | not started | — |
| React and Next.js | not started | — |
| Linux | not started | — |
| Docker | **4 of 4 done** | same format; commands run on Docker 29; scanners, signatures, rootless mode and firewall rules from the docs only |
| AWS | not started | — |
| Deployment | **3 of 5 done** | same format; nginx and systemd were run in containers and a local VM; firewall, provider, Let's Encrypt and CDN steps come from the docs |
| First Job Guide | not started | — |

Java Core topics done: 1 How Java runs · 2 JVM memory · 3 Garbage collection · 4 Data types · 5 Strings · 6 Operators, control flow and pattern matching · 7 Arrays · 8 Methods · 9 Classes and objects · 10 Packages, access modifiers and modules · 11 Nested, inner, local and anonymous classes · 12 Enums, records, sealed classes · 13 Interfaces and abstract classes · 14 The `Object` contract · 15 Exceptions · 16 Generics · 17 Collections internals · 18 Ordering and immutable collections · 19 Functional Java · 20 Streams and `Optional` · 21 I/O, NIO.2 and serialization · 22 Threads · 23 Java Memory Model · 24 `java.util.concurrent` · 25 Virtual threads and structured concurrency · 26 Reflection, annotations and proxies · 27 `java.time` · 28 JDBC and connection pools · 29 Build and test tools.
Then the two extra pages: 30 *What Changed: Java 8 → 25* · 31 *Java Cookbook*.

Full-Stack Java topics done: 1 Spring Core · 2 Spring AOP · 3 Spring Boot internals · 4 REST APIs.
Later: 5 *SQL and PostgreSQL*, 6 *Spring Data JPA and Hibernate*, 7 *Transactions*, 8 *Flyway migrations*, 9 *Spring Security*, 10 *Testing*.

AI Engineering topics done: 1 How LLMs work · 2 Prompts and LLM APIs · 3 Embeddings and vector search · 4 RAG · 5 Tools and agents · 6 MCP · 7 Testing AI features · 8 AI security · 9 AI in production · 10 Spring AI · 11 Machine learning basics · 12 Fine-tuning and open models.
Complete. Spring AI is written from its documentation only (2.1.1): the libraries weren't downloaded, so its snippets weren't compiled. No model was downloaded or trained.

DevOps topics done: 1 CI/CD and delivery · 2 GitHub Actions · 3 Kubernetes core · 4 Kubernetes in production · 5 Helm and GitOps · 6 Terraform · 7 Monitoring · 8 Logs and traces · 9 Reliability.
Complete. Clouds, Argo CD, Flux, Alertmanager, Grafana and the OpenTelemetry programs are described from their documentation; the pages say so.

Docker topics done: 1 Images and containers, 2 Dockerfiles, 3 Compose, networks and data, 4 Security and debugging.

Deployment topics done: 1 A server from zero, 2 nginx, DNS and HTTPS, 3 Java and Node as systemd services.
Next: 4 *Compose and GitHub Actions*, 5 *Running it*.

Library extras: breakdown *URL shortener*, compare *ArrayList vs LinkedList*, error *LazyInitializationException*, internals *HashMap under the hood*. Projects: Concurrent LRU Cache, and three starters (Next.js + Express, Next.js full-stack, Spring Boot + PostgreSQL + Next.js).

## Portal tracks (`/learn`)

A level is **complete** when it has notes, practice, a mistakes page and a checkpoint (plus problems where the track needs them).

### Complete

**Cloud Training** (AWS Developer Associate, DVA-C02)

| Level | Lessons | Practice | Mistakes | Checkpoint | Notes |
|---|---|---|---|---|---|
| Basic | 5 | 36 | yes | 14 | |
| Intermediate | 5 | 49 | yes | 14 | IAM evaluator playground |
| Advanced | 10 | 81 | yes | 25 | |
| Interview-ready | 9 (4 are labs) | 64 | yes | 40 | labs not yet run on a real AWS account |

**Linux** (new track; Linux moved out of Tools and Operations)

| Level | Lessons | Practice | Mistakes | Checkpoint | Missing |
|---|---|---|---|---|---|
| Basic | 6 | 36 | yes | 15 | — complete |
| Intermediate | 7 | 40 | yes | 15 | — complete |
| Advanced | 8 | 46 | yes | 15 | — complete |
| Interview-ready | 7 | 36 | yes | 15 | — complete |

**English for Work and Exams**

| Level | Lessons | Practice | Mistakes | Checkpoint | Missing |
|---|---|---|---|---|---|
| Basic (grammar) | 7 | 136 (100 word cards) | yes | 15 | — complete |
| Intermediate (reading) | 6 | 246 (200 word cards) | yes | 15 | — complete |
| Advanced (writing) | 7 | 230 (200 word cards) | yes | 15 | — complete |
| Interview-ready (timed papers, speaking) | 6 | 35 | yes | 15 | — complete |

**Database Training**

| Level | Lessons | Practice | Mistakes | Checkpoint | Problems | Missing |
|---|---|---|---|---|---|---|
| Basic | 6 | 30 | yes | 15 | 4 SQL | — complete |
| Intermediate | 7 | 30 | yes | 15 | 5 SQL | — complete |
| Advanced | 7 | 48 | yes | 15 | 3 SQL | — complete |
| Interview-ready | 6 | 50 | yes | 15 | 3 SQL | — complete |

### Partly done

**Aptitude and Verbal**

| Level | Practice | Missing |
|---|---|---|
| Basic | 48 | lessons, mistakes, checkpoint |
| Intermediate | 54 | lessons, mistakes, checkpoint |
| Advanced | 18 | lessons, mistakes, checkpoint |
| Interview-ready | — | everything |

**DSA**: Basic has 3 coding problems only (its card on `/learn` now opens) (Java, Python, JS, C++ solutions; 12–14 tests each). Missing: Basic lessons, practice, mistakes and checkpoint, and all of Intermediate, Advanced and Interview-ready.

**Backend and REST APIs**: Intermediate has 4 REST problems only (its card on `/learn` now opens) (JS and Python solutions). Missing: Basic, Intermediate lessons/practice/mistakes/checkpoint, Advanced, Interview-ready.

### Not started (track page exists, no levels)

Programming Foundations · OOP and Low-Level Design · Language Deep Dives · Frontend · Tools and Operations · CS Fundamentals · System Design · Banking Exam Pack · Interview Skills.

## Mock tests

| Mock | Sections | Questions | Time |
|---|---|---|---|
| Bank PO prelims 1 | 3 | 100 | per section |
| Placement written round 1 | 4 | 20 (incl. problems) | 75 min |

## Platform features

| Feature | Status |
|---|---|
| Library site, admin console, passkeys | built |
| Portal Phases 1–6: tracks, practice, problems (browser runners, Java/C++ local runner), checkpoints and gate, revision (SM-2), study plan, dashboard, mocks, speed engine, PWA | built |
| Git pages (`/git`, visualizer) | built |
| Google and passkey learner sign-in | built, not yet tried by hand in a browser |
| Phase 7: server judge (Java/C++ on the site, in mocks) | not started; needs a host |
| Deployment: one container + PostgreSQL on Dokploy | built; connects to the database through Docker's DNS |
