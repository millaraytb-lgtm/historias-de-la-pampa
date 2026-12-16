/* Historias de la Pampa – Service Worker v2.1.0
   - Precarga la aplicación (funciona sin conexión).
   - Fotografías y audios MP3: cada versión tiene su propia dirección (?v=…), así nunca se muestra
     una versión antigua cuando hay conexión; sin conexión se usa la versión guardada más reciente.
   - Audios: responde solicitudes parciales (Range) desde el caché para reproducir sin conexión.
   - Las teselas de OpenStreetMap NO se guardan (respeto a su política de uso).
   - El panel de administración (admin.html) nunca se guarda en caché. */
const VERSION = 'hdlp-v2.1.0';
const PHOTO_CACHE = 'hdlp-photos-runtime';
const SHELL = [
  './', 'index.html', 'styles.css', 'app.js', 'stamps.js', 'manifest.json', 'favicon.svg', 'favicon.ico',
  'data/places.json', 'data/routes.json', 'data/sources.json', 'data/gallery.json',
  'data/config.json', 'data/passport.json', 'data/memorias.json', 'data/documents.json', 'data/activities.json',
  'i18n/ui/es.json', 'i18n/ui/en.json', 'i18n/ui/pt.json', 'i18n/ui/fr.json', 'i18n/content/es.json', 'i18n/narration/es.json',
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
  'fonts/inter-latin-400-normal.woff2', 'fonts/inter-latin-500-normal.woff2', 'fonts/inter-latin-600-normal.woff2', 'fonts/inter-latin-700-normal.woff2',
  'fonts/playfair-display-latin-400-normal.woff2', 'fonts/playfair-display-latin-600-normal.woff2', 'fonts/playfair-display-latin-700-normal.woff2', 'fonts/playfair-display-latin-400-italic.woff2',
  'assets/logos/hdlp-logo-400.webp', 'assets/logos/hdlp-logo-800.webp', 'assets/logos/phaxsi-warmi-600.webp',
  'assets/icons/icon-32.png', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/apple-touch-icon-180.png', 'assets/icons/icon-maskable-192.png', 'assets/icons/icon-maskable-512.png',
  'assets/textures/topo-light.svg', 'assets/textures/topo-dark.svg',
  'assets/illustrations/rail.svg', 'assets/illustrations/nitrate.svg', 'assets/illustrations/nitrate-dia.svg', 'assets/illustrations/mine.svg',
  'assets/illustrations/town.svg', 'assets/illustrations/memory.svg', 'assets/illustrations/water.svg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Solo se borran los cachés de versiones anteriores de la aplicación.
  // Las descargas del usuario (hdlp-offline) y las fotos vistas se conservan.
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('hdlp-v') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const isPhoto = (url) => /\/assets\/photos\//.test(url.pathname) && /\.(jpe?g|png|webp)$/i.test(url.pathname);
const isAudio = (url) => /\/assets\/audio\//.test(url.pathname) && /\.mp3$/i.test(url.pathname);
const isMemory = (url) => /\/assets\/(memorias|docs)\//.test(url.pathname);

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

// Audios: desde el caché (descargas) con soporte de solicitudes parciales; si no, red.
async function audioResponse(req) {
  const cached = await caches.match(req.url); // misma versión descargada
  if (cached) return rangeOf(req, cached);
  try { return await fetch(req); }
  catch (e) { const any = await caches.match(req.url, { ignoreSearch: true }); return any ? rangeOf(req, any) : new Response('', { status: 504 }); }
}
async function rangeOf(req, res) {
  const range = req.headers.get('range');
  if (!range) return res;
  const buf = await res.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  const size = buf.byteLength;
  let start = m[1] ? parseInt(m[1], 10) : 0, end = m[2] ? parseInt(m[2], 10) : size - 1;
  if (!m[1] && m[2]) { start = size - parseInt(m[2], 10); end = size - 1; }
  end = Math.min(end, size - 1);
  return new Response(buf.slice(start, end + 1), { status: 206, statusText: 'Partial Content', headers: { 'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // API de GitHub y mapas: solo red
  if (/\/admin(\.html|\.js|\.css)?$/.test(url.pathname) || /\/admin\//.test(url.pathname)) return; // panel: siempre de la red
  if (isPhoto(url)) { e.respondWith(photoResponse(req, url)); return; }
  if (isAudio(url)) { e.respondWith(audioResponse(req)); return; }
  if (/\/assets\/photos\//.test(url.pathname) || /\/assets\/audio\//.test(url.pathname) || isMemory(url)) { // creditos.txt, listados, aportes
    e.respondWith(fetch(req).then((res) => { if (res.ok && res.status === 200) { const copy = res.clone(); caches.open(PHOTO_CACHE).then((c) => c.put(req, copy)); } return res; })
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
  // Archivos de la aplicación: primero los de ESTA versión, luego la red, y sin conexión cualquier copia guardada.
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try { const res = await fetch(req); if (res.ok && res.type === 'basic') c.put(req, res.clone()); return res; }
    catch (err) { const any = await caches.match(req, { ignoreSearch: true }); return any || Response.error(); }
  })());
});
