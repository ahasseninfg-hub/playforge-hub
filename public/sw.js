const STATIC_CACHE = 'playforge-static-v4';
const RUNTIME_CACHE = 'playforge-runtime-v4';
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/og-playforge.png?v=2',
];
const READ_ONLY_FEEDS = new Set(['/api/free-games', '/api/pc-pulse']);
const CATALOG_FILES = new Set(['/data/pc-games.json', '/data/web-games.json', '/data/mobile-games.json']);
const NEVER_CACHE_API = new Set(['/api/broadcast-radar', '/api/daily-trivia']);
const CACHE_PREFIX = 'playforge-';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== STATIC_CACHE && key !== RUNTIME_CACHE)
      .map((key) => caches.delete(key)),
  )).then(() => self.clients.claim()));
});

function isSupabaseRequest(url) {
  return url.hostname === 'supabase.co' || url.hostname.endsWith('.supabase.co');
}

function isNeverCachePath(pathname) {
  return pathname === '/forge-admin' || pathname.startsWith('/forge-admin/')
    || NEVER_CACHE_API.has(pathname);
}

function isStaticAsset(url, request) {
  return url.pathname.startsWith('/assets/')
    || url.pathname.startsWith('/icons/')
    || url.pathname.startsWith('/fonts/')
    || request.destination === 'font'
    || /^\/(?:icon-\d+\.png|apple-touch-icon\.png|favicon[^/]*\.(?:png|ico|svg))$/i.test(url.pathname);
}

async function navigationNetworkFirst(request) {
  const controller = new AbortController();
  let timer;
  try {
    const network = fetch(request, { signal: controller.signal });
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error('Navigation request timed out.'));
      }, 3500);
    });
    const response = await Promise.race([network, timeout]);
    if (response && response.ok) return response;
  } catch {
    // The app shell below remains available when the network is unavailable.
  } finally {
    clearTimeout(timer);
  }
  return (await caches.match('/index.html')) || (await caches.match('/')) || Response.error();
}

async function staticCacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  const refresh = fetch(request).then((response) => {
    if (response.ok && response.type === 'basic') void cache.put(request, response.clone());
    return response;
  }).catch(() => cached);
  return cached || refresh;
}

async function feedNetworkFirst(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cachedFallback = async () => {
    const cached = await cache.match(request);
    if (!cached) return Response.error();
    if (new URL(request.url).pathname !== '/api/free-games') return cached;
    try {
      const payload = await cached.clone().json();
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return cached;
      const headers = new Headers(cached.headers);
      headers.delete('content-length');
      return new Response(JSON.stringify({ ...payload, stale: true }), {
        status: cached.status,
        statusText: cached.statusText,
        headers,
      });
    } catch {
      return cached;
    }
  };
  try {
    const response = await fetch(request);
    if (response.ok && response.headers.get('content-type')?.toLowerCase().includes('application/json')) {
      await cache.put(request, response.clone());
      return response;
    }
    if (response.status >= 500) return cachedFallback();
    return response;
  } catch {
    return cachedFallback();
  }
}

async function catalogNetworkFirst(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && response.headers.get('content-type')?.toLowerCase().includes('application/json')) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    return (await cache.match(request)) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isSupabaseRequest(url) || isNeverCachePath(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigationNetworkFirst(request));
    return;
  }
  if (READ_ONLY_FEEDS.has(url.pathname)) {
    event.respondWith(feedNetworkFirst(request));
    return;
  }
  if (CATALOG_FILES.has(url.pathname)) {
    event.respondWith(catalogNetworkFirst(request));
    return;
  }
  if (isStaticAsset(url, request)) event.respondWith(staticCacheFirst(request));
});