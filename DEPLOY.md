# Deploying DevShastra on Dokploy

DevShastra runs as **two Dokploy Applications from the same GitHub repository**, plus a Dokploy **PostgreSQL** database.

```
Browser ──HTTPS──▶ web (Next.js, public domain) ──/api/* proxy──▶ api (Spring Boot, no domain) ──▶ PostgreSQL
                    ▲                                                │
                    └──────── /internal/revalidate (secret) ◀────────┘  after every admin save
```

- Only **web** gets a domain. The API is reached through web's `/api/*` proxy on Dokploy's internal network.
- Every page is served from the Next.js cache. When you save something in the admin console, the API tells web which pages changed and requests them again, so the live site updates in under a second.

## What you need

- A server with Dokploy installed, and a domain pointing at it (an `A` record).
- This repository on GitHub, connected to Dokploy (Settings → Git → GitHub).
- Three secrets. Generate each one with `openssl rand -base64 48`:
  - an admin password (at least 12 characters, you will type it to sign in),
  - `DEVSHASTRA_JWT_SECRET` (at least 32 characters),
  - `REVALIDATE_SECRET` (at least 32 characters, the **same value** in api and web).

## 1. Create the project and database

1. **Projects → Create Project** → name it `devshastra`.
2. In the project: **Create Service → Database → PostgreSQL**.
   - Database name `devshastra`, user `devshastra`, a strong password. Version 17.
   - Deploy it. On its page, copy the **Internal Host** (looks like `devshastra-db-ab12cd`).
   - Optional but recommended: **Backups** tab → schedule daily backups to S3.

## 2. Create the `api` application

**Create Service → Application** → name `api`.

| Tab | Setting | Value |
|---|---|---|
| General → Provider | GitHub | this repo, branch `main` |
| General → Build Type | Dockerfile | |
| | Docker File | `api/Dockerfile` |
| | Docker Context Path | `.` |
| Environment | see below | |
| Domains | **none** | the API stays private |

Environment:

```env
DB_URL=jdbc:postgresql://<postgres internal host>:5432/devshastra
DB_USER=devshastra
DB_PASSWORD=<postgres password>
DEVSHASTRA_ADMIN_USERNAME=admin
DEVSHASTRA_ADMIN_PASSWORD=<admin password>
DEVSHASTRA_JWT_SECRET=<secret>
REVALIDATE_SECRET=<secret shared with web>
WEB_INTERNAL_URL=http://<web app name>:3000
SITE_URL=https://<your domain>
SHOW_DRAFTS=false
GOOGLE_CLIENT_ID=<optional, for learner Google sign-in>
GOOGLE_CLIENT_SECRET=<optional>
```

Google sign-in for learners is on only when both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set; leave them out and learners sign in with passkeys only. To set it up, create an OAuth client of type *Web application* in Google Cloud Console (APIs & Services → Credentials) with the authorised redirect URI `https://<your domain>/api/auth/google/callback`. DevShastra asks Google for `openid profile` only.

Optional API settings with safe defaults: `DB_POOL_SIZE` (10), `SEED_IF_EMPTY` (true: import `content/` into an empty database), `PORT` (8080). `CONTENT_DIR` is set by the Dockerfile.

`SITE_URL` must be the exact public address (scheme and host, no path). Admin passkeys are tied to that host name: if the domain changes later, passkeys saved for the old one stop working and you add new ones (the password still works).

`<web app name>` is the **App Name** Dokploy shows on the web application's General tab (for example `devshastra-web-x1y2z3`). Create the web application first if you want to copy it, or fill it in afterwards and redeploy the API.

Deploy. On the first start the API creates the tables (Flyway) and, because the database is empty, imports the `content/` folder from the repository.

## 3. Create the `web` application

**Create Service → Application** → name `web`.

| Tab | Setting | Value |
|---|---|---|
| General → Provider | GitHub | same repo, branch `main` |
| General → Build Type | Dockerfile | |
| | Docker File | `web/Dockerfile` |
| | Docker Context Path | `web` |
| Environment | see below | |
| Domains | your domain | container port **3000**, HTTPS on, certificate Let's Encrypt |

Environment:

```env
API_INTERNAL_URL=http://<api app name>:8080
REVALIDATE_SECRET=<same secret as the api>
SITE_URL=https://<your domain>
```

Deploy. In the logs you should see:

```
[devshastra] cache filled on start-up: N pages
```

The image is built without the API (Dokploy builds cannot reach it), so on start-up web fetches everything once and caches it. It retries until the API is up, so the start order does not matter.

## 4. Check it

- `https://<your domain>/` shows the 12 sections.
- `https://<your domain>/admin` → sign in with the admin username and password.
- Admin → **Passkeys** → *Add passkey*. Next time, use *Sign in with a passkey*. A Windows Hello PIN, Google Password Manager, iCloud Keychain, a phone or a security key all work; no camera or fingerprint reader is needed.
- Edit a section's tagline, save, and reload the home page: the change is there.

## Day-to-day

- **Writing content:** use the admin console. Drafts stay hidden until a topic passes the quality rules (lesson, cheat sheet, docs link, exactly 15 Medium / 20 Hard / 15 Advanced questions).
- **Back up content to git:** Admin → Import / export → *Download content ZIP*, unzip it over `content/`, commit. The database is the source of truth; git is your readable backup and history.
- **Load content from git:** commit to `content/`, redeploy the API, then Admin → Import / export → *Replace all content*. This replaces everything in the database, so export first if you edited anything in the admin console.
- **Auto deploy:** turn on *Autodeploy* for both applications so a push to `main` redeploys them.
- **After deploying a new web version:** nothing to do; the start-up fill rebuilds the cache. *Refresh all pages* in the admin console does the same on demand.
- **Portal tracks and mocks** come from `content/` in git and are reloaded on every API start. After a content-only change you can also use Admin → **Tracks & review** → *Reload tracks and mocks* (if the folder has errors, the stored tracks are kept and the errors are listed). *Validate the folder* checks it without storing anything.
- **Reviewing content:** Admin → **Tracks & review** lists, per track, everything still marked `needs-human-review` with its source link. Set `review: verified` in the file, commit, and reload.
- **Back up learner data:** learners can export their own data (JSON and CSV on `/me`), but there is no admin export of everyone's progress. Back up the database with Dokploy's scheduled PostgreSQL backups (or `pg_dump`).

## Notes

- Run **one replica** of web. The page cache is kept in each web container; several replicas would need a shared cache handler (Redis) so a save refreshes all of them.
- The API needs about 512 MB of memory, web about 256 MB.
- `/internal/revalidate` only accepts requests with the right `REVALIDATE_SECRET`. Admin sign-in is limited to 5 failed attempts per 15 minutes per IP. Graded submissions are limited to 30 per 5 minutes, per learner or, for guests, per IP.
- Those IP limits read the client address from `X-Forwarded-For`. The router in front of web must set it and drop any value the client sent; Traefik, Dokploy's router, ignores forwarded headers from clients it does not trust. Without such a router, every guest shares one limit.
- If you lose the admin password, set a new `DEVSHASTRA_ADMIN_PASSWORD` in the API's environment and redeploy.
- The API refuses request bodies over 2 MB (16 MB for `/api/me/merge`) with 413, before parsing them. Admin uploads use the multipart limit (25 MB).
- Web sends security headers on every response: a CSP that forbids framing, plugins and foreign form posts, `Permissions-Policy`, COOP, and HSTS (one year). HSTS only takes effect over HTTPS, so serve the site over HTTPS only.
- **Offline (PWA):** `public/sw.js` is the service worker. It must reach browsers fresh, so it is sent with `Cache-Control: no-cache`; do not let a CDN cache it. Pages are fetched network first, so a deploy reaches online visitors at once. If you change the worker's caching rules, bump `VERSION` in it so old caches are dropped. `/api` and `/admin` are never cached.
