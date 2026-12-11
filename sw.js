/* Historias de la Pampa – Service Worker v1.2.0
   - Precarga la aplicación (funciona sin conexión).
   - Fotografías: cada versión tiene su propia dirección (?v=…), así nunca se muestra una foto antigua
     cuando hay conexión; sin conexión se usa la versión guardada más reciente.
   - Las teselas de OpenStreetMap NO se guardan (respeto a su política de uso). */
const VERSION = 'hdlp-v1.2.0';
const PHOTO_CACHE = 'hdlp-photos-runtime';
const SHELL = [
  './', 'index.html', 'styles.css', 'app.js', 'manifest.json', 'favicon.svg', 'favicon.ico', 'qr.html',
  'data/places.json', 'data/routes.json', 'data/sources.json', 'data/gallery.json',
  'i18n/ui/es.json', 'i18n/ui/en.json', 'i18n/ui/pt.json', 'i18n/ui/fr.json', 'i18n/content/es.json', 'i18n/narration/es.json',
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'vendor/qrcode/qrcode.js',
  'fonts/playfair-display-latin-400-normal.woff2', 'fonts/playfair-display-latin-700-normal.woff2', 'fonts/playfair-display-latin-400-italic.woff2',
  'fonts/source-sans-3-latin-400-normal.woff2', 'fonts/source-sans-3-latin-600-normal.woff2', 'fonts/source-sans-3-latin-700-normal.woff2',
  'assets/logos/historias-de-la-pampa-640.webp', 'assets/logos/phaxsi-warmi-600.webp',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/icon.svg',
  'assets/illustrations/rail.svg', 'assets/illustrations/nitrate.svg', 'assets/illustrations/nitrate-dia.svg', 'assets/illustrations/mine.svg',
  'assets/illustrations/town.svg', 'assets/illustrations/memory.svg', 'assets/illustrations/water.svg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Solo se borran los cachés de versiones anteriores de la aplicación.
  // Las descargas del usuario (hdlp-offline) y las fotos vistas se conservan.
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('hdlp-v') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const isPhoto = (url) => /\/assets\/photos\//.test(url.pathname) && /\.(jpe?g|png|webp)$/i.test(url.pathname);

async function photoResponse(req, url) {
  const exact = await caches.match(req); // misma foto y misma versión
  if (exact) return exact;
  try {
    const res = await fetch(req);
    if (res.ok) {
      const c = await caches.open(PHOTO_CACHE);
      // eliminar versiones anteriores de la misma foto en el caché de visualización
      const keys = await c.keys();
      await Promise.all(keys.filter((k) => new URL(k.url).pathname === url.pathname).map((k) => c.delete(k)));
      await c.put(req, res.clone());
    }
    return res;
  } catch (err) {
    // sin conexión: usar cualquier versión guardada de esa foto
    const any = await caches.match(req, { ignoreSearch: true });
    return any || new Response('', { status: 504, statusText: 'offline' });
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // API de GitHub y mapas: solo red
  if (isPhoto(url)) { e.respondWith(photoResponse(req, url)); return; }
  if (/\/assets\/photos\//.test(url.pathname)) { // creditos.txt y listados
    e.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(PHOTO_CACHE).then((c) => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req).then((r) => r || caches.match(req, { ignoreSearch: true })).then((r) => r || new Response('', { status: 504 }))));
    return;
  }
  const isData = /\.json$/.test(url.pathname) || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
  if (isData) {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return res;
  })));
});
