// Astren · permite abrir la app sin conexión y la actualiza en segundo plano.
const CACHE = 'astren-v5';
const SHELL = [
  './', './index.html', './config.js', './manifest.webmanifest',
  './vendor/supabase.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon.svg'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Los datos van siempre por la red: nunca se guardan en caché.
  if (url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.supabase.in')) return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  // La app y config.js: primero la red (para ver siempre la última versión); sin conexión, la copia guardada.
  const isShell = url.origin === self.location.origin &&
    (req.mode === 'navigate' || /\/(index\.html|config\.js)?$/.test(url.pathname) || url.pathname.endsWith('/config.js'));
  if (isShell) {
    e.respondWith(caches.open(CACHE).then(cache =>
      fetch(req, { cache: 'no-store' }).then(res => {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(async () => (await cache.match(req, { ignoreSearch: true })) || cache.match('./index.html'))
    ));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: url.origin === self.location.origin });
    const net = fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    }).catch(() => hit || (req.mode === 'navigate' ? cache.match('./index.html') : undefined));
    return hit || net;
  }));
});
