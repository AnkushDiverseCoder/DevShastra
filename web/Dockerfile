# syntax=docker/dockerfile:1.7
# DevShastra web (Next.js). Build context: the web/ folder.
# Dokploy: Build Type = Dockerfile, Docker File = web/Dockerfile, Docker Context Path = web

# ---- Dependencies ----
FROM node:26-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

# ---- Build ----
FROM node:26-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The API is not reachable while Dokploy builds the image. Pages are built empty and filled on
# start-up (see src/instrumentation.ts), so the first visitor still gets a cached page.
ENV NEXT_TELEMETRY_DISABLED=1 \
    DEVSHASTRA_OFFLINE_BUILD=1
RUN npm run build

# ---- Run ----
FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
USER app
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/robots.txt >/dev/null || exit 1
CMD ["node", "server.js"]
