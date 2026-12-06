/*
 * TÉCAP service worker. It does three things and nothing else:
 *   1. shows /offline.html when a page cannot be loaded without a network;
 *   2. keeps the static files of the app (scripts, fonts, icons) so they load fast, and refreshes
 *      them in the background;
 *   3. waits, once a new version is installed, until the person agrees to switch to it.
 *
 * It never touches another origin (the database and sign-in live elsewhere), never stores a page,
 * and never stores a request that carries credentials. Nothing personal is ever cached.
 *
 * To invalidate every cache at once, change VERSION: the next activation deletes the old ones.
 */
const VERSION = 'v1';
const STATIC_CACHE = `tecap-static-${VERSION}`;
const DATA_CACHE = `tecap-data-${VERSION}`;
const OFFLINE_URL = '/offline.html';
const PRECACHE = [OFFLINE_URL, '/icons/icon-192.png'];

const STATIC_PATH =
  /^\/(_expo\/static\/|assets\/|icons\/)|\.(?:js|css|woff2?|ttf|png|jpe?g|svg|ico|webp)$/;
/** Places that must always come fresh from the network, whatever else matches. */
const NEVER_CACHE = /^\/(auth|j|confirm|api|rest|functions)(\/|$)/;

self.addEventListener('install', (event) => {
  // No skipWaiting here: the page asks for it (message below) once the person accepts the update.
  event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, DATA_CACHE]);
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith('tecap-') && !keep.has(name))
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

/** A response worth keeping: a successful answer from our own origin, with no cookie. */
function storable(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') return false;
  if (response.headers.get('set-cookie')) return false;
  const control = (response.headers.get('cache-control') || '').toLowerCase();
  return !/no-store|private/.test(control);
}

/** Shows the cached copy at once and refreshes it in the background. */
async function staleWhileRevalidate(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  const refresh = fetch(request)
    .then((response) => {
      if (storable(response)) cache.put(request, response.clone());
      return response;
    })
    .catch(() => undefined);
  if (cached) return cached;
  const fresh = await refresh;
  return fresh || Response.error();
}

/** The network first; the last good copy only when the network fails. */
async function networkFirst(request) {
  const cache = await caches.open(DATA_CACHE);
  try {
    const response = await fetch(request);
    if (storable(response)) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // A request that carries credentials is personal by definition.
  if (request.headers.has('authorization')) return;

  if (request.mode === 'navigate') {
    // Pages are never stored: online you always get the current version, offline the explanation.
    event.respondWith(
      fetch(request).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error()),
    );
    return;
  }
  // The worker itself and the manifest are always fetched by the browser, never by us.
  if (url.pathname === '/sw.js' || url.pathname === '/manifest.webmanifest') return;
  if (NEVER_CACHE.test(url.pathname)) return;
  if (STATIC_PATH.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }
  event.respondWith(networkFirst(request));
});
