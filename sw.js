/* Service worker de «Mi armario».
 * Precache del app shell (ligero). La librería de recorte de /vendor/ se cachea en tiempo de ejecución en el primer uso.
 * App shell: precache + cache-first. Para publicar una versión nueva, sube CACHE_VERSION. */
const CACHE_VERSION = 'mi-armario-v3-2';
const PREFIX = 'mi-armario-';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './js/main.js',
  './js/util.js',
  './js/db.js',
  './js/buscar.js',
  './js/vinted.js',
  './js/backup.js',
  './js/iconos.js',
  './js/recorte.js',
  './js/colores.js',
  './js/reglas.js',
  './js/limpia.js',
  './js/ia.js',
  './js/web.js',
  './js/buscaweb.js',
  './js/armario.js',
  './js/ficha.js',
  './js/conjuntos.js',
  './js/calendario.js',
  './js/mas.js',
  './js/ui.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Privacidad: ninguna petición de recursos a otros orígenes, salvo (1) tu servidor casero (búsqueda en la web, en la red de tu
  // tailnet) y (2) los proveedores de IA si has puesto TU clave. Esas llamadas pasan directas a la red y NUNCA se cachean.
  if (url.origin !== self.location.origin) {
    if (req.mode === 'navigate') return;
    const h = url.hostname;
    if (h === 'api.anthropic.com' || h === 'generativelanguage.googleapis.com' || h.endsWith('.ts.net') || h === 'localhost' || h === '127.0.0.1') return;
    event.respondWith(Response.error()); return;
  }
  if (url.pathname.includes('/api/')) return; // nunca se cachea nada de un API
  event.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      // /vendor/ (MediaPipe, ≈ 21 MB) no se precachea: se guarda la primera vez que se usa «Quitar fondo» y desde entonces funciona sin conexión.
      if (res.ok && url.pathname.includes('/vendor/')) { const c = await caches.open(CACHE_VERSION); c.put(req, res.clone()); }
      return res;
    } catch (err) {
      if (req.mode === 'navigate') return (await caches.match('./index.html')) || Response.error();
      return Response.error();
    }
  })());
});
