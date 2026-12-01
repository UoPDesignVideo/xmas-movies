// Offline support: app files are cached; fonts and the Firebase SDK are cached as they load.
const VERSION = 'scoreboard-v24';
const APP = [
  './', 'index.html', 'css/styles.css', 'manifest.webmanifest',
  'js/app.js', 'js/logic.js', 'js/films.js', 'js/posters.js', 'js/watch.js', 'js/meta.js', 'js/store.js', 'js/ui.js', 'js/config.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(APP)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Never cache live database traffic
  if (url.hostname.includes('firestore.googleapis.com') || url.hostname.includes('googleapis.com') && !url.hostname.startsWith('fonts')) return;
  const sameOrigin = url.origin === location.origin;
  const cacheable = sameOrigin || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com' || url.hostname === 'www.gstatic.com' || url.hostname === 'image.tmdb.org';
  if (!cacheable) return;
  // Network first for our own files (so updates arrive), cache first for fonts and the SDK
  if (sameOrigin) {
    e.respondWith(
      fetch(e.request).then(res => {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(e.request, copy));
        return res;
      }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
    );
  } else {
    e.respondWith(
      caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(e.request, copy));
        return res;
      }))
    );
  }
});
