/* Historias de la Pampa – Service Worker
   Precarga la aplicación y sirve los contenidos guardados sin conexión.
   Las teselas de OpenStreetMap NO se guardan (respeto a su política de uso). */
const VERSION = 'hdlp-v1.1.0';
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
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('hdlp-v') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // mapas y enlaces externos: solo red
  const isData = /\.json$/.test(url.pathname) || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
  if (isData) {
    // red primero (contenidos actualizados), caché como respaldo
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
    return;
  }
  // archivos estáticos: caché primero
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return res;
  })));
});
