# Deploying DevShastra

DevShastra runs as **two containers**: one for the app and one for the database. No Docker Compose.

```
Browser ──HTTPS──▶ app container (port 3000)                          ──▶ PostgreSQL container
                   ├─ Next.js site, serves every page and /api/*
                   └─ Spring Boot API on 127.0.0.1:8080 (not reachable from outside)
```

- The **app** image is built from the `Dockerfile` at the repository root. `docker/start.sh` starts the API and the site together; if either stops, the container stops and Docker restarts it.
- Only port **3000** is exposed. The site forwards `/api/*` to the API inside the container.
- When you save something in the admin console, the API tells the site which pages changed, so the live site updates in a second or two.
- The **database** is its own container: Dokploy's PostgreSQL service, or `postgres:17` with `docker run`.

There are two ways to run it: [Dokploy](#a-dokploy) (recommended) or [plain Docker](#b-plain-docker-no-dokploy).

## What you need

- A server with about 2 GB of RAM (the first build needs it; the app then uses about 500 MB) and a domain pointing at it (an `A` record).
- This repository on GitHub.
- Four secrets. Generate each one with `openssl rand -base64 48` (use `openssl rand -hex 24` for the database password, so it has no `/` or `+`):
  - the database password,
  - the admin password (at least 12 characters, you type it to sign in),
  - `DEVSHASTRA_JWT_SECRET` (at least 32 characters),
  - `REVALIDATE_SECRET` (at least 32 characters).

## The environment

The app container reads these variables. Ports and the internal addresses between the API and the site are fixed in `docker/start.sh`, so you don't set them.

```env
# Database (the separate PostgreSQL container)
DB_URL=jdbc:postgresql://<database host>:5432/devshastra
DB_USER=devshastra
DB_PASSWORD=<database password>

# Admin console
DEVSHASTRA_ADMIN_USERNAME=admin
DEVSHASTRA_ADMIN_PASSWORD=<admin password>
DEVSHASTRA_JWT_SECRET=<secret>
REVALIDATE_SECRET=<secret>

# The exact public address: https, no path, no trailing slash
SITE_URL=https://<your domain>

# Optional: learner Google sign-in (set both, or leave both out)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

- `DB_URL` holds the host and database name only, no user or password.
- Use the database's Internal Host name, not its IP address. On a server with Tailscale MagicDNS, Docker copies the host's search domain into every container, and the container's own lookup can't find Dokploy database names. The API handles this: when the system can't resolve the database host, it asks Docker's DNS (`127.0.0.11`) for exactly that name on each new connection, and logs `found through Docker's DNS` once (`DockerDnsSocketFactory`, set in `org/postgresql/driverconfig.properties`). `DEVSHASTRA_DNS_SERVER` changes that server; you shouldn't need it.
- `SITE_URL` must be the address people type. Admin and learner passkeys are tied to that host name, and sign-in requests must come from it.
- Google sign-in is on only when both Google variables are set. Create an OAuth client of type *Web application* in Google Cloud Console (APIs & Services → Credentials) with the authorised redirect URI `https://<your domain>/api/auth/google/callback`. DevShastra asks Google for `openid profile` only.
- Optional, with safe defaults: `DB_POOL_SIZE` (10), `SEED_IF_EMPTY` (true: import `content/` into an empty database).
- The image sets the memory split: `JAVA_TOOL_OPTIONS` caps the API's heap at 448 MB and `NODE_OPTIONS` the site's at 256 MB. Give the container about 1 GB. If the site restarts with `JavaScript heap out of memory` in the log, look for a page that has grown to several MB before raising the limit.

## A. Dokploy

### 1. Project and database

1. **Projects → Create Project** → name it `devshastra`.
2. In the project: **Create Service → Database → PostgreSQL**.
   - Database name `devshastra`, user `devshastra`, the database password. Docker image `postgres:17`.
   - Leave **External Port** empty: only the app talks to it, over Dokploy's network.
   - Deploy it. On its General tab, copy the **Internal Host** (looks like `devshastra-db-ab12cd`).
   - **Backups** tab → schedule daily backups (to S3 or another destination). This is the only copy of learner progress.

### 2. The app

1. **Create Service → Application** → name `devshastra`.
2. **General:**
   - Provider: **GitHub**, this repository, branch `main`.
   - Build Type: **Dockerfile**. Docker File: `Dockerfile`. Docker Context Path: `.`
3. **Environment:** paste the block from [The environment](#the-environment) and fill it in. `DB_URL` uses the Internal Host from step 1: `jdbc:postgresql://devshastra-db-ab12cd:5432/devshastra`.
4. **Advanced → Resources:** memory limit about **1 GB**.
5. **Domains → Add Domain:** your domain, path `/`, **container port 3000**, HTTPS on, certificate **Let's Encrypt**.
6. **Deploy.** The first build takes 5–10 minutes. On the first start the API creates the tables, imports `content/` (the database is empty), and the site fills its page cache. The log shows:

   ```
   Imported content folder /app/content ...
   Synced 15 portal tracks ...
   [devshastra] cache filled on start-up: N pages
   ```

   The container turns **healthy** when the API is ready and the site answers.
7. **Autodeploy** (General tab): on means every push to `main` rebuilds and restarts the app. Turn it off if you'd rather deploy by hand.

## B. Plain Docker (no Dokploy)

On the server, from a checkout of the repository. Put the variables from [The environment](#the-environment) in a file outside the checkout, for example `/srv/devshastra/app.env` (`chmod 600`), with `DB_URL=jdbc:postgresql://devshastra-db:5432/devshastra`.

1. A network, so the two containers can find each other by name:

   ```bash
   docker network create devshastra
   ```

2. The database, with its data in a named volume:

   ```bash
   docker run -d --name devshastra-db --network devshastra --restart unless-stopped \
     -e POSTGRES_DB=devshastra -e POSTGRES_USER=devshastra -e POSTGRES_PASSWORD='<database password>' \
     -v devshastra-pgdata:/var/lib/postgresql/data \
     postgres:17
   ```

3. Build the app image:

   ```bash
   docker build -t devshastra:latest .
   ```

4. Run it:

   ```bash
   docker run -d --name devshastra --network devshastra --restart unless-stopped \
     --env-file /srv/devshastra/app.env --memory 1g \
     -p 127.0.0.1:3000:3000 \
     devshastra:latest
   ```

   `-p 127.0.0.1:3000:3000` keeps port 3000 off the internet: put a reverse proxy with HTTPS (Caddy, nginx, Traefik) in front and point it at `127.0.0.1:3000`. The proxy must set `X-Forwarded-For` and `X-Forwarded-Proto`.

5. Check it: `docker logs -f devshastra` (look for `cache filled on start-up`) and `docker ps` (status `healthy`).

**Updating:** `git pull`, `docker build -t devshastra:latest .`, then `docker rm -f devshastra` and the same `docker run` again. The database container keeps running.

**Backups:** `docker exec devshastra-db pg_dump -U devshastra -Fc devshastra > devshastra-$(date +%F).dump`, on a schedule (cron), copied off the server.

## Check it

- `https://<your domain>/` shows the sections.
- `https://<your domain>/admin` → sign in with the admin username and password.
- Admin → **Passkeys** → *Add passkey*. Next time, use *Sign in with a passkey*. A Windows Hello PIN, Google Password Manager, iCloud Keychain, a phone or a security key all work; no camera or fingerprint reader is needed.
- Edit a section's tagline, save, and reload that section's page: the change is there.
- On a phone, open `/learn` and install the app from the browser menu.

## Day-to-day

- **Writing content:** use the admin console. A page is live as soon as you create it. The dashboard lists what a page still misses (lesson, cheat sheet, docs link, 15 Medium / 20 Hard / 15 Advanced questions), but nothing is blocked. *Hide* takes a page off the site.
- **Back up content to git:** Admin → Import / export → *Download content ZIP*, unzip it over `content/`, commit. The database is the source of truth; git is your readable backup and history.
- **New library content from git:** commit it to `content/` and redeploy. On every start the API adds the sections, topics, entries and projects that are new in the folder and leaves everything stored as it is. A page you deleted or renamed in the admin console does not come back.
- **Changed library content from git:** a deploy does not update pages that are already stored. Admin → Import / export → *Replace all content* does, for everything in the database, so export first if you edited anything in the admin console.
- **After a deploy:** nothing to do; the start-up fill rebuilds the page cache. *Refresh all pages* in the admin console does the same on demand.
- **Portal tracks and mocks** come from `content/` in git and are reloaded on every start. After a content-only change you can also use Admin → **Tracks** → *Reload tracks and mocks* (if the folder has errors, the stored tracks are kept and the errors are listed). *Validate the folder* checks it without storing anything.
- **Back up learner data:** learners can export their own data (JSON and CSV on `/me`), but there is no admin export of everyone's progress. Back up the database with Dokploy's scheduled PostgreSQL backups, or `pg_dump` (see B).

## Notes

- Run **one** app container. The page cache lives inside it; several replicas would need a shared cache handler (Redis) so a save refreshes all of them.
- Memory measured on JDK 21 after loading the main pages: API about 250 MB, site about 200 MB.
- The API listens on `127.0.0.1` inside the container, so only the site can reach it. Its health endpoint (`/actuator/health`) is not public.
- `/internal/revalidate` only accepts requests with the right `REVALIDATE_SECRET`. Admin sign-in is limited to 5 failed attempts per 15 minutes per IP. Graded submissions are limited to 30 per 5 minutes, per learner or, for guests, per IP.
- Those IP limits read the client address from `X-Forwarded-For`. The router in front of the app must set it and drop any value the client sent; Traefik, Dokploy's router, ignores forwarded headers from clients it does not trust. Without such a router, every guest shares one limit.
- If you lose the admin password, set a new `DEVSHASTRA_ADMIN_PASSWORD` in the app's environment and redeploy.
- The API refuses request bodies over 2 MB (16 MB for `/api/me/merge`) with 413, before parsing them. Admin uploads use the multipart limit (25 MB).
- Web sends security headers on every response: a CSP that forbids framing, plugins and foreign form posts, `Permissions-Policy`, COOP, and HSTS (one year). HSTS only takes effect over HTTPS, so serve the site over HTTPS only.
- **Offline (PWA):** `public/sw.js` is the service worker. It must reach browsers fresh, so it is sent with `Cache-Control: no-cache`; do not let a CDN cache it. Pages are fetched network first, so a deploy reaches online visitors at once. If you change the worker's caching rules, bump `VERSION` in it so old caches are dropped. `/api` and `/admin` are never cached.
