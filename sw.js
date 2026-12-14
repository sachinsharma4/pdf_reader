// Bump the version whenever you change any file
const CACHE = 'foliovault-v4';
const LOCAL = [
  "./",
  "index.html",
  "css/styles.css",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "js/config.js",
  "js/utils.js",
  "js/pwa.js",
  "js/sample-pdf.js",
  "js/storage.js",
  "js/preferences.js",
  "js/remote.js",
  "js/library.js",
  "js/navigation.js",
  "js/viewer.js",
  "js/gestures.js",
  "js/dialogs.js",
  "js/annotations.js",
  "js/app.js"
];
const CDN = [
  "https://cdnjs.cloudflare.com/ajax/libs/marked/12.0.2/marked.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/dompurify/3.2.4/purify.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.11/katex.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.11/katex.min.css",
  "https://cdn.tailwindcss.com",
  "https://unpkg.com/lucide@0.460.0/dist/umd/lucide.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      await cache.addAll(LOCAL);
      await Promise.allSettled(
        CDN.map(async (url) => cache.put(url, await fetch(url, { mode: 'no-cors' })))
      );
      await self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const known = CDN.includes(request.url) ||
    LOCAL.some((path) => new URL(path, self.location).href === request.url);
  if (!known) return; // never cache remote PDFs here
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
});
