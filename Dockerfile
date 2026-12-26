# syntax=docker/dockerfile:1.7
# DevShastra in ONE container: the Spring Boot API and the Next.js site together.
# The database is a separate container (Dokploy PostgreSQL, or `docker run postgres:17`). No compose.
#
#   docker build -t devshastra .
#
# Only port 3000 is served. The API listens on 127.0.0.1:8080 inside the container and is reached through
# the site's /api/* proxy. Dokploy: Application, Build Type Dockerfile, Docker File `Dockerfile`, context `.`.

# ---- API: Spring Boot jar ----
FROM maven:3-eclipse-temurin-21 AS api
WORKDIR /src
COPY api/pom.xml ./
# Dependencies first, so a code change doesn't download them again.
RUN --mount=type=cache,target=/root/.m2 mvn -q -B dependency:go-offline
COPY api/src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -q -B package -DskipTests \
 && cp target/*.jar app.jar \
 && java -Djarmode=tools -jar app.jar extract --destination /extracted

# ---- Web: Next.js standalone server ----
# Debian (glibc), not Alpine: the server runs in the Ubuntu-based Java image below.
FROM node:26-bookworm-slim AS web
WORKDIR /app
COPY web/package.json web/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY web/ ./
# The API can't be reached while the image builds. Pages are built empty and filled on start-up
# (web/src/instrumentation.ts), so the first visitor still gets a cached page.
ENV NEXT_TELEMETRY_DISABLED=1 \
    DEVSHASTRA_OFFLINE_BUILD=1
RUN npm run build

# ---- Run both ----
FROM eclipse-temurin:21-jre
# tini starts both programs and passes stop signals to them; curl is for the health check.
# libatomic1: the Node binary links libatomic.so.1 (Node's own Debian image installs it too).
RUN apt-get update \
 && apt-get install -y --no-install-recommends tini curl libatomic1 \
 && rm -rf /var/lib/apt/lists/* \
 && useradd --system --uid 10001 --user-group app
COPY --from=web /usr/local/bin/node /usr/local/bin/node
# Fail the build, not the running container, if Node is missing a shared library.
RUN node --version
WORKDIR /app
COPY --from=api /extracted ./api/
# Library seed (imported when the database is empty) and portal tracks (re-read on every start).
COPY content ./content
# The site saves finished pages under web/.next, so the app user must own it. Without that, every page
# that leaves the small memory cache is rendered again on each visit.
COPY --from=web --chown=app:app /app/.next/standalone ./web/
COPY --from=web --chown=app:app /app/.next/static ./web/.next/static
COPY --from=web /app/public ./web/public
COPY docker/start.sh ./start.sh
RUN chmod 755 start.sh
USER app

# Memory: about 1 GB for the container. The API's heap is capped so the site keeps its share.
ENV CONTENT_DIR=/app/content \
    NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    JAVA_TOOL_OPTIONS="-Xmx448m -XX:+UseSerialGC -XX:+ExitOnOutOfMemoryError" \
    NODE_OPTIONS="--max-old-space-size=256"
EXPOSE 3000
# Healthy once the API is migrated and ready and the site answers. The first start takes about a minute.
HEALTHCHECK --interval=15s --timeout=5s --start-period=120s --retries=5 \
  CMD curl -fsS -o /dev/null http://127.0.0.1:8080/actuator/health/readiness \
   && curl -fsS -o /dev/null http://127.0.0.1:3000/robots.txt || exit 1
ENTRYPOINT ["/usr/bin/tini", "-g", "--", "/app/start.sh"]
