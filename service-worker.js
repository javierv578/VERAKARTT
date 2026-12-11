// VERA KART — service-worker.js
// Caché y modo offline. Todo el juego (incluido Three.js y los karts) queda guardado
// en el dispositivo tras la primera visita con internet.
//
// IMPORTANTE: cuando cambies cualquier archivo del juego, sube el número de VERSION
// (por ejemplo 'verakart-v4') para que los móviles descarguen la versión nueva.

const VERSION = 'verakart-v11';

// Archivos base (rutas relativas: funciona en la raíz o dentro de una subcarpeta como /verakart/)
const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/main.js',
  './js/kart.js',
  './js/track.js',
  './js/controls.js',
  './js/hud.js',
  './js/sky.js',
  './js/scenery.js',
  './js/effects.js',
  './js/audio.js',
  './js/net.js',
  './js/items.js',
  './js/worlds.js',
  './vendor/three/build/three.module.js',
  './vendor/three/examples/jsm/loaders/GLTFLoader.js',
  './vendor/three/examples/jsm/utils/BufferGeometryUtils.js',
  './kart.glb',
  './cangri.glb',
  './vera-v16.glb',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => Promise.all(PRECACHE.map((u) => cache.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // lo externo (otros dominios) no se toca

  // La canción se pide por rangos (Safari): se deja pasar directa por la red, sin caché del service worker.
  if (url.pathname.endsWith('.m4a') || req.headers.has('range')) return;

  // Páginas (incluye /?seed=123): red primero, y si no hay internet, la copia guardada.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html', { ignoreSearch: true }))
    );
    return;
  }

  // Código y estilos (html/js/css): RED PRIMERO (siempre la versión más nueva) y, sin internet, la copia guardada.
  // Así los cambios del juego llegan al móvil sin tener que borrar la caché.
  if (/\.(js|css|html|json)$/.test(url.pathname)) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  // Modelos, iconos…: caché primero (rápido y offline); si falta, red y se guarda.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
