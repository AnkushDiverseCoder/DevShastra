/*
 * DevShastra service worker: lets learners read saved lessons and practise saved sets offline.
 *
 * - Pages (navigations): network first, so online visitors always get the latest page; a copy is kept,
 *   and served when the network fails. With no copy, the /offline page is shown.
 * - /_next/static: cache first (file names carry a content hash).
 * - Runners, icons and other same-origin files: served from the cache, refreshed in the background.
 * - /api and /admin are never cached: learner data and the admin console always go to the network.
 * - A page can ask to save a list of URLs ({type: "save", urls}) and to list saved pages ({type: "list"}).
 *
 * Bump VERSION when this file's caching rules change; old caches are deleted on activate.
 */
const VERSION = "v1";
const PAGES = `ds-pages-${VERSION}`;
const STATIC = `ds-static-${VERSION}`;
const FILES = `ds-files-${VERSION}`;
const KEEP = [PAGES, STATIC, FILES];
const OFFLINE_URL = "/offline";
const MAX_PAGES = 400;
const NETWORK_TIMEOUT_MS = 6000;

self.addEventListener("install", (event) => {
  // The offline page and the scripts it loads, so it can render with no network at all.
  event.waitUntil(savePage(OFFLINE_URL, { cache: "reload" }).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("ds-") && !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function neverCache(url) {
  return url.pathname.startsWith("/api/") || url.pathname === "/api" || url.pathname.startsWith("/admin");
}

function isRsc(request, url) {
  return request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
}

async function trimPages() {
  const cache = await caches.open(PAGES);
  const keys = await cache.keys();
  const extra = keys.length - MAX_PAGES;
  for (let i = 0; i < extra; i++) {
    if (new URL(keys[i].url).pathname !== OFFLINE_URL) await cache.delete(keys[i]);
  }
}

function pageKey(url) {
  // One copy per path: query strings (?lesson=…) render the same static page.
  return new Request(url.origin + url.pathname);
}

async function fromNetworkWithTimeout(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function handleNavigation(request, url) {
  try {
    const response = await fromNetworkWithTimeout(request);
    if (response.ok && response.type === "basic" && (response.headers.get("Content-Type") || "").includes("text/html")) {
      const copy = response.clone();
      caches.open(PAGES).then((c) => c.put(pageKey(url), copy)).then(trimPages);
    }
    return response;
  } catch {
    const cache = await caches.open(PAGES);
    return (await cache.match(pageKey(url))) || (await cache.match(OFFLINE_URL)) || Response.error();
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const fresh = fetch(request)
    .then((response) => {
      if (response.ok && response.type === "basic") cache.put(request, response.clone());
      return response;
    })
    .catch(() => undefined);
  return hit || (await fresh) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || neverCache(url)) return;
  // React Server Component payloads depend on request headers; leave them to the network. When it is down,
  // Next.js falls back to a full page load, which the navigation handler below serves from the cache.
  if (isRsc(request, url)) return;
  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request, url));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC));
  } else if (!url.pathname.startsWith("/_next/")) {
    event.respondWith(staleWhileRevalidate(request, FILES));
  }
});

/** Saves a page and the scripts and styles it loads, so it works offline later. */
async function savePage(path, init = {}) {
  const url = new URL(path, self.location.origin);
  if (url.origin !== self.location.origin || neverCache(url)) return false;
  const response = await fetch(url.href, { credentials: "same-origin", ...init });
  if (!response.ok) return false;
  const html = await response.clone().text();
  await (await caches.open(PAGES)).put(pageKey(url), response);
  const assets = new Set();
  for (const m of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) assets.add(m[1]);
  const statics = await caches.open(STATIC);
  await Promise.all(
    [...assets].map(async (a) => {
      if (!(await statics.match(a))) {
        const r = await fetch(a);
        if (r.ok) await statics.put(a, r);
      }
    }),
  );
  return true;
}

self.addEventListener("message", (event) => {
  const data = event.data || {};
  const port = event.ports && event.ports[0];
  if (!port) return;
  if (data.type === "save" && Array.isArray(data.urls)) {
    event.waitUntil(
      (async () => {
        let saved = 0;
        let failed = 0;
        for (const u of data.urls.slice(0, 200)) {
          try {
            if (await savePage(String(u))) saved++;
            else failed++;
          } catch {
            failed++;
          }
          port.postMessage({ type: "progress", saved, failed, total: data.urls.length });
        }
        await trimPages();
        port.postMessage({ type: "done", saved, failed, total: data.urls.length });
      })(),
    );
  } else if (data.type === "list") {
    event.waitUntil(
      caches
        .open(PAGES)
        .then((c) => c.keys())
        .then((keys) =>
          port.postMessage({
            type: "list",
            paths: keys.map((k) => new URL(k.url).pathname).filter((p) => p !== OFFLINE_URL),
          }),
        ),
    );
  }
});
