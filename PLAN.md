# DevShastra — Master Plan (v2)

> **"Jugaad nahi, production-grade."**
> *Shastra* = a complete body of knowledge. A free, open library for developers anywhere: organised, complete and short notes from
> scratch to internals, the top interview questions for every topic, eye-catching cheat sheets, real-world
> system design breakdowns, and production-grade mini projects you can download and plug in.

---

## 1. Rules

| Rule | What it means |
|---|---|
| **Quality over quantity (the motto)** | Nothing ships half-done. A topic, question or project goes live only when it is correct, complete and checked against official docs. |
| **Library open, portal optional** | The library stays free to read with no login. The learning portal (`/learn`, see [PORTAL-PLAN.md](PORTAL-PLAN.md)) adds optional accounts, practice, checkpoints, streaks and daily plans. No AI features. |
| **Progress** | Library readers mark each topic **Not started / In progress / Completed** in the browser. Portal learners also get lesson progress, attempts and a mistake notebook: in the browser as a guest, synced to the server once signed in. Export as JSON or CSV. |
| **Complete but short** | Every topic covers everything that matters, from scratch to internals, but stays tight and fun: 10–20 minutes to read. It assumes the reader can code and will explore further on their own. |
| **Questions start at Medium (library)** | Library topics: no Easy questions, **50 per topic**, Medium / Hard / Advanced (15 / 20 / 15). Portal practice items use the track levels (Basic, Intermediate, Advanced, Interview-ready) so freshers have a starting point. |
| **Official docs everywhere** | Every topic, question and project links to the exact official doc section. |
| **Version changes as information** | No version badges. A short "What changed" note says what each Java/Spring/Next.js version changed. |
| **Production-grade code** | Every mini project meets the **production standard** in section 5, built to scale to about 1 million users (or 1M operations for libraries). |
| **Easy to extend** | Adding a topic, question, cheat sheet or project means adding files to `content/`. No code changes. |
| **Open source** | Public GitHub repo. Code under MIT, written content under CC BY-SA. Anyone can send fixes or new questions. |
| **Java first, four languages** | Main focus stays core Java, full-stack Java, OOP and DSA. Portal code examples and solutions come in Java, Python, JavaScript/TypeScript and C++ tabs, every one run and verified. |

**Milestones:** portal phases alternate with Java Core topics; see [PORTAL-PLAN.md §9](PORTAL-PLAN.md#9-milestones-alternating-with-java-core-topics). The old "sections 1–4 by 28 Dec 2026" date has moved.

---

## 2. Sections (in study order)

### 1 — Java Core (the deepest section)
1. How Java runs: JDK/JRE/JVM, bytecode, `javap`, JIT (C1/C2), class loading and delegation
2. JVM memory: stack, heap (young/old), metaspace, string pool, escape analysis, object layout
3. Garbage collection: GC roots, Serial/Parallel/G1/ZGC, tuning flags, memory leaks
4. Data types: primitives, wrappers, autoboxing traps, Integer cache, overflow, `BigDecimal`
5. Strings: immutability, pool and `intern()`, `StringBuilder`, compact strings, text blocks
6. Operators, control flow, switch expressions, pattern matching
7. Arrays: memory layout, `Arrays` utilities, multidimensional arrays
8. Methods: pass-by-value, varargs, overload resolution, recursion and stack depth
9. Classes and objects: constructors, initialization order, `static`, `final`
10. Packages, access modifiers, modules (JPMS)
11. Nested, inner, local and anonymous classes
12. Enums, records, sealed classes
13. Interfaces vs abstract classes, default/static/private methods, diamond problem
14. `Object` contract: `equals`, `hashCode`, `toString`, `clone`
15. Exceptions: hierarchy, checked vs unchecked, try-with-resources, suppressed, custom
16. Generics: type erasure, bounds, wildcards and PECS, heap pollution
17. Collections internals: `ArrayList`, `LinkedList`, `HashMap` (hashing, resize, treeification), `LinkedHashMap`, `TreeMap`, `HashSet`, `PriorityQueue`, `ArrayDeque`
18. Comparable vs Comparator, fail-fast vs fail-safe, immutable collections
19. Functional Java: functional interfaces, lambdas (`invokedynamic`), method references
20. Streams API: lazy pipelines, collectors, parallel streams pitfalls, `Optional`
21. I/O and NIO.2, serialization and its risks
22. Threads: lifecycle, `synchronized`, `wait`/`notify`, deadlock, livelock, starvation
23. Java Memory Model: `volatile`, happens-before, reordering, safe publication
24. `java.util.concurrent`: executors, pool sizing, `CompletableFuture`, locks, atomics and CAS, `ConcurrentHashMap` internals, latches/barriers/semaphores, `ForkJoinPool`
25. Virtual threads and structured concurrency
26. Reflection, annotations, dynamic proxies
27. `java.time`
28. JDBC and connection pools (HikariCP)
29. Maven/Gradle, JUnit 5, Mockito, JMH benchmarking
30. **What changed: Java 8 → 11 → 17 → 21 → 25**
31. **Java Cookbook:** idiomatic recipes for everyday tasks (files, JSON, HTTP client, regex, dates, collection and stream transforms, concurrency patterns)

### 2 — Full-Stack Java (Spring Boot + PostgreSQL + Next.js)
1. Spring Core: IoC, DI, bean lifecycle, scopes, profiles
2. Spring AOP: JDK vs CGLIB proxies, self-invocation trap
3. Spring Boot internals: auto-configuration, starters, conditions, config, Actuator
4. REST APIs: controllers, DTOs, validation, global errors, versioning, OpenAPI
5. SQL and PostgreSQL: joins, indexes (B-tree, GIN), `EXPLAIN ANALYZE`, window functions, CTEs, normalization
6. Spring Data JPA and Hibernate: persistence context, relationships, fetching, N+1, projections, Specifications, auditing
7. Transactions: `@Transactional` internals, propagation, isolation, optimistic/pessimistic locking
8. Flyway migrations
9. Spring Security: filter chain, JWT access + refresh, OAuth2, method security, CORS, CSRF
10. Testing: slice tests, MockMvc, Testcontainers
11. Caching with Redis
12. Messaging with Kafka: idempotent consumers, outbox pattern
13. Microservices: gateway, config, discovery, Resilience4j, tracing
14. Files and email: multipart, S3 presigned URLs, async mail
15. Next.js with a Spring backend: server components, JWT cookies, server actions, caching
16. Spring AI: moved to the AI Engineering section
17. **What changed: Spring Boot 2 → 3 → 4**
18. **Starter template:** Spring Boot + PostgreSQL + Next.js

### AI Engineering (first in line since 28 Dec 2026)
1. How LLMs work: tokens, attention, sampling, context window
2. Prompts and LLM APIs: messages, structured output, streaming, retries, cost
3. Embeddings and vector search: similarity, HNSW, hybrid search, pgvector
4. RAG: chunking, retrieval, reranking, citations, evaluation
5. Tools and agents: tool calling, the agent loop, memory, limits
6. MCP: hosts, clients, servers, tools and resources, security
7. Testing and evaluating AI features: test sets, graders, regressions
8. AI security: prompt injection, data leaks, OWASP Top 10 for LLM applications
9. AI in production: cost, latency, caching, fallbacks, tracing
10. Spring AI: ChatClient, structured output, vector stores, RAG, tool calling
11. Machine learning basics: training, overfitting, metrics
12. Fine-tuning and open models: LoRA, quantization, running your own

### DevOps (first in line since 28 Dec 2026)
1. CI/CD and delivery: pipelines, deployment strategies, DORA, safe database changes
2. GitHub Actions
3. Kubernetes core: pods, deployments, services, probes, configuration
4. Kubernetes in production: resources, autoscaling, security, debugging
5. Helm and GitOps
6. Terraform: state, plans, modules
7. Monitoring with Prometheus and Grafana
8. Logs and traces with OpenTelemetry
9. Reliability: SLOs, alerts, incidents

The Docker and Deployment sections follow right after these.

### 3 — OOP: The 4 Pillars
> **Difficulty note (decided 11 Dec 2026):** Medium questions match the *hard* level of common service-company hiring assessments. Hard and Advanced go clearly beyond it: dispatch rules, constructor-chaining traps, overriding vs hiding edge cases, the fragile base class, JLS-level detail.

1. Encapsulation: invariants, immutability, defensive copies
2. Abstraction: interfaces as contracts, information hiding
3. Inheritance: method resolution, constructor chaining, fragile base class, composition over inheritance
4. Polymorphism: compile-time vs runtime, dynamic dispatch, vtables, covariant returns, overriding rules
5. SOLID with Java examples
6. Design patterns (GoF) with Java and Spring examples

### 4 — DSA in Java (with visualizer)
Complexity · Arrays · Strings · Hashing · Two pointers · Sliding window · Prefix sums · Binary search · Recursion and backtracking · Linked lists · Stacks and monotonic stack · Queues/Deques · Heaps · Trees · BST · Tries · Graphs (BFS, DFS, topological sort, Dijkstra, Bellman-Ford, Floyd-Warshall, union-find, MST) · Greedy · Dynamic programming · Bit manipulation · Segment tree and Fenwick tree

**Visualizer:** step-by-step animation with the matching Java line highlighted. It shows how an algorithm runs; you don't solve problems on the site.

### 5 — System Design: Fundamentals, HLD and LLD
- **Fundamentals:** scalability, latency vs throughput, CAP and PACELC, consistency models, load balancing, caching (patterns and eviction), CDN, database replication and sharding, indexes, SQL vs NoSQL, queues and streams, idempotency, rate limiting, consistent hashing, distributed locks, observability, back-of-the-envelope estimation
- **HLD:** how to run a design interview, from requirements to architecture to deep dives
- **LLD / machine coding:** Parking Lot, LRU Cache, Elevator, Movie booking, Expense splitter, Rate Limiter, Logger, Vending Machine, Snake & Ladder, Library Management
- **Real-world breakdowns** (see the format below): railway ticketing with a Tatkal-style burst, movie booking, chat app, video streaming, ride hailing, food delivery, e-commerce flash sale, UPI-style payments, social feed, timeline, collaborative docs, file storage, URL shortener, notification system, search autocomplete, web crawler, leaderboard

### 6 — JavaScript Core
Execution context · Hoisting and TDZ · Scope and closures · `this` · Prototypes · Classes · Event loop (microtasks vs macrotasks) · Promises and async/await · Modules · V8 memory and GC · Coercion and equality · Iterators/generators · Proxy/Reflect · DOM events · Browser APIs · Polyfills · TypeScript essentials

### 7 — React and Next.js
Rendering and reconciliation · Hooks internals · State management · Performance · Server Components · App Router · Data fetching and caching · Server actions · Route handlers (Next.js API) · Auth patterns · SEO
- **Starter templates:** full-stack JavaScript with Next.js API routes; Next.js + Express.js

### 8 — Linux
Filesystem · Permissions · Users/groups · Processes and signals · systemd · apt · Networking commands · `journalctl` · Shell scripting · SSH and keys · Cron

### 9 — Docker
1. Images and containers: layers, volumes, networks, limits, signals
2. Dockerfiles for Spring Boot and Next.js: multi-stage builds, cache, size
3. Compose, networks and data
4. Security and debugging

### 10 — AWS
IAM · EC2 · VPC · S3 · RDS · ECR + ECS/Fargate · ALB · Route 53 · CloudFront · Lambda · CloudWatch · Cost control

### 11 — Deployment: Ubuntu VPS from zero to production
SSH hardening → `ufw` → fail2ban → Java, Node, Docker, PostgreSQL → Spring Boot as a systemd service → Nginx reverse proxy → domain and DNS → HTTPS with Certbot → Docker Compose deployment → backups → GitHub Actions CI/CD → monitoring.
Five topics:
1. A server from zero: SSH keys, users, firewall, updates
2. nginx, domain, DNS and HTTPS
3. Java and Node as systemd services
4. Deploying with Docker Compose and GitHub Actions, without a gap
5. Running it: backups and restore, logs, monitoring, upgrades, incidents

**Capstone:** deploy this website itself this way.

### 12 — First Job / Enterprise Guide
Git workflow (branches, rebase, PRs) · code reviews · reading a large codebase · legacy Java 8/11 code · logging and debugging in production · Jira-style tickets · writing good commit messages and docs

---

## 3. Cross-cutting libraries (outside the sections)

| Library | What it is |
|---|---|
| **Cheat sheets** | One eye-catching page per topic and per section: colour-coded cards, diagrams, tables, key code. Download as PDF or PNG. |
| **X vs Y** | Comparison pages: `ArrayList` vs `LinkedList`, `HashMap` vs `ConcurrentHashMap`, `@Component` vs `@Bean`, JPA vs JDBC, REST vs gRPC, SQL vs NoSQL, Docker vs VM, Next.js API vs Express… |
| **Error encyclopedia** | Common errors with cause, fix and prevention: `LazyInitializationException`, `BeanCreationException`, CORS errors, port in use, `Permission denied (publickey)`… |
| **Under the hood** | Diagram gallery: JVM memory, `HashMap` buckets, Spring request lifecycle, Security filter chain, JS event loop, TCP/TLS handshake… |
| **Tricky code** | All "predict the output" questions in one place, filterable by language and level. |
| **Starter templates** | Downloadable project skeletons: Spring Boot + Next.js, Next.js full-stack (API routes), Next.js + Express. |
| **Prerequisite map** | A visual map of topics showing what to read before each one. Clicking a node opens the topic. |
| **Downloads** | Every topic, cheat sheet and whole section as PDF; every project and topic's code as ZIP. |

---

## 4. Page formats

### Topic page (complete, short, fun)
```
[Section › Topic]       [Status: Not started ▾]   [Official docs ↗]  [PDF ⬇]  [Code ZIP ⬇]
TL;DR               – 3–5 lines
The idea            – from scratch, plain words, one diagram
Under the hood      – internals, with diagram
Code                – short runnable examples, Copy on each
Gotchas             – traps and best practice
What changed        – version notes (only if relevant)
Cheat sheet         – link to the eye-catching one-pager
Questions (50)      – tabs: Medium | Hard | Advanced; filter by type
Mini projects       – related production-grade projects
Prev / Next
```

### Question
- **Level:** Medium / Hard / Advanced
- **Type:** Concept · Output prediction · Write code · Debug this · Scenario/design · Internals
- **Short answer**, then an expandable in-depth answer
- **Code** with Copy
- **Follow-ups** an interviewer would ask next
- **Common mistakes**
- **Official doc link**

### Real-world system breakdown
Every breakdown follows the same structure and uses original diagrams:
1. Problem overview and common myths
2. Requirements: functional, out of scope, non-functional (table with targets and reasons)
3. Back-of-the-envelope capacity estimation
4. Core entities and data model (ER diagram)
5. API design (endpoints, request/response, idempotency)
6. High-level architecture (detailed diagram) and data flow (sequence diagrams)
7. Deep dives: how each hard requirement is met
8. Trade-offs and interview tips
9. Summary cheat sheet

> All breakdowns on the site are original: written from scratch with our own diagrams, never copied from other guides.

### Mini project
1. Problem statement and requirements
2. Build it yourself first (hints only)
3. **Compare:** typical solution vs production solution (table + key code differences)
4. Design: diagram, data model, decisions
5. Full reference code, tests, load-test script
6. **Scaling to 1M:** capacity math, bottlenecks, what to scale next
7. Self-review checklist (to compare your own version)
8. How to plug it into your app
9. **Download ZIP**

---

## 5. Production standard for every mini project

Every project, no matter how small, meets this checklist. The scale target fits the project: **~1M users** for services, **~1M operations or entries** for libraries.

| Area | Requirement |
|---|---|
| Architecture | Stateless instances behind a load balancer; clear layers; config through environment variables |
| Data | Indexed queries, Flyway migrations, sized connection pool, no N+1, keyset pagination for large lists |
| Performance | Redis caching where reads dominate; async work through a queue; bounded memory |
| Correctness | Idempotent writes, optimistic locking, transactions with the right isolation |
| Resilience | Timeouts, retries with backoff, circuit breakers on external calls, graceful shutdown |
| Security | Input validation, rate limiting, secrets never in code, OWASP basics, secure headers |
| Observability | Structured logs, Micrometer/Prometheus metrics, tracing, health and readiness checks |
| Packaging | Multi-stage Dockerfile, Docker Compose stack, one command to run |
| Testing | Unit tests, integration tests with Testcontainers, k6 load test (services) or JMH benchmark (libraries) |
| Docs | README with design, how to plug in, load-test results and "Scaling to 1M" notes |

**Honest limit:** the code is designed and load-tested on one machine, and the 1M claim is backed by the design and the capacity math. Proving real 1M traffic needs real infrastructure; each README says exactly what to add (replicas, read replicas, Redis cluster, partitions).

### Starting project list
| Area | Projects |
|---|---|
| Core Java | LRU cache (thread-safe), custom thread pool, in-memory key-value store with TTL, producer-consumer pipeline, custom `HashMap`, token-bucket rate limiter, job scheduler |
| Spring Boot | JWT auth + refresh-token rotation, RBAC, global errors + API envelope, generic pagination/filtering, audit logging, idempotency keys, S3 presigned uploads, OTP/email with retry, Redis rate limiter, Kafka notifications with outbox, distributed lock, URL shortener |
| LLD | Parking lot, movie booking, expense splitter, elevator, vending machine |
| JavaScript / Next.js | Event emitter, promise pool, debounce/throttle, Next.js auth with Spring JWT, server-paginated data table, infinite scroll |
| DevOps | Production Dockerfiles, Compose stack (Spring + Postgres + Redis + Nginx), VPS bootstrap script, GitHub Actions deploy pipeline |

---

## 6. Architecture

```
 Browser ──► Next.js "web" (in the one app container, root Dockerfile)
              - public pages: static, cached with 'use cache' + tags
              - /admin console (client app, JWT)
              - /api/* proxy ──────────────┐
                                           ▼
             Spring Boot "api" (same container, 127.0.0.1:8080)
              - public read API, search, ZIP downloads
              - admin API (JWT), validation, publish rules
              - after every admin change: revalidate web cache + warm pages
                                           ▼
             PostgreSQL (Dokploy database) — the single source of truth
```

- **PostgreSQL is the source of truth.** All content is edited in the **admin console** after deployment. No rebuild or redeploy is needed for content.
- **`content/` folder** in git is the **seed**: on first start (empty database) the API imports it. The admin console can **export** everything back to this folder format, so the content stays open source on GitHub.
- **Spring Boot API** serves content with filters and full-text search, streams ZIP downloads, and owns all admin rules (the 50-question 15/20/15 rule is enforced before a topic can be published). Building it is full-stack Java practice.
- **Next.js** serves every public page from cache (see Performance below).

### Performance: "instant" by design
- Every public page is **prerendered and cached** (Next.js Cache Components with `'use cache'`, `cacheLife('max')` and tags). Visitors get static HTML; the API is not called per visit.
- **Admin save → instant update:** the API calls the web app's revalidate endpoint for exactly the affected tags, then **warms** those pages, so the next visitor already gets the fresh cached page.
- Links are **prefetched**, so navigation feels instant.
- Server components by default; client JavaScript only for small islands (progress, copy, search, tabs, diagrams). Mermaid loads only on pages that have diagrams.
- Code highlighting (Shiki) and MDX compile happen on the server, once per content change.
- API: indexed queries, no N+1, virtual threads, GZIP; search uses Postgres full-text GIN indexes.

### Deployment on Dokploy
- **One app container** (changed 13 Dec 2026, following the ANKUSH ONE setup): Application → GitHub repo → Build type **Dockerfile**, Dockerfile `Dockerfile` at the repo root, context `.`. `docker/start.sh` runs the API and the site together; only port 3000 is exposed. No Docker Compose.
- **Database:** a separate container, the Dokploy PostgreSQL service; its internal URL goes into the app's env.
- Step-by-step: [DEPLOY.md](DEPLOY.md).
- Push to GitHub → Dokploy rebuilds (code changes only). Content changes never need a rebuild.
- Full steps and env vars: `DEPLOY.md`.
- **Progress** is stored in the browser (no login). Export/import as a JSON file to move it to another device.
- **Diagrams:** Mermaid for flows, sequences and ER diagrams (written as text, easy to add); hand-built SVG components for flagship architecture diagrams and cheat sheets.
- **PDFs** are generated at build time, so downloads are instant.

### Tech stack
| Layer | Choice |
|---|---|
| Backend | Java 21 LTS, Spring Boot 4.2, Maven, Spring Data JPA, Flyway, Spring Security + JWT (admin), virtual threads |
| Database | PostgreSQL (source of truth) with `tsvector` full-text search |
| Frontend | Next.js 16.5 (App Router, Cache Components), TypeScript, Tailwind CSS 4, MDX, Shiki, Mermaid |
| Build | Playwright for PDFs; GitHub Actions |
| Dev | Local PostgreSQL |
| Deploy | Dokploy on an Ubuntu VPS: one app container (root `Dockerfile`) plus a PostgreSQL container |

### Repository layout
```
Ankush Personal Project/
├── PLAN.md  README.md  CONTRIBUTING.md  LICENSE
├── Dockerfile  docker/start.sh   # one container: API + site
├── api/                         # Spring Boot
│   └── src/main/java/dev/devshastra/
│       ├── section/ topic/ question/ project/ breakdown/
│       ├── content/             # importer: content/ → DB
│       ├── download/            # ZIP streaming
│       ├── search/
│       └── common/              # errors, API envelope, config
├── web/                         # Next.js
│   └── src/app/
│       ├── page.tsx                          # home: sections + overall progress
│       ├── [section]/page.tsx                # section overview + progress bar
│       ├── [section]/[topic]/page.tsx        # topic page
│       ├── cheatsheets/ compare/ errors/ under-the-hood/ tricky-code/
│       ├── system-design/[slug]/page.tsx     # real-world breakdowns
│       ├── projects/[slug]/page.tsx
│       ├── templates/  map/  visualizer/[algo]/  search/
├── content/
│   ├── sections.yaml
│   ├── java-core/17-collections-internals/
│   │   ├── meta.yaml            # title, order, prerequisites, docs links
│   │   ├── lesson.mdx
│   │   ├── cheatsheet.mdx
│   │   └── questions.yaml       # 50 questions
│   ├── compare/ errors/ under-the-hood/ breakdowns/ templates/
│   └── projects/jwt-auth-refresh/
│       ├── project.yaml  README.mdx
│       └── code/                # full runnable project → ZIP
└── infra/                       # nginx, VPS scripts, CI workflows
```

### `questions.yaml` example
```yaml
- id: hashmap-resize
  level: hard            # medium | hard | advanced
  type: internals        # concept | output | code | debug | scenario | internals
  question: What happens when a HashMap resizes, and why is the capacity a power of two?
  short: Capacity doubles; each entry stays at index i or moves to i + oldCap, decided by one hash bit.
  answer: |
    (in-depth markdown)
  code: |
    // java
  followUps: [Why was treeification added in Java 8?]
  mistakes: [Thinking every entry is rehashed from scratch]
  docs: https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html
  tags: [collections, hashing]
```

### API (first version)
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/sections` | All sections with topic counts |
| GET | `/api/sections/{slug}` | Section + ordered topics |
| GET | `/api/topics/{section}/{topic}` | Lesson, cheat sheet, metadata |
| GET | `/api/topics/{section}/{topic}/questions?level=&type=&page=` | Filtered questions |
| GET | `/api/projects` · `/api/projects/{slug}` | Mini projects |
| GET | `/api/breakdowns` · `/api/breakdowns/{slug}` | System design breakdowns |
| GET | `/api/compare` · `/api/errors` · `/api/tricky-code` | Libraries |
| GET | `/api/map` | Prerequisite graph |
| GET | `/api/download/project/{slug}` · `/api/download/topic/{section}/{topic}` | ZIP streams |
| GET | `/api/search?q=` | Full-text search |
| POST | `/api/admin/reimport` | Re-import content (secured) |

---

## 7. Build schedule

| Dates | Phase | Output |
|---|---|---|
| 10–12 Dec | **Platform** | Repo, Postgres, Spring Boot API (importer, search, ZIP), Next.js shell: topic page, question filters, progress bar, cheat sheet layout, Mermaid diagrams, Copy, downloads. One topic + one project end to end. |
| 13–19 Dec | **Java Core** | Section 1 + Java Cookbook + cheat sheets + core-Java projects |
| 20–23 Dec | **Full-Stack Java** | Section 2 core topics + Spring projects + starter template |
| 24–25 Dec | **OOP** | Section 3 |
| 26–27 Dec | **DSA** | Section 4 core patterns + visualizer v1 |
| After 28 Dec | **The rest** | System Design (fundamentals, LLD, breakdowns), JavaScript, React/Next.js, Linux, Docker, AWS, VPS deployment (deploy this site), First Job guide, PDF generation, prerequisite map, open-source launch |

**Volume:** about 150 topics × 50 questions ≈ 7,500 Q&As, plus cheat sheets, breakdowns and ~35 production-grade projects. Content is written in batches, Java first, and every answer links to official docs so it can be checked. Before 28 Dec, quality on Java, Spring, OOP and DSA comes before quantity elsewhere.

**Your time:** building the site must not replace studying. Claude builds the platform and drafts the content; you study each topic as it lands.

---

## 8. Definition of done
- **Topic:** complete from basics to internals, 10–20 min read, cheat sheet, 50 questions (15/20/15) with answers and docs links
- **Breakdown:** all 9 parts, with an architecture diagram and sequence diagrams
- **Project:** meets every row of the production standard; tests and load test pass; ZIP downloads correctly
- **Platform:** a local PostgreSQL + `./mvnw spring-boot:run` + `npm run dev` brings up the whole site
