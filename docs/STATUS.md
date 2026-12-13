# DevShastra content status

Counted from `content/` on 13 Dec 2026. Rerun the counts before trusting this page later.

**Words used here**
- **Notes** = lessons (portal) or lesson + cheat sheet (library).
- **Practice** = practice sets (MCQ, fill-in, output prediction, flashcards).
- **Mistakes** = the level's common-mistakes page.
- **Checkpoint** = the graded test at the end of a level (it unlocks the next level for signed-in learners).
- **Problems** = coding, SQL or REST assignments with hidden tests and reference solutions.

**Two things apply to everything below**
1. **Nothing is reviewed yet.** Every practice item, checkpoint item, problem and mock item is `review: needs-human-review` (0 marked `verified`). Admin → Tracks & review lists them with their source links.
2. **The library is all drafts.** The 5 Java Core topics, the 4 library entries and the 4 projects are `status: draft`. The live site runs with `SHOW_DRAFTS=false`, so visitors don't see them until each one is published in the admin console.

## Summary

| Area | Complete | Partly done | Not started |
|---|---|---|---|
| Library sections (12) | — | Java Core: 5 of 29 planned topics | the other 11 sections |
| Portal tracks (16) | Cloud (all 4 levels) | Database, English, Aptitude, DSA, Backend, Linux | Foundations, OOP & LLD, Languages, Frontend, Tools & Ops, CS Fundamentals, System Design, Banking pack, Interview skills |
| Mock tests | 2 mocks | — | — |
| Library extras | — | 1 entry each in breakdowns, compare, errors, internals; 4 projects (all drafts) | — |

## Library (reading section)

| Section | Status | Topics |
|---|---|---|
| Java Core | **5 of 29 done (drafts)** | each has lesson, cheat sheet and 50 questions (15 medium / 20 hard / 15 advanced) |
| Full-Stack Java | not started (18 planned) | — |
| OOP: The 4 Pillars | not started | — |
| DSA in Java | not started | — |
| System Design | not started | — |
| JavaScript Core | not started | — |
| React and Next.js | not started | — |
| Linux | not started | — |
| Docker | not started | — |
| AWS | not started | — |
| Deployment | not started | — |
| First Job Guide | not started | — |

Java Core topics done: 1 How Java runs · 2 JVM memory · 3 Garbage collection · 4 Data types · 5 Strings.
Next: 6 Operators, control flow, switch and pattern matching.

Library extras (drafts): breakdown *URL shortener*, compare *ArrayList vs LinkedList*, error *LazyInitializationException*, internals *HashMap under the hood*. Projects (drafts): Concurrent LRU Cache, and three starters (Next.js + Express, Next.js full-stack, Spring Boot + PostgreSQL + Next.js).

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

### Partly done

**Database Training**

| Level | Lessons | Practice | Mistakes | Checkpoint | Problems | Missing |
|---|---|---|---|---|---|---|
| Basic | 6 | 30 | yes | 15 | 4 SQL | — complete |
| Intermediate | 7 | 30 | yes | 15 | 5 SQL | — complete |
| Advanced | — | — | — | — | — | everything (indexes, EXPLAIN, transactions, MVCC, locking…) |
| Interview-ready | — | — | — | — | — | everything (replication, pooling, NoSQL, Redis…) |

**Linux** (new track; Linux moved out of Tools and Operations)

| Level | Lessons | Practice | Mistakes | Checkpoint | Missing |
|---|---|---|---|---|---|
| Basic | 6 | 36 | yes | 15 | — complete |
| Intermediate | — | — | — | — | everything (permissions, users, pipes, grep/find, processes, environment) |
| Advanced | — | — | — | — | everything (scripts, systemd, apt, networking, SSH, cron) |
| Interview-ready | — | — | — | — | everything (troubleshooting scenarios) |

**English for Work and Exams**

| Level | Lessons | Practice | Mistakes | Checkpoint | Missing |
|---|---|---|---|---|---|
| Basic (grammar) | 7 | 136 (100 word cards) | yes | 15 | — complete |
| Intermediate (reading) | 6 | 246 (200 word cards) | yes | 15 | — complete |
| Advanced (writing) | 7 | 230 (200 word cards) | yes | **none** | checkpoint |
| Interview-ready | — | — | — | — | everything |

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
