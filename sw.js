'use strict';

const CACHE_NAME = 'arte-net-cash-offline-v2';
const APP_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];
const SUPABASE_LIBRARY = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const base = self.registration.scope;
    for (const file of APP_FILES) {
      const absoluteFile = new URL(file, base).href;
      try {
        const response = await fetch(absoluteFile, { cache: 'reload' });
        if (response && response.ok) await cache.put(absoluteFile, response.clone());
      } catch (_) {}
    }
    // The Supabase client is loaded from jsDelivr by index.html. Cache it while
    // online so the app can initialize its local database bridge without internet.
    try {
      const response = await fetch(SUPABASE_LIBRARY, { cache: 'reload' });
      if (response && response.ok) await cache.put(SUPABASE_LIBRARY, response.clone());
    } catch (_) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Remove only the previous Arte Net Cash cache; do not touch caches
    // belonging to other sites hosted on the same origin.
    await caches.delete('arte-net-cash-offline-v1');
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Never cache Supabase data/API responses: the app's own local document cache
  // and durable write queue are responsible for offline data consistency.
  if (url.hostname.endsWith('.supabase.co')) return;

  if (request.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (_) {
        const cache = await caches.open(CACHE_NAME);
        const exact = await cache.match(request);
        if (exact) return exact;
        const index = await cache.match(new URL('./index.html', self.registration.scope).href);
        if (index) return index;
        const root = await cache.match(new URL('./', self.registration.scope).href);
        if (root) return root;
        return new Response('لا يوجد اتصال بالإنترنت ولم يتم حفظ نسخة من التطبيق على هذا الجهاز بعد.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  const isAppAsset = url.origin === self.location.origin;
  const isSupabaseLibrary = request.url === SUPABASE_LIBRARY ||
    url.href.startsWith('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');
  if (!isAppAsset && !isSupabaseLibrary) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request) || (isSupabaseLibrary ? await cache.match(SUPABASE_LIBRARY) : null);
    if (cached) return cached;
    const response = await fetch(request);
    if (response && response.ok) await cache.put(request, response.clone());
    return response;
  })());
});
