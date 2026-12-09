# DevShastra

**Jugaad nahi, production-grade.**

A free, organised developer library: Java Core, full-stack Java (Spring Boot), OOP, DSA, system design, JavaScript, React/Next.js, Linux, Docker, AWS and deployment. Every topic goes from scratch to internals, with the top 50 interview questions (15 Medium, 20 Hard, 15 Advanced), an eye-catching cheat sheet, official docs links and production-grade mini projects you can download and plug in.

Information and materials only: no accounts, no gamification. Readers mark topics as not started, in progress or completed, and that progress stays in their browser.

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
SHOW_DRAFTS=true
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

Open http://localhost:3000, and http://localhost:3000/admin for the admin console.

With Docker instead: copy `.env.example` to `.env`, fill it in, and run `docker compose up --build`.

## Writing content

Each topic is a folder `content/<section>/<NN-topic-slug>/` with:

- `meta.yaml`: title, summary, read time, status, prerequisites, tags, official docs links
- `lesson.mdx`: the lesson (10–20 minutes). Markdown, tables, ```mermaid diagrams, and `<Callout type="tip|info|warn">`
- `cheatsheet.mdx`: `<Sheet>` with colour-coded `<Card title="…" color="saffron|indigo|sky|green|amber|rose|violet|slate">` cards
- `questions.yaml`: exactly 15 Medium, 20 Hard and 15 Advanced questions, each with a short answer, full answer, optional code, follow-ups, common mistakes and an official docs link

A topic can be published only when it is complete. The API checks this on import and on every save.

## License

[MIT](LICENSE): free to use, change and share, including in commercial projects, as long as the copyright notice is kept.
