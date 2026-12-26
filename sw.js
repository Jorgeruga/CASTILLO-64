/* Melodía Vacía PWA — service worker mínimo.
   Cachea SOLO los archivos propios de la app para que abra rápido y
   funcione la pantalla de inicio. Nunca cachea APIs ni audio/vídeo:
   todo lo que no sea un archivo propio va directo a la red. */
const CACHE = 'melodia-vacia-pwa-v5';
const PROPIOS = [
  './',
  'index.html',
  'app.js',
  'tv.js',
  'world.js',
  'style.css',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
  'screenshots/movil-inicio.png',
  'screenshots/escritorio-inicio.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(PROPIOS))
      .then(() => self.skipWaiting())
      .catch(() => { /* si algo falla, la app funciona sin caché */ })
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Solo archivos propios del mismo origen y solo GET. APIs, YouTube,
  // Jamendo, radio y podcasts pasan de largo, sin tocar.
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const nombre = url.pathname.split('/').pop() || 'index.html';
  if (!PROPIOS.includes(nombre) && e.request.mode !== 'navigate') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        // Solo se guardan respuestas correctas: un 404 o un 500 no pisa la copia buena.
        if (res.ok) {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copia)).catch(() => {});
          return res;
        }
        return caches.match(e.request).then((r) => r || res);
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});
