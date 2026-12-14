// Bump the version whenever you change any file
const CACHE = 'foliovault-v6';
const SHARE_CACHE = 'foliovault-share-v1';
const LOCAL = [
  "./",
  "index.html",
  "css/styles.css",
  "manifest.json",
  "icons/launchericon-192x192.png",
  "icons/launchericon-512x512.png",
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
  const keepCaches = [CACHE, SHARE_CACHE];
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !keepCaches.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function handleShareTarget(request) {
  const formData = await request.formData();
  const files = formData.getAll('pdf_files').filter((item) => item && typeof item.arrayBuffer === 'function');
  const title = formData.get('title') || '';
  const text = formData.get('text') || '';
  const url = formData.get('url') || '';

  const shareCache = await caches.open(SHARE_CACHE);
  const payload = {
    title,
    text,
    url,
    files: []
  };

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const entryUrl = new URL(`./__shared_file__/${Date.now()}-${i}-${encodeURIComponent(file.name || 'shared.pdf')}`, self.location).href;
    await shareCache.put(
      entryUrl,
      new Response(file, {
        headers: {
          'Content-Type': file.type || 'application/pdf',
          'X-File-Name': encodeURIComponent(file.name || 'shared.pdf')
        }
      })
    );
    payload.files.push({
      url: entryUrl,
      name: file.name || 'shared.pdf',
      type: file.type || 'application/pdf',
      size: file.size || 0
    });
  }

  await shareCache.put(
    new URL('./__shared_payload__', self.location).href,
    new Response(JSON.stringify(payload), {
      headers: { 'Content-Type': 'application/json' }
    })
  );

  // Explicitly resolve against self.location so Baseurl/repo_name/ is preserved
  const redirectUrl = new URL('./?share-target=1', self.location).href;
  return Response.redirect(redirectUrl, 303);
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'CONSUME_SHARED_CONTENT') {
    const replyPort = event.ports?.[0];
    event.waitUntil(
      (async () => {
        const shareCache = await caches.open(SHARE_CACHE);
        const payloadKey = new URL('./__shared_payload__', self.location).href;
        const payloadRes = await shareCache.match(payloadKey);

        if (!payloadRes) {
          replyPort?.postMessage({ payload: null });
          return;
        }

        const payload = await payloadRes.json();
        const hydratedFiles = [];

        for (const meta of payload.files || []) {
          const fileRes = await shareCache.match(meta.url);
          if (fileRes) {
            const blob = await fileRes.blob();
            const file = new File([blob], meta.name, { type: meta.type || 'application/pdf' });
            hydratedFiles.push(file);
            await shareCache.delete(meta.url);
          }
        }

        await shareCache.delete(payloadKey);
        replyPort?.postMessage({
          payload: {
            title: payload.title,
            text: payload.text,
            url: payload.url,
            files: hydratedFiles
          }
        });
      })()
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const reqUrl = new URL(request.url);

  // Intercept incoming Web Share Target POST requests
  if (request.method === 'POST' && reqUrl.searchParams.has('share-target')) {
    event.respondWith(handleShareTarget(request));
    return;
  }

  if (request.method !== 'GET') return;

  const known = CDN.includes(request.url) ||
    LOCAL.some((path) => new URL(path, self.location).href === request.url);
  if (!known) return; // never cache remote PDFs here

  event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
});
