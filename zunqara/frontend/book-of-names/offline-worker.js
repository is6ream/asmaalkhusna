const appCache = 'zungara-book-shell-' + build;
const mediaCache = 'zungara-book-lesson-media-1';
const publicMedia = /^\/media\/lessons\/[a-f0-9]{64}$/;
const assets = new Set(appAssets);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(name => name.startsWith('zungara-book-shell-') && name !== appCache);
    if (old.length) {
      const groups = new Set();
      for (const name of old) {
        const cache = await caches.open(name);
        for (const [group, sample] of [['names','/art/paper-on-map.jpg'], ['names','/art/isles/1.jpg'], ['adult','/art/adult-folio.jpg'], ['letters','/art/platform/letters.jpg']]) {
          if (await cache.match(sample)) groups.add(group);
        }
      }
      await saveApp([...groups]);
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(name => name.startsWith('zungara-book-shell-') && name !== appCache);
    await Promise.all(old.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function saveApp(groups) {
  const wanted = appAssets.filter(path => {
    if (/^\/art\/(play\/|rewards\/|isles\/|paper-|garden-)/.test(path)) return groups.includes('names');
    if (path.startsWith('/art/adult-')) return groups.includes('adult');
    return true;
  });
  const cache = await caches.open(appCache);
  const missing = (await Promise.all(wanted.map(async path => await cache.match(path) ? null : path))).filter(Boolean);
  if (missing.length) await cache.addAll(missing);
}

self.addEventListener('message', event => {
  const port = event.ports[0];
  const data = event.data;
  if (!port || data?.type !== 'download-rahman' || !Array.isArray(data.media) ||
      !data.media.every(path => typeof path === 'string' && publicMedia.test(path))) return;
  event.waitUntil((async () => {
    try {
      await saveApp(data.group ? [data.group] : ['names', 'adult', 'letters']);
      const cache = await caches.open(mediaCache);
      const urls = [...new Set(data.media)];
      const missing = (await Promise.all(urls.map(async path => await cache.match(path) ? null : path))).filter(Boolean);
      if (missing.length) await cache.addAll(missing);
      port.postMessage({ ready: true });
    } catch {
      port.postMessage({ ready: false });
    }
  })());
});

async function fromMedia(request, path) {
  const cache = await caches.open(mediaCache);
  const media = await cache.match(path);
  if (!media) return fetch(request);
  const range = request.headers.get('Range');
  if (!range) return media;
  const bytes = await media.arrayBuffer();
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  const size = bytes.byteLength;
  const invalid = () => new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  if (!match || (!match[1] && !match[2])) return invalid();
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start > end || start >= size) return invalid();
  // A player can start seeking while background download finishes. Keep the file validators
  // from the original response so network and cached ranges describe the same representation.
  const headers = new Headers(media.headers);
  headers.delete('content-encoding');
  headers.set('accept-ranges', 'bytes');
  headers.set('content-length', String(end - start + 1));
  headers.set('content-range', 'bytes ' + start + '-' + end + '/' + size);
  return new Response(bytes.slice(start, end + 1), { status: 206, headers });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/index.html')) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.status < 500) return response;
        return await (await caches.open(appCache)).match('/index.html') || response;
      } catch {
        return await (await caches.open(appCache)).match('/index.html') ||
          new Response('Откройте приложение с интернетом.', { status: 503 });
      }
    })());
  } else if (assets.has(url.pathname)) {
    event.respondWith((async () => await (await caches.open(appCache)).match(url.pathname) || fetch(request))());
  } else if (publicMedia.test(url.pathname) && !url.search) {
    event.respondWith(fromMedia(request, url.pathname));
  }
});
