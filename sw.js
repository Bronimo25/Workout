// VIGTIGT: hæv nummeret i CACHE_NAME, hver gang en af filerne herunder ændres. Appen åbner fra telefonens lager,
// og det er kun en ændring i denne fil, der får telefonerne til at hente en ny version.
const CACHE_NAME = 'traening-v17';
const SHELL_FILES = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './exinfo.js',
  './exswap.js',
  './quotes.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './passkey.js',
  './bronimo-settings.js',
  './bronimo-sheet.js',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js'
];
const MEDIA_CACHE = 'traening-media-v1'; // øvelsesbilleder og skrifttyper, beholdes ved nye versioner

// Hele versionen hentes samlet og uden om browserens 10 minutters cache, så html, css og js altid passer sammen
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME)
    .then(cache => cache.addAll(SHELL_FILES.map(f => new Request(f, {cache: 'reload'}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('traening-') && k !== CACHE_NAME && k !== MEDIA_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Telefonens lager først, så appen åbner med det samme, også uden dækning eller på et dårligt net.
// Supabase-kald røres ikke.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!own && !font && url.hostname !== 'cdn.jsdelivr.net') return;
  event.respondWith((async () => {
    const shell = await caches.open(CACHE_NAME);
    // ignoreSearch: siden beder om app.js?v=…, men filen ligger som app.js
    const hit = await shell.match(req.mode === 'navigate' ? './index.html' : req, {ignoreSearch: own});
    if (hit) return hit;
    if (!font && !(own && url.pathname.includes('/img/'))) return fetch(req);
    const media = await caches.open(MEDIA_CACHE);
    const saved = await media.match(req);
    if (saved) return saved;
    const res = await fetch(req);
    if (res.ok) event.waitUntil(media.put(req, res.clone()));
    return res;
  })());
});

// ---------- Push-notifikationer ----------
self.addEventListener('push', event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(d.title || 'Træning', {
    body: d.body || '',
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: d.tag || 'traening',
    renotify: true,
    data: { url: d.url || './' }
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) {
        if (c.url.startsWith(self.registration.scope) && 'focus' in c) { c.postMessage({ type: 'open', url: target }); return c.focus(); }
      }
      return self.clients.openWindow(target);
    })
  );
});
