// FamilyPlan service worker: lets the app open offline, install on a phone and show push notifications.
// Bump CACHE whenever you upload a new build so phones drop the old copy.
const CACHE = 'familyplan-2.52-2026-12-10.1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'familiplan-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return; // never touch Firebase, maps or fonts
  if (req.cache === 'no-store') return;                          // the app's own update check must reach the server
  if (req.mode === 'navigate') {
    // Network first so you always get the newest app; fall back to the saved copy when offline.
    // Only good responses are saved, so an error page can never become the offline app.
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put('index.html', copy)); } return r; })
      .catch(() => caches.match('index.html').then(r => r || caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; })));
});

// Push notifications. The sender (Cloudflare Worker) sends data-only messages: title, body, url, tag.
self.addEventListener('push', e => {
  let payload = {};
  try { payload = e.data ? e.data.json() : {}; } catch (err) { payload = { body: e.data ? e.data.text() : '' }; }
  const n = payload.notification || payload.data || payload;
  e.waitUntil(self.registration.showNotification(n.title || 'FamilyPlan', {
    body: n.body || '',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: n.tag || 'familyplan',
    renotify: true,   // alert again even if an older notification with the same tag is still showing
    data: { url: n.url || './' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || './', self.location.origin).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    return clients.openWindow(target);
  }));
});
