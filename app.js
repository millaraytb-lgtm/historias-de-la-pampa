/* Historias de la Pampa – aplicación principal
   Una iniciativa de Phaxsi Warmi. Código sin dependencias externas salvo Leaflet (mapas).
   Los contenidos viven en /data (estructura) y /i18n (textos por idioma). */
(() => {
  'use strict';

  const VERSION = '1.2.0';
  const LANGS = [
    { code: 'es', tag: 'es-CL', flag: '🇨🇱', label: 'Español' },
    { code: 'en', tag: 'en-GB', flag: '🇬🇧', label: 'English' },
    { code: 'pt', tag: 'pt-BR', flag: '🇧🇷', label: 'Português' },
    { code: 'fr', tag: 'fr-FR', flag: '🇫🇷', label: 'Français' }
  ];
  const CAT_COLORS = { ferroviario: '#5e1a24', salitrero: '#b4502f', minero: '#5b2a6e', localidad: '#2f6f73', memoria: '#3b2418' };
  const CAT_GLYPH = { ferroviario: 'F', salitrero: 'S', minero: 'M', localidad: 'L', memoria: '✝' };
  const ACCESS_ICON = { green: '🟢', yellow: '🟡', red: '🔴', grey: '⚪' };
  const REFS = [['Baquedano', { lat: -23.333, lng: -69.85 }], ['Sierra Gorda', { lat: -22.9, lng: -69.317 }], ['Antofagasta', { lat: -23.65, lng: -70.4 }]];
  const A11Y_ICON = { verified: '♿✓', partial: '♿±', none: '♿✕', unverified: '♿?' };

  // ---------- almacenamiento local seguro ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem('hdlp.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('hdlp.' + k, JSON.stringify(v)); } catch { /* almacenamiento no disponible */ } },
    del(k) { try { localStorage.removeItem('hdlp.' + k); } catch { } }
  };

  // IndexedDB: registro de descargas sin conexión
  const idb = {
    db: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise((res, rej) => {
        if (!('indexedDB' in window)) return rej(new Error('no idb'));
        const r = indexedDB.open('hdlp', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('downloads', { keyPath: 'id' });
        r.onsuccess = () => { this.db = r.result; res(this.db); };
        r.onerror = () => rej(r.error);
      });
    },
    async put(rec) { const db = await this.open(); return new Promise((res, rej) => { const tx = db.transaction('downloads', 'readwrite'); tx.objectStore('downloads').put(rec); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); },
    async all() { const db = await this.open(); return new Promise((res, rej) => { const q = db.transaction('downloads').objectStore('downloads').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); }); },
    async clear() { const db = await this.open(); return new Promise((res) => { const tx = db.transaction('downloads', 'readwrite'); tx.objectStore('downloads').clear(); tx.oncomplete = res; }); }
  };

  // ---------- estado ----------
  const S = {
    lang: store.get('lang', null),
    ui: {}, uiEs: {}, content: {}, contentEs: {}, narr: {}, narrEs: {},
    places: [], byId: {}, routes: [], sources: {}, gallery: { items: [], slots: [] }, updated: '',
    favs: new Set(store.get('favs', [])), visited: new Set(store.get('visited', [])), listened: new Set(store.get('listened', [])), savedRoutes: new Set(store.get('routes', [])),
    prefs: Object.assign({ theme: 'auto', contrast: false, motion: false, scale: 1, rate: 1, voices: {} }, store.get('prefs', {})),
    deferredInstall: null, map: null
  };
  const persist = () => { store.set('favs', [...S.favs]); store.set('visited', [...S.visited]); store.set('listened', [...S.listened]); store.set('routes', [...S.savedRoutes]); store.set('prefs', S.prefs); };

  // ---------- utilidades ----------
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const langInfo = () => LANGS.find((l) => l.code === S.lang) || LANGS[0];
  const t = (k) => (k in S.ui ? S.ui[k] : (k in S.uiEs ? S.uiEs[k] : k));
  const fmtTime = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const fmtDate = (iso) => { try { return new Date(iso + 'T12:00:00').toLocaleDateString(langInfo().tag, { year: 'numeric', month: 'long', day: 'numeric' }); } catch { return iso; } };
  const fmtBytes = (b) => b > 1073741824 ? (b / 1073741824).toFixed(1).replace('.', ',') + ' GB' : b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const haversine = (a, b) => { const R = 6371, r = Math.PI / 180; const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r; const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
  const fmtKm = (k) => (k < 10 ? k.toFixed(1).replace('.', ',') : Math.round(k)) + ' ' + t('common.km');
  async function getJSON(url) { const r = await fetch(url, { cache: 'no-cache' }).catch(() => fetch(url)); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }

  function toast(msg, ms = 3500) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('show'), ms); }

  const ICONS = {
    home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    train: '<rect x="5" y="3" width="14" height="13" rx="3"/><path d="M5 10h14M8 20l-2 2M16 20l2 2M9 16h.01M15 16h.01"/>',
    factory: '<path d="M3 21V10l6 4V10l6 4V5h4v16z"/><path d="M3 21h18"/>',
    pick: '<path d="M14 4c3 0 6 2 7 5-3-1-7-1-10 1"/><path d="M13 7 3 21"/>',
    house: '<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-7h6v7"/>',
    map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/>',
    headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="7" rx="1.5"/><rect x="17" y="14" width="4" height="7" rx="1.5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    heart: '<path d="M12 20s-7-4.5-9-9a4.5 4.5 0 0 1 9-3 4.5 4.5 0 0 1 9 3c-2 4.5-9 9-9 9z"/>',
    download: '<path d="M12 3v12m0 0-5-5m5 5 5-5M4 21h16"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    book: '<path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    play: '<path d="M7 4v16l13-8z" fill="currentColor"/>',
    pause: '<path d="M7 4h4v16H7zM13 4h4v16h-4z" fill="currentColor"/>',
    pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    print: '<path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M6 14h12v7H6z"/>'
  };
  const icon = (n) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  const NAV = [
    ['home', '#/', 'home'], ['explore', '#/explorar', 'compass'], ['rail', '#/categoria/ferroviario', 'train'], ['nitrate', '#/categoria/salitrero', 'factory'],
    ['mining', '#/categoria/minero', 'pick'], ['towns', '#/categoria/localidad', 'house'], ['map', '#/mapa', 'map'], ['routes', '#/rutas', 'route'],
    ['audio', '#/audioguias', 'headphones'], ['gallery', '#/galeria', 'image'], ['favorites', '#/favoritos', 'heart'], ['offline', '#/descargas', 'download'],
    ['visitors', '#/visitantes', 'info'], ['about', '#/acerca', 'star'], ['sources', '#/fuentes', 'book'], ['settings', '#/configuracion', 'gear']
  ];
  const BOTTOM = ['home', 'explore', 'map', 'audio'];

  // ---------- datos ----------
  const P = (id) => S.byId[id];
  const C = (id) => (S.content.places && S.content.places[id]) || (S.contentEs.places && S.contentEs.places[id]) || {};
  const name = (id) => C(id).name || id;
  const effCat = (p) => (p.cat === 'memoria' && p.parent && P(p.parent) ? effCat(P(p.parent)) : p.cat);
  const thumb = (p) => Photos.main(p.id) || p.photo || `assets/illustrations/${p.illus || 'town'}.svg`;
  const isIll = (p) => !Photos.main(p.id) && !p.photo;
  const imgAlt = (p) => (isIll(p) ? t('gallery.illustration') + ': ' + name(p.id) : t('photo.alt').replace('{name}', name(p.id)));
  const sharedSec = (k) => (S.content.shared && S.content.shared[k]) || (S.contentEs.shared && S.contentEs.shared[k]);

  async function loadLang(code) {
    const [ui, content, narr] = await Promise.all([getJSON(`i18n/ui/${code}.json`), getJSON(`i18n/content/${code}.json`), getJSON(`i18n/narration/${code}.json`).catch(() => ({}))]);
    S.ui = ui; S.content = content; S.narr = narr;
    if (!S.narrEs.baquedano) { S.narrEs = code === 'es' ? narr : await getJSON('i18n/narration/es.json').catch(() => ({})); }
    if (!S.uiEs['app.name']) { S.uiEs = code === 'es' ? ui : await getJSON('i18n/ui/es.json'); }
    if (!S.contentEs.places) { S.contentEs = code === 'es' ? content : await getJSON('i18n/content/es.json'); }
  }

  async function setLang(code, rerender = true) {
    if (!LANGS.some((l) => l.code === code)) code = 'es';
    S.lang = code; store.set('lang', code);
    try { await loadLang(code); } catch (e) { console.warn(e); if (code !== 'es') { return setLang('es', rerender); } }
    document.documentElement.lang = langInfo().tag;
    $('#langBtn').textContent = code.toUpperCase();
    applyStaticI18n(); renderNav();
    Player.onLang();
    if (rerender) route();
  }

  function applyStaticI18n() {
    $$('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
    $$('[data-i18n-aria]').forEach((e) => e.setAttribute('aria-label', t(e.dataset.i18nAria)));
    const pl = { plRestart: 'player.restart', plBack: 'player.back', plFwd: 'player.forward', plStop: 'player.stop', plDownload: 'player.download', plClose: 'nav.close' };
    for (const [id, k] of Object.entries(pl)) { const el = document.getElementById(id); el.setAttribute('aria-label', t(k)); el.title = t(k); }
    $('#plSpeed').previousElementSibling.textContent = t('player.speed');
    $('#plSpeed').title = t('player.speed');
    $('#player').setAttribute('aria-label', t('nav.audio'));
    $('.sidebar').setAttribute('aria-label', t('nav.menu'));
  }

  // ---------- preferencias visuales ----------
  function applyPrefs() {
    const h = document.documentElement, p = S.prefs;
    const dark = p.theme === 'dark' || (p.theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    h.dataset.theme = dark ? 'dark' : 'light';
    h.dataset.contrast = p.contrast ? 'high' : 'normal';
    h.dataset.motion = p.motion ? 'reduce' : 'normal';
    h.style.setProperty('--scale', p.scale);
    $('meta[name="theme-color"]').content = dark ? '#1b1214' : '#5e1a24';
  }

  // ---------- navegación ----------
  function renderNav() {
    const cur = location.hash || '#/';
    const item = ([k, href, ic]) => `<li><a href="${href}" ${isCurrent(href, cur) ? 'aria-current="page"' : ''}>${icon(ic)}<span>${esc(t('nav.' + k))}</span></a></li>`;
    $('#sideNav').innerHTML = NAV.map(item).join('');
    $('#drawerNav').innerHTML = NAV.map(item).join('');
    $('#sideCredit').innerHTML = `<span class="pwbadge"><img src="assets/logos/phaxsi-warmi-600.webp" alt="Phaxsi Warmi" width="77" height="34"></span><p style="margin:.6em 0 0">${esc(t('about.initiative'))}</p>`;
    $('#bottomNav').innerHTML = BOTTOM.map((k) => { const n = NAV.find((x) => x[0] === k); return `<a href="${n[1]}" ${isCurrent(n[1], cur) ? 'aria-current="page"' : ''}>${icon(n[2])}<span>${esc(t('nav.' + k))}</span></a>`; }).join('') +
      `<button id="moreBtn" aria-haspopup="dialog" aria-controls="drawer">${icon('more')}<span>${esc(t('nav.more'))}</span></button>`;
    $('#moreBtn').onclick = () => openDrawer('#drawer');
  }
  const isCurrent = (href, cur) => (href === '#/' ? cur === '#/' || cur === '' || cur === '#' : cur === href || (cur.startsWith(href + '/') && href !== '#/'));

  let lastFocus = null;
  function openDrawer(sel) { const d = $(sel); lastFocus = document.activeElement; d.classList.add('open'); const f = d.querySelector('a,button,input,select'); f && f.focus(); }
  function closeDrawers() { $$('.drawer.open').forEach((d) => d.classList.remove('open')); lastFocus && lastFocus.focus && lastFocus.focus(); }

  // ---------- componentes ----------
  const accessBadge = (lvl) => `<span class="badge ${lvl}" title="${esc(t('access.title'))}"><span aria-hidden="true">${ACCESS_ICON[lvl]}</span>${esc(t('access.' + lvl))}</span>`;
  const a11yColor = { verified: 'green', partial: 'yellow', none: 'red', unverified: 'grey' };
  const a11yBadge = (lvl) => `<span class="badge ${a11yColor[lvl]}"><span aria-hidden="true">${A11Y_ICON[lvl]}</span>${esc(t('a11y.' + lvl))}</span>`;
  const catChip = (c) => `<span class="chip"><span aria-hidden="true" style="width:10px;height:10px;border-radius:50%;background:${CAT_COLORS[c]}"></span>${esc(t('cat.' + c))}</span>`;

  function card(p) {
    const c = C(p.id);
    const fav = S.favs.has(p.id) ? `<span class="chip" aria-label="${esc(t('nav.favorites'))}">♥</span>` : '';
    return `<a class="card" href="#/lugar/${p.id}">
      <div class="thumb"><img src="${thumb(p)}" alt="${esc(imgAlt(p))}" loading="lazy" decoding="async" width="400" height="250" ${imgFallback(p)}></div>${isIll(p) ? '' : `<span class="photo-tag" aria-hidden="true">📷 ${Photos.list(p.id).length}</span>`}
      <div class="body"><h3>${esc(c.name || p.id)}</h3>${c.intro ? `<p>${esc(clip(c.intro, 120))}</p>` : ''}
      <div class="meta">${catChip(effCat(p))}${accessBadge(p.access)}${p.stub ? `<span class="chip">${esc(t('status.pendiente'))}</span>` : ''}${fav}</div></div></a>`;
  }
  const clip = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s);

  function footer() {
    return `<footer class="footer">
      <span class="pwbadge"><img src="assets/logos/phaxsi-warmi-600.webp" alt="Phaxsi Warmi" width="68" height="30"></span>
      <div><strong>${esc(t('about.initiative'))}</strong><br>${esc(t('about.direction'))}</div>
      <div>${esc(t('footer.free'))} · <a href="#/acerca">${esc(t('nav.about'))}</a> · <a href="#/fuentes">${esc(t('nav.sources'))}</a></div>
      <small>${esc(t('visit.disclaimer'))}</small><small>v${VERSION}</small></footer>`;
  }

  function sceneSVG() { return $('#sceneTpl').innerHTML; }

  // ---------- fotografías (detección automática) ----------
  // Las fotos viven en assets/photos/<id-del-lugar>/ (principal.jpg, foto-01.jpg…).
  // En GitHub Pages se detectan con UNA consulta pública a la API de GitHub (árbol del repositorio),
  // sin claves. La lista se guarda en el dispositivo y se revisa como máximo cada 10 minutos.
  const IMG_RE = /\.(jpe?g|png|webp)$/i;
  const Photos = {
    m: store.get('photos', null), // { checked, source, branch, files: { id: [{ name, sha, size }] }, credits: { id: sha } }
    credits: {},
    busy: null,
    repo() {
      const h = location.hostname;
      if (!/\.github\.io$/i.test(h)) return null;
      const owner = h.replace(/\.github\.io$/i, '');
      const seg = location.pathname.split('/').filter(Boolean)[0];
      return { owner, repo: seg && !/\.html?$/i.test(seg) ? seg : h };
    },
    sig(m) { return m ? JSON.stringify(m.files) + JSON.stringify(m.credits) : ''; },
    async refresh(force) {
      if (this.busy) return this.busy;
      if (!navigator.onLine) return false;
      const now = Date.now();
      if (!force && this.m && this.m.checked && now - this.m.checked < 10 * 60 * 1000) return false;
      if (!force && this.m && this.m.backoff && now < this.m.backoff) return false;
      this.busy = (async () => {
        const before = this.sig(this.m);
        let next = null;
        const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
        if (!this.repo() && !local) return false; // otros servidores: sin detección automática, sin solicitudes
        try { next = this.repo() ? await this.fromGitHub() : await this.fromListing(); }
        catch (e) { console.warn('fotos', e); }
        if (!next) { if (this.m) { this.m.backoff = now + 60 * 60 * 1000; store.set('photos', this.m); } return 'error'; }
        next.checked = now; this.m = next; store.set('photos', next);
        return this.sig(next) !== before;
      })();
      try { return await this.busy; } finally { this.busy = null; }
    },
    async fromGitHub() {
      const { owner, repo } = this.repo();
      const api = `https://api.github.com/repos/${owner}/${repo}`;
      const get = (u) => fetch(u, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
      let branch = (this.m && this.m.branch) || 'main';
      let r = await get(`${api}/git/trees/${branch}?recursive=1`);
      if (r.status === 404) { const info = await get(api); if (!info.ok) return null; branch = (await info.json()).default_branch; r = await get(`${api}/git/trees/${branch}?recursive=1`); }
      if (!r.ok) return null;
      const tree = (await r.json()).tree || [];
      const files = {}, credits = {};
      tree.forEach((e) => {
        if (e.type !== 'blob' || !e.path.startsWith('assets/photos/')) return;
        const parts = e.path.split('/'); if (parts.length !== 4) return;
        const id = parts[2], fname = parts[3];
        if (IMG_RE.test(fname)) (files[id] = files[id] || []).push({ name: fname, sha: e.sha.slice(0, 10), size: e.size || 0 });
        else if (fname.toLowerCase() === 'creditos.txt') credits[id] = e.sha.slice(0, 10);
      });
      return { source: 'github', branch, files: this.sortAll(files), credits };
    },
    async fromListing() {
      // Solo para pruebas locales (servidores que muestran el contenido de las carpetas).
      const top = await fetch('assets/photos/', { cache: 'no-store' }).catch(() => null);
      if (!top || !top.ok || !/text\/html/.test(top.headers.get('content-type') || '')) return null;
      const html = await top.text();
      const dirs = [...html.matchAll(/href="([a-z0-9-]+)\/"/gi)].map((m) => m[1]).filter((d) => P(d));
      const files = {}, credits = {};
      await Promise.all(dirs.map(async (id) => {
        const r = await fetch(`assets/photos/${id}/`, { cache: 'no-store' }).catch(() => null); if (!r || !r.ok) return;
        const h = await r.text();
        [...h.matchAll(/href="([^"?#\/]+)"/gi)].map((m) => decodeURIComponent(m[1])).forEach((f) => {
          if (IMG_RE.test(f)) (files[id] = files[id] || []).push({ name: f, sha: '', size: 0 });
          else if (f.toLowerCase() === 'creditos.txt') credits[id] = 'local';
        });
      }));
      // versión local según fecha y tamaño (para simular el reemplazo de fotos)
      await Promise.all(Object.entries(files).flatMap(([id, arr]) => arr.map(async (f) => { const h = await fetch(`assets/photos/${id}/${encodeURIComponent(f.name)}`, { method: 'HEAD', cache: 'no-store' }).catch(() => null); if (h && h.ok) { f.size = +h.headers.get('content-length') || 0; f.sha = (Date.parse(h.headers.get('last-modified') || '') / 1000 || 0).toString(36) + f.size.toString(36); } })));
      return { source: 'listing', files: this.sortAll(files), credits };
    },
    sortAll(files) {
      const rank = (n) => (/^principal\./i.test(n) ? '0' : '1') + n.toLowerCase();
      Object.values(files).forEach((arr) => arr.sort((a, b) => rank(a.name).localeCompare(rank(b.name), 'es', { numeric: true })));
      return files;
    },
    url(id, f) { return `assets/photos/${id}/${encodeURIComponent(f.name)}${f.sha ? '?v=' + f.sha : ''}`; },
    list(id) { return ((this.m && this.m.files && this.m.files[id]) || []).map((f) => ({ ...f, src: this.url(id, f) })); },
    main(id) { const l = this.list(id); return l.length ? l[0].src : null; },
    creditsURL(id) { const s = this.m && this.m.credits && this.m.credits[id]; return s ? `assets/photos/${id}/creditos.txt${s !== 'local' ? '?v=' + s : ''}` : null; },
    async loadCredits(id) {
      const u = this.creditsURL(id); if (!u) return {};
      if (this.credits[u]) return this.credits[u];
      try { const r = await fetch(u); if (!r.ok) return {}; this.credits[u] = parseCredits(await r.text()); } catch { return {}; }
      return this.credits[u];
    },
    bytes(ids) { let n = 0; ids.forEach((id) => this.list(id).forEach((f) => n += f.size || 250000)); return n; },
    count() { return this.m && this.m.files ? Object.values(this.m.files).reduce((n, a) => n + a.length, 0) : 0; }
  };
  // creditos.txt: una línea por foto → archivo | autor | fuente | licencia | época | descripción
  function parseCredits(txt) {
    const out = {};
    txt.split(/\r?\n/).forEach((line) => {
      const l = line.trim(); if (!l || l.startsWith('#')) return;
      const [file, author = '', source = '', license = '', era = '', desc = ''] = l.split('|').map((x) => x.trim());
      if (!file) return;
      out[file.toLowerCase()] = { author, source, license, era: /hist/i.test(era) ? 'historical' : (/actual|current|atual/i.test(era) ? 'current' : ''), desc };
    });
    return out;
  }
  function creditText(cr) {
    if (!cr || !cr.author) return t('photo.credit.pending');
    if (/^propia$/i.test(cr.author)) return t('photo.own');
    return [t('photo.by') + ' ' + cr.author, cr.source && t('gallery.origin') + ': ' + cr.source, cr.license && t('gallery.license') + ': ' + cr.license].filter(Boolean).join(' · ');
  }
  async function fillCredits(root = document) {
    const els = $$('[data-photo]', root); if (!els.length) return;
    const ids = [...new Set(els.map((e) => e.dataset.photo.split('|')[0]))];
    for (const id of ids) {
      const cr = await Photos.loadCredits(id);
      els.filter((e) => e.dataset.photo.split('|')[0] === id).forEach((e) => {
        const f = e.dataset.photo.split('|')[1].toLowerCase(), c = cr[f] || cr['*'];
        if (e.tagName === 'IMG') { e.alt = (c && c.desc) || t('photo.alt').replace('{name}', name(id)); return; }
        const era = c && c.era ? `<span class="chip era ${c.era}">${esc(t('photo.' + c.era))}</span> ` : '';
        e.innerHTML = `${era}${c && c.desc ? esc(c.desc) + '<br>' : ''}<small>${esc(creditText(c))}</small>`;
        if (e.dataset.lbi !== undefined) { const it = LB.items[+e.dataset.lbi]; if (it) { it.cap = (c && c.desc ? c.desc + ' — ' : '') + creditText(c); it.alt = (c && c.desc) || it.alt; it.era = c && c.era; } }
      });
    }
  }

  // ---------- visor ampliado (lightbox) ----------
  const LB = {
    items: [], i: 0,
    open(items, i = 0) { this.items = items; this.i = i; this.show(); const lb = $('#lightbox'); lb.classList.add('open'); this.last = document.activeElement; $('.close', lb).focus(); },
    show() {
      const lb = $('#lightbox'), it = this.items[this.i]; if (!it) return;
      const img = $('img', lb); img.classList.remove('zoomed'); img.src = it.src; img.alt = it.alt || '';
      $('p', lb).innerHTML = `${it.era ? `<span class="chip era ${it.era}">${esc(t('photo.' + it.era))}</span> ` : ''}${esc(it.cap || '')}${this.items.length > 1 ? ` <span class="lbcount">${this.i + 1} ${esc(t('lb.of'))} ${this.items.length}</span>` : ''}`;
      $$('.lbnav', lb).forEach((b) => b.hidden = this.items.length < 2);
    },
    go(d) { if (this.items.length < 2) return; this.i = (this.i + d + this.items.length) % this.items.length; this.show(); },
    close() { $('#lightbox').classList.remove('open'); this.last && this.last.focus && this.last.focus(); }
  };
  async function placeGallery(id, start = 0) {
    const cr = await Photos.loadCredits(id);
    const items = Photos.list(id).map((f) => { const c = cr[f.name.toLowerCase()] || cr['*']; return { src: f.src, alt: (c && c.desc) || t('photo.alt').replace('{name}', name(id)), cap: name(id) + ' — ' + (c && c.desc ? c.desc + ' — ' : '') + creditText(c), era: c && c.era }; });
    if (items.length) LB.open(items, start);
  }
  const imgFallback = (p) => `onerror="this.onerror=null;this.src='assets/illustrations/${p.illus || 'town'}.svg'"`;

  // ---------- vistas ----------
  const views = {};

  views.home = () => {
    const featured = S.places.filter((p) => p.featured);
    const cats = ['ferroviario', 'salitrero', 'minero', 'localidad'];
    const ill = { ferroviario: 'rail', salitrero: 'nitrate', minero: 'mine', localidad: 'town' };
    return `
    <section class="hero"><div class="scene">${sceneSVG()}</div>
      <div class="content"><h1>${esc(t('home.hero.title'))}</h1><p>${esc(t('home.hero.text'))}</p>
      <div class="actions"><a class="btn" href="#/explorar">${icon('compass')}${esc(t('nav.explore'))}</a><a class="btn secondary" style="color:#fff;border-color:rgba(255,255,255,.6)" href="#/audioguias">${icon('headphones')}${esc(t('nav.audio'))}</a></div></div></section>
    ${searchBar()}
    <section class="section"><h2>${esc(t('home.categories'))}</h2><div class="grid">
      ${cats.map((c) => `<a class="card catcard" href="#/categoria/${c}" style="background-image:url(assets/illustrations/${ill[c]}.svg)"><h3>${esc(t('cat.' + c))}</h3><p>${esc(t('cat.' + c + '.desc'))}</p></a>`).join('')}
    </div></section>
    <section class="section"><h2>${esc(t('home.featured'))}</h2><div class="grid">${featured.map(card).join('')}</div></section>
    <section class="section cta"><div><h2>${esc(t('home.offline.title'))}</h2><p>${esc(t('home.offline.text'))}</p></div><a class="btn" href="#/descargas">${icon('download')}${esc(t('offline.button'))}</a></section>
    <section class="section"><div class="section-head"><h2>${esc(t('home.routes'))}</h2><a href="#/rutas">${esc(t('common.more'))}</a></div><div class="grid">${S.routes.slice(0, 3).map(routeCard).join('')}</div></section>
    ${footer()}`;
  };

  const searchBar = (q = '') => `<form class="searchbar" role="search" onsubmit="event.preventDefault();location.hash='#/buscar/'+encodeURIComponent(this.q.value)">
    <label class="sr-only" for="q">${esc(t('search.label'))}</label><input id="q" name="q" type="search" value="${esc(q)}" placeholder="${esc(t('search.placeholder'))}" autocomplete="off">
    <button class="btn" type="submit" aria-label="${esc(t('search.label'))}">${icon('compass')}</button></form>`;

  const FILTERS = [['public', 'filter.public'], ['wheelchair', 'filter.wheelchair'], ['partial', 'filter.partial'], ['elderly', 'filter.elderly'], ['free', 'filter.free'], ['parking', 'filter.parking'], ['accessibleToilet', 'filter.toilet'], ['lowDifficulty', 'filter.lowdiff']];
  function passFilters(p, active) {
    return active.every((f) => {
      if (f === 'partial') return p.a11y === 'partial';
      if (f === 'wheelchair') return p.a11y === 'verified' && p.filters && p.filters.wheelchair === true;
      return p.filters && p.filters[f] === true;
    });
  }
  function filterBox(active) {
    return `<fieldset><legend>${esc(t('filter.title'))}</legend><div class="filters">${FILTERS.map(([k, l]) => `<label><input type="checkbox" data-filter="${k}" ${active.includes(k) ? 'checked' : ''}>${esc(t(l))}</label>`).join('')}
      <button class="btn small secondary" data-filter-clear>${esc(t('filter.clear'))}</button></div></fieldset>`;
  }

  views.explore = () => {
    const active = store.get('filters', []);
    const list = S.places.filter((p) => passFilters(p, active));
    const cats = ['ferroviario', 'salitrero', 'minero', 'localidad'];
    return `<h1 tabindex="-1">${esc(t('explore.title'))}</h1><p class="lead">${S.places.length} ${esc(t('explore.count'))}.</p>${searchBar()}${filterBox(active)}
    <div class="legend" aria-hidden="false">${['green', 'yellow', 'red', 'grey'].map(accessBadge).join('')}</div>
    ${list.length ? cats.map((c) => { const ps = list.filter((p) => effCat(p) === c); return ps.length ? `<section class="section"><h2><a href="#/categoria/${c}">${esc(t('cat.' + c))}</a></h2><div class="grid">${ps.map(card).join('')}</div></section>` : ''; }).join('') : `<p class="notice">${esc(t('filter.empty'))}</p>`}
    ${footer()}`;
  };

  views.category = (cat) => {
    const ps = S.places.filter((p) => effCat(p) === cat);
    const groups = [...new Set(ps.map((p) => p.group))];
    const locoFilter = store.get('locoFilter', 'all');
    return `<h1 tabindex="-1">${esc(t('nav.' + { ferroviario: 'rail', salitrero: 'nitrate', minero: 'mining', localidad: 'towns' }[cat]))}</h1><p class="lead">${esc(t('cat.' + cat + '.desc'))}</p>
    ${groups.map((g) => {
      let items = ps.filter((p) => p.group === g);
      let extra = '';
      if (g === 'locomotoras') {
        extra = `<div class="seg loco-filter" role="group" aria-label="${esc(t('group.locomotoras'))}">${['all', 'present', 'gone'].map((k) => `<button data-loco="${k}" aria-pressed="${locoFilter === k}">${esc(t('loco.filter.' + k))}</button>`).join('')}</div>`;
        if (locoFilter === 'present') items = items.filter((p) => p.status === 'present');
        if (locoFilter === 'gone') items = items.filter((p) => p.status !== 'present');
      }
      return `<section class="section"><h2>${esc(t('group.' + g))}</h2>${extra}<div class="grid">${items.map(card).join('')}</div></section>`;
    }).join('')}${footer()}`;
  };

  function narration(id) {
    const script = S.narr[id] || null;
    if (script && script.length) return script.map((b) => ({ t: '', b }));
    const p = P(id), c = C(id);
    const chapters = [{ t: c.name || id, b: c.intro || '' }];
    (p.shared || []).forEach((k) => { const s = sharedSec(k); if (s) chapters.push(s); });
    (c.sections || []).forEach((s) => chapters.push(s));
    if (c.curiosities && c.curiosities.length) chapters.push({ t: t('place.curiosities'), b: c.curiosities.join(' ') });
    if (p.stub && !(c.sections || []).length) chapters.push({ t: t('status.pendiente'), b: t('place.stub') });
    return chapters;
  }
  const words = (chs) => chs.reduce((n, ch) => n + ((ch.t ? ch.t + ' ' : '') + ch.b).split(/\s+/).length, 0);
  const estMinutes = (id) => Math.max(1, Math.round(words(narration(id)) / 145));

  function factsDl(rows) { return `<dl class="facts">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v == null || v === '' ? `<span class="unv">${esc(t('unverified'))}</span>` : v}</dd>`).join('')}</dl>`; }
  const acc = (title, inner, open = false, cls = '') => `<details class="acc ${cls}" ${open ? 'open' : ''}><summary>${esc(title)}</summary><div class="inner">${inner}</div></details>`;

  views.place = (id) => {
    const p = P(id); if (!p) return views.notfound();
    const c = C(id), cat = effCat(p);
    const children = S.places.filter((x) => x.parent === id);
    const sources = (p.sources || []).map((k) => S.sources[k]).filter(Boolean);
    const v = c.visit || {};
    const plist = Photos.list(id);
    const hero = isIll(p) ? `<div class="placehero"><img src="${thumb(p)}" alt="${esc(imgAlt(p))}" width="800" height="350"><span class="caption">${esc(t('gallery.illustration'))}</span></div>`
      : `<div class="placehero"><button class="herobtn" data-gal="${id}" data-gi="0" aria-label="${esc(t('photo.open'))}: ${esc(name(id))}"><img src="${thumb(p)}" alt="${esc(imgAlt(p))}" data-photo="${id}|${esc(plist[0].name)}" width="800" height="350" ${imgFallback(p)}></button><span class="caption" data-photo="${id}|${esc(plist[0].name)}"></span>${plist.length > 1 ? `<span class="count">📷 ${plist.length}</span>` : ''}</div>`;
    const heritage = p.heritage ? `${esc(t('place.heritage.' + p.heritage.type))}${p.heritage.decree ? ' · ' + esc(p.heritage.decree) : ''}${p.heritage.date ? ' · ' + esc(fmtDate(p.heritage.date)) : ''}${p.heritage.pending ? ` <span class="unv">(${esc(t('place.heritage.pending'))})</span>` : ''}` : null;
    const statusTxt = p.status ? esc(t('status.' + p.status)) : null;

    let tech = '';
    if (p.tech) {
      const tc = p.tech;
      tech = acc(t('tech.title'), factsDl([
        [t('tech.number'), esc(tc.number)], [t('tech.class'), tc.class && esc(tc.class)], [t('tech.wheel'), tc.wheel && esc(tc.wheel)],
        [t('tech.maker'), tc.maker && esc(tc.maker)], [t('tech.country'), tc.country && esc(t('country.' + tc.country))], [t('tech.year'), tc.year],
        [t('tech.power'), tc.power && esc(t('tech.' + tc.power))], [t('tech.fuel'), tc.fuel], [t('tech.gauge'), tc.gauge && esc(tc.gauge)], [t('tech.dimensions'), tc.dimensions],
        [t('place.status'), statusTxt]
      ]), true);
    }
    const history = [...(p.shared || []).map(sharedSec).filter(Boolean), ...(c.sections || [])];
    const script = S.narr[id] || [];
    const historyHTML = history.length ? history.map((s) => `<h3>${esc(s.t)}</h3><p>${esc(s.b)}</p>`).join('') : (script.length ? script.map((b) => `<p>${esc(b)}</p>`).join('') : `<p class="unv">${esc(p.stub ? t('place.stub') : t('notavailable'))}</p>`);
    const sd = p.salitre;
    const salitre = sd ? acc(t('salitre.title'), factsDl([[t('salitre.owner'), sd.owner ? esc(sd.owner) : null], [t('salitre.built'), sd.built ? esc(sd.built) : null], [t('salitre.period'), sd.period ? esc(sd.period) : null], [t('salitre.prod'), sd.prod1918 === 0 ? esc(t('salitre.noprod')) : (sd.prod1918 ? esc(sd.prod1918.toLocaleString(langInfo().tag) + ' ' + t('salitre.tons')) : null)], [t('salitre.workers'), sd.workers ? esc(sd.workers[0].toLocaleString(langInfo().tag) + ' / ' + sd.workers[1].toLocaleString(langInfo().tag)) : null], ...(sd.crisis1921 ? [[t('salitre.crisis'), '✓']] : [])]) + `<p class="muted"><small>${esc(S.sources.albumdesierto_oficina ? S.sources.albumdesierto_oficina.author : '')}</small></p>`, true) : '';
    const photoHTML = acc(t('place.photos') + (plist.length ? ` (${plist.length})` : ''), plist.length ? `<div class="gal">${plist.map((f, k) => `<figure><button data-gal="${id}" data-gi="${k}" aria-label="${esc(t('photo.open'))} ${k + 1}"><img src="${esc(f.src)}" alt="${esc(t('photo.alt').replace('{name}', name(id)))}" data-photo="${id}|${esc(f.name)}" loading="lazy" decoding="async" ${imgFallback(p)}></button><figcaption data-photo="${id}|${esc(f.name)}"></figcaption></figure>`).join('')}</div>` : `<div class="slot">${esc(t('place.photos.slot'))}<br><small>assets/photos/${id}/principal.jpg</small></div>`, plist.length > 0);
    const timeline = (c.timeline && c.timeline.length) ? acc(t('place.timeline'), `<ol class="timeline">${c.timeline.map((e) => `<li><span class="when">${esc(e.d)}</span>${esc(e.t)}</li>`).join('')}</ol>`) : '';
    const curios = (c.curiosities && c.curiosities.length) ? acc(t('place.curiosities'), `<ul>${c.curiosities.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`) : '';
    const vrow = (k, val) => [t('visit.' + k), val ? esc(val) : null];
    const visit = acc(t('place.visit'), `
      <p>${accessBadge(p.access)}</p>
      ${p.access === 'red' ? `<p class="notice warn">${esc(t('visit.virtual'))}</p>` : ''}
      ${factsDl([[t('visit.official'), esc(c.name || id)], [t('place.category'), esc(t('cat.' + cat))], vrow('access', v.access), vrow('how', v.how), [t('place.location'), p.coords ? esc(p.coords.note === 'gns' ? t('coords.gns') : t('coords.' + p.coords.precision)) + (p.coords.precision !== 'general' ? ` · ${p.coords.lat.toFixed(4)}, ${p.coords.lng.toFixed(4)}` : '') : null], [t('visit.distances'), p.coords ? REFS.map(([n, r]) => `${esc(n)}: ≈ ${esc(fmtKm(haversine(r, p.coords)))}`).filter((x, i) => haversine(REFS[i][1], p.coords) > 1).join(' · ') || null : null], [t('visit.commune'), p.commune ? esc(t('commune.' + p.commune)) : null], [t('visit.condition'), v.condition ? esc(v.condition) : (p.condition ? esc(t('condition.' + p.condition)) : null)], vrow('hours', v.hours), vrow('fees', v.fees), vrow('auth', v.auth), vrow('roads', v.roads), vrow('parking', v.parking), vrow('toilets', v.toilets), vrow('wheelchair', v.wheelchair), vrow('mobility', v.mobility), vrow('sensory', v.sensory), vrow('contact', v.contact), vrow('duration', v.duration), vrow('difficulty', v.difficulty)])}
      <p class="notice">${esc(t('visit.disclaimer'))}</p>`, true, 'visit');
    const a11y = acc(t('place.accessibility'), `<p>${a11yBadge(p.a11y)}</p><p>${esc(c.a11y || t('a11y.generic'))}</p><p class="muted"><small>${esc(t('place.updated'))}: ${esc(fmtDate(p.updated || S.updated))}</small></p>`);
    const sv = c.services || {};
    const services = acc(t('place.services'), (sv.onsite || sv.nearby) ? factsDl([[t('services.onsite'), sv.onsite ? esc(sv.onsite) : null], [t('services.nearby'), sv.nearby ? esc(sv.nearby) : null]]) + `<p class="muted">${esc(t('services.generic'))}</p>` : `<p>${esc(t('services.generic'))}</p>`);
    const safety = acc(t('place.safety'), `<ul>${(c.safety || []).map((x) => `<li>${esc(x)}</li>`).join('')}<li>${esc(t('safety.generic'))}</li></ul>`);
    let loc = '';
    if (p.coords) {
      const gm = p.gmaps ? `<a class="btn small secondary" href="https://www.google.com/maps/search/?api=1&query=${p.coords.lat},${p.coords.lng}" target="_blank" rel="noopener">${icon('pin')}${esc(t('place.openmaps'))}</a>` : `<p class="muted"><small>${esc(t('place.nomapsbtn'))}</small></p>`;
      loc = acc(t('place.location'), `<p>${esc(p.coords.note === 'gns' ? t('coords.gns') : t('coords.' + p.coords.precision))}${p.coords.precision !== 'general' ? ` · ${p.coords.lat.toFixed(4)}, ${p.coords.lng.toFixed(4)}` : ''}</p><div class="minimap" id="minimap" role="img" aria-label="${esc(t('place.location'))}: ${esc(name(id))}"></div><p style="margin-top:10px">${gm}</p>`);
    } else loc = acc(t('place.location'), `<p class="unv">${esc(t('coords.none'))}</p>`);
    const transcript = acc(t('place.narration'), narration(id).map((ch) => `${ch.t ? `<h3>${esc(ch.t)}</h3>` : ''}<p>${esc(ch.b)}</p>`).join(''));
    const src = acc(t('place.sources'), sources.length ? `<ol class="sources">${sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>. ${esc(s.author)}, ${esc(s.year)}. <span class="muted">${esc(t('sources.consulted'))}: ${esc(fmtDate(S.sourcesConsulted))}. ${esc(t('sources.supports'))}: ${esc(s.supports)}</span></li>`).join('')}</ol>` : `<p class="unv">${esc(t('unverified'))}</p>`);
    const related = children.length ? `<section class="section"><h2>${esc(t('place.related'))}</h2><div class="grid">${children.map(card).join('')}</div></section>` : '';
    const parent = p.parent && P(p.parent) ? `<a href="#/lugar/${p.parent}">← ${esc(name(p.parent))}</a>` : `<a href="#/categoria/${cat}">← ${esc(t('cat.' + cat))}</a>`;

    return `<p>${parent}</p>${hero}
    <div class="placehead"><h1 tabindex="-1">${esc(c.name || id)}</h1>
      <div class="chips">${catChip(cat)}${accessBadge(p.access)}${a11yBadge(p.a11y)}${p.heritage ? `<span class="chip">🏛 ${esc(t('place.heritage.' + p.heritage.type))}</span>` : ''}</div>
      ${c.alt && c.alt.length ? `<p class="muted"><strong>${esc(t('place.altnames'))}:</strong> ${esc(c.alt.join(' · '))}</p>` : ''}
      <p class="lead">${esc(c.intro || '')}</p></div>
    <div class="actions">
      <button class="btn" data-listen="${id}">${icon('headphones')}${esc(t('place.listen'))} <small>(${estMinutes(id)} ${esc(t('audio.minutes'))})</small></button>
      <button class="btn secondary" data-fav="${id}" aria-pressed="${S.favs.has(id)}">${icon('heart')}<span>${esc(S.favs.has(id) ? t('place.favorite.remove') : t('place.favorite.add'))}</span></button>
      <button class="btn secondary" data-visited="${id}" aria-pressed="${S.visited.has(id)}">${icon('check')}<span>${esc(S.visited.has(id) ? t('place.visited.done') : t('place.visited'))}</span></button>
      <button class="btn secondary" data-share="${id}">${icon('share')}${esc(t('place.share'))}</button>
    </div>
    ${p.stub ? `<p class="notice">${esc(t('place.stub'))}</p>` : ''}
    ${acc(t('place.details'), factsDl([[t('place.category'), esc(t('cat.' + cat))], [t('place.altnames'), c.alt && c.alt.length ? esc(c.alt.join(', ')) : null], [t('place.heritage'), heritage], ...(p.tech || !p.status ? [] : [[t('place.status'), statusTxt]])]), true)}
    ${tech}
    ${acc(t('place.history'), historyHTML, !p.stub)}
    ${salitre}${timeline}${curios}${visit}${a11y}${services}${safety}${loc}${photoHTML}${transcript}${src}
    ${related}
    <p class="muted"><small>${esc(t('place.updated'))}: ${esc(fmtDate(p.updated || S.updated))}</small></p>
    ${footer()}`;
  };

  views.audio = () => {
    const cats = ['ferroviario', 'salitrero', 'minero', 'localidad'];
    return `<h1 tabindex="-1">${esc(t('audio.title'))}</h1><p class="lead">${esc(t('audio.intro'))}</p><p class="notice">${esc(t('player.tts'))} ${esc(t('audio.nofile'))}</p><p class="muted">${esc(t('player.voicehint'))}</p>
    ${cats.map((c) => `<section class="section"><h2>${esc(t('cat.' + c))}</h2><ul class="place-list plain">${S.places.filter((p) => effCat(p) === c).map((p) => `
      <li><span class="li-icon ${S.listened.has(p.id) ? 'done' : ''}" aria-hidden="true">${S.listened.has(p.id) ? '✓' : icon('headphones')}</span><div style="flex:1"><a href="#/lugar/${p.id}"><strong>${esc(name(p.id))}</strong></a><br><small class="muted">${estMinutes(p.id)} ${esc(t('audio.minutes'))}${S.listened.has(p.id) ? ' · ✓ ' + esc(t('player.listened')) : ''}</small></div>
      <button class="btn small" data-listen="${p.id}" aria-label="${esc(t('place.listen'))}: ${esc(name(p.id))}">${icon('play')}</button></li>`).join('')}</ul></section>`).join('')}${footer()}`;
  };

  // ---- mapa ----
  const mapPlaces = () => S.places.filter((p) => p.coords && !(p.parent && P(p.parent) && P(p.parent).coords && P(p.parent).coords.lat === p.coords.lat && P(p.parent).coords.lng === p.coords.lng));
  views.map = () => {
    const cats = ['ferroviario', 'salitrero', 'minero', 'localidad'];
    const off = !navigator.onLine || !window.L;
    const nocoords = S.places.filter((p) => !p.coords && !p.parent);
    return `<h1 tabindex="-1">${esc(t('map.title'))}</h1><p class="lead">${esc(t('map.intro'))}</p>
    <div class="filters" role="group" aria-label="${esc(t('map.filters'))}">${cats.map((c) => `<label><input type="checkbox" data-mapcat="${c}" checked><span aria-hidden="true" style="width:12px;height:12px;border-radius:50%;background:${CAT_COLORS[c]}"></span>${esc(t('cat.' + c))}</label>`).join('')}
      <button class="btn small" id="locateBtn">${icon('pin')}${esc(t('map.locate'))}</button></div>
    ${off ? `<p class="notice">${esc(t('map.offline'))}</p>` : ''}
    <div id="map" ${off ? 'hidden' : ''} role="region" aria-label="${esc(t('map.title'))}"></div>
    <details class="acc" ${off ? 'open' : ''}><summary>${esc(t('map.schematic'))}</summary><div class="inner">${schematic(mapPlaces())}</div></details>
    <p id="locStatus" class="muted" aria-live="polite"></p>
    <section class="section"><h2>${esc(t('map.title'))}</h2><ul id="mapList" class="place-list plain">${mapPlaces().map((p) => `<li data-cat="${effCat(p)}"><span class="li-icon" aria-hidden="true" style="background:${CAT_COLORS[effCat(p)]}">${CAT_GLYPH[effCat(p)]}</span><div style="flex:1"><a href="#/lugar/${p.id}"><strong>${esc(name(p.id))}</strong></a><br>${accessBadge(p.access)} <small class="muted">${esc(p.coords.note === 'gns' ? t('coords.gns') : t('coords.' + p.coords.precision))}</small> <small class="dist" data-id="${p.id}"></small></div></li>`).join('')}</ul></section>
    <section class="section"><h2>${esc(t('map.nocoords'))}</h2><div class="grid">${nocoords.map(card).join('')}</div></section>${footer()}`;
  };

  function schematic(ps) {
    const b = { n: -22.75, s: -23.45, w: -69.95, e: -68.85 }, W = 800, H = 520;
    const X = (lng) => ((lng - b.w) / (b.e - b.w)) * W, Y = (lat) => ((lat - b.n) / (b.s - b.n)) * H;
    const kmPerDegLng = 111.32 * Math.cos(23.1 * Math.PI / 180), px20 = (20 / kmPerDegLng) / (b.e - b.w) * W;
    const grid = [-23, -23.25].map((la) => `<line x1="0" x2="${W}" y1="${Y(la)}" y2="${Y(la)}" stroke="currentColor" opacity=".15"/><text x="6" y="${Y(la) - 4}" font-size="12" fill="currentColor" opacity=".6">${Math.abs(la)}°S</text>`).join('') +
      [-69.75, -69.5, -69.25, -69].map((lo) => `<line y1="0" y2="${H}" x1="${X(lo)}" x2="${X(lo)}" stroke="currentColor" opacity=".15"/><text x="${X(lo) + 4}" y="${H - 6}" font-size="12" fill="currentColor" opacity=".6">${Math.abs(lo)}°O</text>`).join('');
    const pts = ps.map((p) => { const x = X(p.coords.lng), y = Y(p.coords.lat), col = CAT_COLORS[effCat(p)], gen = p.coords.precision === 'general';
      return `<a href="#/lugar/${p.id}" aria-label="${esc(name(p.id))}">${gen ? `<circle cx="${x}" cy="${y}" r="${(6 / kmPerDegLng) / (b.e - b.w) * W}" fill="${col}" opacity=".15" stroke="${col}" stroke-dasharray="5 4"/>` : ''}<circle cx="${x}" cy="${y}" r="9" fill="${col}" stroke="#fff" stroke-width="3"/><text x="${x > W - 260 ? x - 13 : x + 13}" text-anchor="${x > W - 260 ? 'end' : 'start'}" y="${y + 5}" font-size="15" font-weight="700" fill="currentColor" paint-order="stroke" stroke="var(--surface)" stroke-width="4">${esc(name(p.id))}</text></a>`; }).join('');
    return `<svg class="schematic" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('map.schematic'))}" style="color:var(--text)">${grid}${pts}
      <g transform="translate(${W - px20 - 30} 24)"><rect width="${px20}" height="6" fill="currentColor"/><text y="-6" font-size="12" fill="currentColor">20 km</text></g>
      <text x="${W - 30}" y="${H - 30}" font-size="22" text-anchor="middle" fill="currentColor">N ↑</text></svg><p class="muted"><small>${esc(t('map.schematic'))}</small></p>`;
  }

  function markerIcon(p) {
    const cat = effCat(p), gen = p.coords.precision === 'general';
    return L.divIcon({ className: '', html: `<div class="mapmarker ${gen ? 'general' : ''}" style="background:${CAT_COLORS[cat]}"><span>${CAT_GLYPH[cat]}</span></div>`, iconSize: [36, 36], iconAnchor: [18, 36], popupAnchor: [0, -34] });
  }
  function popupHTML(p) {
    const kids = S.places.filter((x) => x.parent === p.id);
    return `<img src="${thumb(p)}" alt="${esc(imgAlt(p))}"><strong>${esc(name(p.id))}</strong><br><small>${esc(clip(C(p.id).intro || '', 110))}</small><br>${accessBadge(p.access)}<br>${a11yBadge(p.a11y)}<br><small>${esc(t('coords.' + p.coords.precision))}</small>
      ${kids.length ? `<br><small>${kids.slice(0, 6).map((k) => `<a href="#/lugar/${k.id}">${esc(name(k.id))}</a>`).join(' · ')}</small>` : ''}
      <p style="margin:.5em 0 0"><a class="btn small" style="color:#fff" href="#/lugar/${p.id}">${esc(t('map.open'))}</a>${p.gmaps ? ` <a href="https://www.google.com/maps/search/?api=1&query=${p.coords.lat},${p.coords.lng}" target="_blank" rel="noopener">${esc(t('place.openmaps'))}</a>` : ''}</p>`;
  }
  function makeMap(elId, opts = {}) {
    if (!window.L || !navigator.onLine) return null;
    const m = L.map(elId, { scrollWheelZoom: false, attributionControl: true, fadeAnimation: false, zoomAnimation: false, markerZoomAnimation: false }).setView(opts.center || [-23.1, -69.45], opts.zoom || 9);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
    return m;
  }
  function initMapView() {
    const el = $('#map'); if (!el || el.hidden) return;
    const m = makeMap('map'); if (!m) return; S.map = m;
    const layers = {};
    mapPlaces().forEach((p) => {
      const cat = effCat(p); layers[cat] = layers[cat] || L.layerGroup().addTo(m);
      if (p.coords.precision === 'general') L.circle([p.coords.lat, p.coords.lng], { radius: 6000, color: CAT_COLORS[cat], dashArray: '6 6', fillOpacity: .08 }).addTo(layers[cat]);
      L.marker([p.coords.lat, p.coords.lng], { icon: markerIcon(p), title: name(p.id), alt: name(p.id), keyboard: true }).bindPopup(popupHTML(p), { maxWidth: 260 }).addTo(layers[cat]);
    });
    $$('[data-mapcat]').forEach((cb) => cb.onchange = () => { const c = cb.dataset.mapcat; if (layers[c]) cb.checked ? layers[c].addTo(m) : m.removeLayer(layers[c]); $$(`#mapList li[data-cat="${c}"]`).forEach((li) => li.hidden = !cb.checked); });
  }
  function locate() {
    const st = $('#locStatus'); if (!navigator.geolocation) { st.textContent = t('map.locerror'); return; }
    st.textContent = t('map.locating');
    navigator.geolocation.getCurrentPosition((pos) => {
      const me = { lat: pos.coords.latitude, lng: pos.coords.longitude }; st.textContent = '';
      if (S.map) { L.circleMarker([me.lat, me.lng], { radius: 9, color: '#1d5fd0', fillOpacity: .8 }).addTo(S.map).bindPopup('📍'); S.map.setView([me.lat, me.lng], 9); }
      $$('.dist').forEach((d) => { const p = P(d.dataset.id); d.textContent = ' · ' + t('map.distance') + ': ' + fmtKm(haversine(me, p.coords)); });
    }, () => { st.textContent = t('map.locerror'); }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
  }

  // ---- rutas ----
  function routeCard(r) {
    const c = (S.content.routes || {})[r.id] || (S.contentEs.routes || {})[r.id] || {};
    return `<a class="card" href="#/ruta/${r.id}"><div class="thumb">${(() => { const fp = r.places.map(P).find((p) => p && Photos.main(p.id)) || P(r.places[0]); return `<img src="${fp ? thumb(fp) : 'assets/illustrations/town.svg'}" alt="" loading="lazy" decoding="async" ${fp ? imgFallback(fp) : ''}>`; })()}</div><div class="body"><h3>${esc(c.name || r.id)}</h3><p>${esc(clip(c.desc || '', 120))}</p><div class="meta"><span class="chip">${esc(t('mode.' + r.mode))}</span><span class="chip">${esc(t('visit.difficulty'))}: ${esc(t('difficulty.' + r.difficulty))}</span>${accessBadge(r.access)}</div></div></a>`;
  }
  views.routes = () => `<h1 tabindex="-1">${esc(t('routes.title'))}</h1><p class="lead">${esc(t('routes.intro'))}</p><div class="grid">${S.routes.map(routeCard).join('')}</div>
    <p class="notice" style="margin-top:20px">${esc(t('routes.accessible.none'))}</p>${footer()}`;
  views.route = (id) => {
    const r = S.routes.find((x) => x.id === id); if (!r) return views.notfound();
    const c = (S.content.routes || {})[id] || (S.contentEs.routes || {})[id] || {};
    const withC = r.places.map(P).filter((p) => p && p.coords);
    let dist = [];
    for (let i = 1; i < withC.length; i++) { const a = withC[i - 1], b = withC[i]; const d = haversine(a.coords, b.coords); if (d > 0.05) dist.push(`${esc(name(a.id))} → ${esc(name(b.id))}: ${fmtKm(d)}`); }
    const stops = r.stops && c.stops ? `<h3>${esc(t('routes.order'))}</h3><ol>${r.stops.map((s) => `<li>${esc(c.stops[s] || s)}</li>`).join('')}</ol>` : '';
    return `<p><a href="#/rutas">← ${esc(t('routes.title'))}</a></p><h1 tabindex="-1">${esc(c.name || id)}</h1><p class="lead">${esc(c.desc || '')}</p>
    <div class="chips" style="display:flex;flex-wrap:wrap;gap:8px">${accessBadge(r.access)}<span class="chip">${esc(t('routes.transport'))}: ${esc(t('mode.' + r.mode))}</span><span class="chip">${esc(t('visit.difficulty'))}: ${esc(t('difficulty.' + r.difficulty))}</span></div>
    ${r.virtual ? `<p class="notice warn">${esc(t('visit.virtual'))}</p>` : ''}
    <div class="actions"><button class="btn" data-listen-route="${id}">${icon('headphones')}${esc(t('place.listen'))}</button>
      <button class="btn secondary" data-saveroute="${id}" aria-pressed="${S.savedRoutes.has(id)}">${icon('heart')}${esc(S.savedRoutes.has(id) ? t('routes.saved.done') : t('routes.saved'))}</button>
      <button class="btn secondary" data-dlroute="${id}">${icon('download')}${esc(t('routes.download'))}</button>
      <button class="btn secondary" onclick="window.print()">${icon('print')}PDF</button></div>
    <h2>${esc(t('routes.places'))}</h2><ol class="place-list">${r.places.map((pid) => P(pid) ? `<li><div style="flex:1"><a href="#/lugar/${pid}"><strong>${esc(name(pid))}</strong></a><br>${accessBadge(P(pid).access)} <small class="muted">${estMinutes(pid)} ${esc(t('audio.minutes'))}</small></div></li>` : '').join('')}</ol>
    ${stops}
    ${withC.length > 1 ? `<div class="minimap" id="routemap" style="height:320px;margin-top:16px"></div>` : ''}
    ${factsDl([[t('routes.time'), c.time ? esc(c.time) : null], [t('routes.distances'), dist.length ? dist.join('<br>') + `<br><small class="muted">${esc(t('routes.distances.note'))}</small>` : null], [t('place.accessibility'), esc(t('a11y.unverified'))], [t('place.safety'), c.safety ? esc(c.safety) : null], [t('nav.audio'), esc(r.places.length + ' ' + t('common.places'))]])}
    <p class="notice">${esc(t('visit.disclaimer'))}</p>${footer()}`;
  };

  // ---- galería ----
  views.gallery = () => {
    const items = S.gallery.items;
    const used = new Set(items.filter((i) => i.kind !== 'compare').map((i) => i.topic));
    const cmp = items.filter((i) => i.kind === 'compare');
    const withPhotos = S.places.filter((p) => Photos.list(p.id).length);
    const filter = store.get('galFilter', 'all');
    let n = 0;
    const photoFigs = withPhotos.map((p) => Photos.list(p.id).map((f, k) => `<figure data-era-of="${p.id}|${esc(f.name)}"><button data-gal="${p.id}" data-gi="${k}" aria-label="${esc(t('gallery.zoom'))}: ${esc(name(p.id))}"><img src="${esc(f.src)}" alt="${esc(t('photo.alt').replace('{name}', name(p.id)))}" data-photo="${p.id}|${esc(f.name)}" loading="lazy" decoding="async" ${imgFallback(p)}></button>
      <figcaption><a href="#/lugar/${p.id}"><strong>${esc(name(p.id))}</strong></a><br><span data-photo="${p.id}|${esc(f.name)}"></span></figcaption></figure>`).join('')).join('');
    return `<h1 tabindex="-1">${esc(t('gallery.title'))}</h1><p class="lead">${esc(t('gallery.intro'))}</p>
    <section class="section"><h2>${esc(t('gallery.photos'))}</h2>
    ${withPhotos.length ? `<div class="seg" role="group" aria-label="${esc(t('gallery.photos'))}">${['all', 'current', 'historical'].map((k) => `<button data-galfilter="${k}" aria-pressed="${filter === k}">${esc(t('gallery.filter.' + k))}</button>`).join('')}</div>
      <div class="gal" id="photoGal" data-filter="${filter}" style="margin-top:12px">${photoFigs}</div>` : `<p class="notice">${esc(t('gallery.nophotos'))}</p>`}</section>
    <section class="section"><h2>${esc(t('gallery.illustrations'))}</h2>
    <div class="gal">${items.filter((i) => i.kind !== 'compare').map((i) => `<figure><button data-zoom="${esc(i.src)}" data-cap="${esc(galCaption(i))}" aria-label="${esc(t('gallery.zoom'))}: ${esc(name(i.place))}"><img src="${esc(i.src)}" alt="${esc(t('gallery.illustration'))}: ${esc(name(i.place))}" loading="lazy"></button>
      <figcaption><strong>${esc(t('gallery.topic.' + i.topic))}</strong> · ${esc(name(i.place))}<br>${esc(t('gallery.illustration'))}<br>${esc(t('gallery.author'))}: ${esc(i.author)} · ${esc(t('gallery.date'))}: ${esc(i.date)} · ${esc(t('gallery.license'))}: ${esc(i.license)}</figcaption></figure>`).join('')}
    ${S.gallery.slots.filter((s) => !used.has(s)).map((s) => `<div class="slot"><div><strong>${esc(t('gallery.topic.' + s))}</strong><br>${esc(t('gallery.slot'))}</div></div>`).join('')}</div></section>
    <section class="section"><h2>${esc(t('gallery.byplace'))}</h2><p class="muted">${esc(t('place.photos.slot'))}</p><div class="gal">${S.places.filter((p) => !Photos.list(p.id).length).map((p) => `<a class="slot" href="#/lugar/${p.id}" style="text-decoration:none;color:inherit"><div><strong>${esc(name(p.id))}</strong><br><small>assets/photos/${p.id}/</small></div></a>`).join('')}</div></section>
    ${cmp.map((i) => `<section class="section"><h2>${esc(t('gallery.compare'))}</h2>${i.demo ? `<p class="notice">${esc(t('gallery.compare.demo'))}</p>` : ''}
      <div class="compare" data-compare><img src="${esc(i.before)}" alt="${esc(t('gallery.illustration'))} 1"><img class="after" src="${esc(i.after)}" alt="${esc(t('gallery.illustration'))} 2"><div class="handle"></div>
      <input type="range" min="0" max="100" value="50" aria-label="${esc(t('gallery.compare'))}"></div></section>`).join('')}${footer()}`;
  };
  const galCaption = (i) => `${t('gallery.illustration')} · ${name(i.place)} · ${i.author} (${i.date})`;
  async function initGallery() {
    await fillCredits($('#main'));
    // marca la época para el filtro (actual / histórica)
    for (const fig of $$('[data-era-of]')) {
      const [id, f] = fig.dataset.eraOf.split('|'); const cr = await Photos.loadCredits(id); const c = cr[f.toLowerCase()] || cr['*'];
      fig.dataset.era = (c && c.era) || 'unknown';
    }
  }

  // ---- favoritos ----
  views.favorites = () => {
    const list = (set) => [...set].map(P).filter(Boolean);
    const favs = list(S.favs);
    const li = (ps) => ps.length ? `<ul>${ps.map((p) => `<li><a href="#/lugar/${p.id}">${esc(name(p.id))}</a></li>`).join('')}</ul>` : `<p class="muted">${esc(t('fav.none'))}</p>`;
    const routes = [...S.savedRoutes].map((id) => S.routes.find((r) => r.id === id)).filter(Boolean);
    return `<h1 tabindex="-1">${esc(t('fav.title'))}</h1>${favs.length ? `<div class="grid">${favs.map(card).join('')}</div>` : `<p class="notice">${esc(t('fav.empty'))}</p>`}
    <section class="section"><h2>${esc(t('fav.routes'))}</h2>${routes.length ? `<div class="grid">${routes.map(routeCard).join('')}</div>` : `<p class="muted">${esc(t('fav.none'))}</p>`}</section>
    <section class="section"><h2>${esc(t('fav.visited'))}</h2>${li(list(S.visited))}</section>
    <section class="section"><h2>${esc(t('fav.listened'))}</h2>${li(list(S.listened))}</section>${footer()}`;
  };

  // ---- descargas ----
  const OFFLINE_CACHE = 'hdlp-offline';
  const CORE_FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.json', 'data/places.json', 'data/routes.json', 'data/sources.json', 'data/gallery.json', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css'];
  views.offline = () => {
    const cats = ['ferroviario', 'salitrero', 'minero', 'localidad'];
    const ck = (nm, val, label, checked) => `<label><input type="checkbox" name="${nm}" value="${esc(val)}" ${checked ? 'checked' : ''}>${label}</label>`;
    const sw = 'serviceWorker' in navigator && 'caches' in window;
    const pc = Photos.count();
    return `<h1 tabindex="-1">${esc(t('dl.title'))}</h1><p class="lead">${esc(t('dl.intro'))}</p>
    ${sw ? '' : `<p class="notice warn">${esc(t('dl.nosw'))}</p>`}
    <section class="panel" style="margin:14px 0"><h2 style="margin-top:0">${esc(t('dl.quick'))}</h2>
      <div class="actions" style="margin:0">
        <button class="btn" type="button" data-dlpreset="all" ${sw ? '' : 'disabled'}>${icon('download')}${esc(t('dl.preset.all'))}</button>
        <button class="btn secondary" type="button" data-dlpreset="photos" ${sw && pc ? '' : 'disabled'}>${icon('image')}${esc(t('dl.preset.photos'))} (${pc})</button>
        <button class="btn secondary" type="button" data-dlpreset="text" ${sw ? '' : 'disabled'}>${icon('book')}${esc(t('dl.preset.text'))}</button>
      </div>
      <p class="muted" style="margin:.8em 0 0"><small>${esc(t('photos.checked'))}: <span id="phChecked">${Photos.m && Photos.m.checked ? esc(new Date(Photos.m.checked).toLocaleString(langInfo().tag)) : '—'}</span> · ${pc} ${esc(t('photo.count'))}</small> <button class="btn small ghost" type="button" id="phCheck">${esc(t('photos.check'))}</button></p>
    </section>
    <form id="dlForm">
      <h2>${esc(t('dl.custom'))}</h2>
      <fieldset><legend>${esc(t('dl.languages'))}</legend><div class="checks">${LANGS.map((l) => ck('lang', l.code, `${l.flag} ${l.label}`, l.code === S.lang)).join('')}</div></fieldset>
      <fieldset><legend>${esc(t('dl.categories'))}</legend><div class="checks">${cats.map((c) => ck('cat', c, esc(t('cat.' + c)), true)).join('')}</div></fieldset>
      <fieldset><legend>${esc(t('dl.routes'))}</legend><div class="checks">${S.routes.map((r) => ck('route', r.id, esc(((S.content.routes || {})[r.id] || {}).name || r.id), false)).join('')}</div></fieldset>
      <details class="acc"><summary>${esc(t('dl.places'))}</summary><div class="inner"><div class="checks">${S.places.map((p) => ck('place', p.id, esc(name(p.id)) + (Photos.list(p.id).length ? ` <small class="muted">(${Photos.list(p.id).length} 📷)</small>` : ''), false)).join('')}</div></div></details>
      <fieldset><legend>${esc(t('place.photos'))}</legend><label class="switch"><input type="checkbox" name="photos" value="1" checked>${esc(t('dl.includePhotos'))}</label></fieldset>
      <fieldset><legend>${esc(t('dl.audio'))}</legend><p class="muted">${esc(t('dl.audio.note'))}</p></fieldset>
      <p class="muted">${esc(t('dl.maps'))}</p>
      <p><strong>${esc(t('dl.size'))}:</strong> <span id="dlSize">…</span></p>
      <div class="actions"><button class="btn" type="submit" ${sw ? '' : 'disabled'}>${icon('download')}${esc(t('dl.start'))}</button>
        <button class="btn secondary" type="button" id="dlUpdate" ${sw ? '' : 'disabled'}>${esc(t('dl.update'))}</button>
        <button class="btn secondary" type="button" id="dlDelete">${esc(t('dl.delete'))}</button>
        ${S.deferredInstall ? `<button class="btn secondary" type="button" data-install>${esc(t('settings.install'))}</button>` : ''}</div>
    </form>
    <div class="panel" id="dlPanel" hidden aria-live="polite"><progress id="dlProg" value="0" max="100"></progress>
      <p style="margin:.5em 0 0"><strong id="dlPct">0 %</strong> · <span id="dlFiles"></span></p><p id="dlMsg" style="margin:.3em 0 0"></p></div>
    <section class="section"><h2>${esc(t('dl.storage'))}</h2><div id="dlQuota" class="muted">…</div></section>
    <section class="section"><h2>${esc(t('dl.stored'))}</h2><div id="dlStored" class="muted">…</div></section>${footer()}`;
  };

  // Construye la lista de archivos de una selección
  function buildSelection({ langs, cats = [], routes = [], places = [], photos = true }) {
    const sel = new Set(places);
    routes.forEach((rid) => { const r = S.routes.find((x) => x.id === rid); r && r.places.forEach((p) => sel.add(p)); });
    S.places.forEach((p) => { if (cats.includes(effCat(p))) sel.add(p.id); });
    const text = new Set(CORE_FILES), img = new Set();
    langs.forEach((l) => { text.add(`i18n/ui/${l}.json`); text.add(`i18n/content/${l}.json`); text.add(`i18n/narration/${l}.json`); });
    sel.forEach((id) => {
      const p = P(id); if (!p) return;
      text.add(`assets/illustrations/${p.illus || 'town'}.svg`);
      if (photos) { Photos.list(id).forEach((f) => img.add(f.src)); const cu = Photos.creditsURL(id); cu && text.add(cu); }
      if (p.audio) langs.forEach((l) => p.audio[l] && img.add(p.audio[l]));
    });
    return { langs, places: [...sel], routes, photos, text: [...text], img: [...img] };
  }
  function formSelection(form) {
    const fd = new FormData(form);
    return buildSelection({ langs: fd.getAll('lang'), cats: fd.getAll('cat'), routes: fd.getAll('route'), places: fd.getAll('place'), photos: fd.get('photos') === '1' });
  }
  function presetSelection(kind) {
    const all = S.places.map((p) => p.id);
    if (kind === 'photos') return buildSelection({ langs: [S.lang], places: all, photos: true }); // todos los lugares: así «Actualizar» incorpora las fotos nuevas
    return buildSelection({ langs: LANGS.map((l) => l.code), places: all, photos: kind === 'all' });
  }
  async function estimateSel(sel) {
    let total = 0;
    await Promise.all(sel.text.map(async (u) => { try { const r = await fetch(u, { method: 'HEAD', cache: 'no-store' }); total += +r.headers.get('content-length') || 20000; } catch { total += 20000; } }));
    const sizes = {}; S.places.forEach((p) => Photos.list(p.id).forEach((f) => sizes[f.src] = f.size || 250000));
    sel.img.forEach((u) => total += sizes[u] || 250000);
    return total;
  }
  async function quota() {
    try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); return { usage: e.usage || 0, quota: e.quota || 0 }; } } catch { }
    return null;
  }
  async function renderQuota() {
    const el = $('#dlQuota'); if (!el) return;
    const q = await quota(); let persisted = false;
    try { persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false; } catch { }
    el.innerHTML = (q ? `<p>${esc(t('dl.used'))}: <strong>${fmtBytes(q.usage)}</strong> · ${esc(t('dl.free'))}: <strong>${fmtBytes(Math.max(0, q.quota - q.usage))}</strong></p>` : '') +
      `<p class="notice ${persisted ? '' : 'warn'}">${esc(persisted ? t('dl.persist.ok') : t('dl.persist.no'))}</p>`;
  }
  const DL = { running: false };
  function dlUI(done, total, msg) {
    const panel = $('#dlPanel'); if (!panel) return; panel.hidden = false;
    const pct = total ? Math.round(done / total * 100) : 100;
    $('#dlProg').value = pct; $('#dlPct').textContent = pct + ' %';
    $('#dlFiles').textContent = t('dl.files').replace('{n}', done).replace('{m}', total);
    if (msg) $('#dlMsg').textContent = msg;
  }
  async function runDownload(sel, opts = {}) {
    if (DL.running) return; DL.running = true;
    try {
      dlUI(0, 0, t('dl.status.preparing'));
      const need = await estimateSel(sel); const q = await quota();
      if (q && q.quota && q.quota - q.usage < need * 1.1) { dlUI(0, 0, t('dl.nospace').replace('{size}', fmtBytes(need))); return; }
      try { navigator.storage && navigator.storage.persist && await navigator.storage.persist(); } catch { }
      const cache = await caches.open(OFFLINE_CACHE);
      const list = [...sel.text, ...sel.img]; let done = 0, errors = 0;
      dlUI(0, list.length, t('dl.status.downloading'));
      for (const u of list) {
        try {
          const isImg = sel.img.includes(u);
          if (isImg && await cache.match(u)) { done++; dlUI(done, list.length); continue; } // ya descargada (misma versión)
          const r = await fetch(u, { cache: 'reload' });
          if (r.ok) await cache.put(u, r.clone()); else errors++;
        } catch (e) { errors++; if (e && e.name === 'QuotaExceededError') { dlUI(done, list.length, t('dl.nospace').replace('{size}', fmtBytes(need))); break; } }
        done++; dlUI(done, list.length);
      }
      await cleanupOldPhotoVersions();
      if (!opts.noRecord) await idb.put({ id: Date.now(), date: Date.now(), langs: sel.langs, places: sel.places, routes: sel.routes, photos: sel.photos, bytes: need, files: list.length }).catch(() => { });
      dlUI(done, list.length, errors ? t('dl.error') : t('dl.done'));
      renderStored(); renderQuota();
    } finally { DL.running = false; }
  }
  // Elimina versiones antiguas de fotos reemplazadas (mismo nombre, otra versión)
  async function cleanupOldPhotoVersions() {
    if (!Photos.m || !Photos.m.checked || Date.now() - Photos.m.checked > 60 * 60 * 1000) return 0; // sin lista reciente: no se borra nada
    const cache = await caches.open(OFFLINE_CACHE); const keys = await cache.keys();
    const current = new Set(), paths = new Set();
    S.places.forEach((p) => Photos.list(p.id).forEach((f) => { const u = new URL(f.src, location.href); current.add(u.href); paths.add(u.pathname); }));
    let removed = 0;
    for (const k of keys) {
      const u = new URL(k.url);
      if (!/\/assets\/photos\//.test(u.pathname) || !IMG_RE.test(u.pathname) || current.has(u.href)) continue;
      // versión antigua de una foto reemplazada, o foto eliminada del repositorio
      await cache.delete(k); removed++;
    }
    return removed;
  }
  async function updateDownloads() {
    if (!navigator.onLine) { dlUI(0, 0, t('toast.offline')); return; }
    const recs = await idb.all().catch(() => []);
    if (!recs.length) { dlUI(0, 0, t('dl.nothing')); return; }
    dlUI(0, 0, t('dl.status.updating'));
    await Photos.refresh(true);
    const langs = new Set(), places = new Set(); let photos = false;
    recs.forEach((r) => { (r.langs || []).forEach((l) => langs.add(l)); (r.places || []).forEach((p) => places.add(p)); if (r.photos !== false) photos = true; });
    const cache = await caches.open(OFFLINE_CACHE);
    const sel = buildSelection({ langs: [...langs], places: [...places], photos });
    let before = 0; for (const u of sel.img) if (await cache.match(u)) before++;
    const removed = await cleanupOldPhotoVersions();
    await runDownload(sel, { noRecord: true });
    const added = sel.img.length - before;
    $('#dlMsg') && ($('#dlMsg').textContent = t('dl.updated').replace('{n}', Math.max(0, added)).replace('{m}', removed));
  }
  async function renderStored() {
    const el = $('#dlStored'); if (!el) return;
    try {
      const recs = await idb.all();
      el.innerHTML = recs.length ? `<ul>${recs.map((r) => `<li>${esc(new Date(r.date).toLocaleString(langInfo().tag))}: ${esc((r.langs || []).join(', ').toUpperCase())} · ${(r.places || []).length} ${esc(t('common.places'))} · ${r.photos === false ? esc(t('dl.preset.text')) : '📷'} · ${esc(fmtBytes(r.bytes || 0))}</li>`).join('')}</ul>` : esc(t('fav.none'));
    } catch { el.textContent = t('fav.none'); }
  }
  function initOffline() {
    const form = $('#dlForm'); if (!form) return;
    const upd = async () => { $('#dlSize').textContent = '…'; const b = await estimateSel(formSelection(form)); $('#dlSize').textContent = '≈ ' + fmtBytes(b); };
    form.addEventListener('change', upd); upd(); renderStored(); renderQuota();
    form.onsubmit = (e) => { e.preventDefault(); runDownload(formSelection(form)); };
    $$('[data-dlpreset]').forEach((b) => b.onclick = async () => { const sel = presetSelection(b.dataset.dlpreset); const size = await estimateSel(sel); if (confirm(t('dl.confirm').replace('{size}', fmtBytes(size)).replace('{n}', sel.text.length + sel.img.length))) runDownload(sel); });
    $('#dlUpdate').onclick = updateDownloads;
    $('#dlDelete').onclick = async () => { if (!confirm(t('dl.delete.confirm'))) return; await caches.delete(OFFLINE_CACHE); await idb.clear().catch(() => { }); dlUI(0, 0, t('dl.deleted')); renderStored(); renderQuota(); };
    $('#phCheck').onclick = async () => { $('#phCheck').disabled = true; const r = await Photos.refresh(true); toast(r === 'error' ? t('photos.ratelimit') : (r ? t('photos.found') : t('photos.none'))); route(); };
  }

  // ---- información, acerca, fuentes, ajustes ----
  views.visitors = () => {
    const blk = (k) => `<section class="panel" style="margin:14px 0"><h2>${esc(t('visitors.' + k))}</h2><p>${esc(t('visitors.' + k + '.text'))}</p></section>`;
    const items = t('visitors.respect.items');
    return `<h1 tabindex="-1">${esc(t('visitors.title'))}</h1><p class="lead">${esc(t('visitors.intro'))}</p>
    <h2>${esc(t('access.title'))}</h2><div class="legend">${['green', 'yellow', 'red', 'grey'].map(accessBadge).join('')}</div>
    <div class="legend">${['verified', 'partial', 'none', 'unverified'].map(a11yBadge).join('')}</div>
    ${['climate', 'water', 'signal', 'roads', 'danger'].map(blk).join('')}
    <section class="panel" style="margin:14px 0"><h2>${esc(t('visitors.respect'))}</h2><ul>${(Array.isArray(items) ? items : []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>
    ${blk('emergency')}${blk('tourism')}
    <p class="notice">${esc(t('visit.disclaimer'))}</p>${footer()}`;
  };
  views.about = () => `<h1 tabindex="-1">${esc(t('about.title'))}</h1>
    <p><img src="assets/logos/historias-de-la-pampa-640.webp" alt="${esc(t('app.name'))} – ${esc(t('app.descriptor'))}" width="420" height="299" style="width:min(420px,100%);height:auto"></p>
    <p class="lead">${esc(t('about.p1'))}</p><p>${esc(t('about.p2'))}</p><p>${esc(t('about.p3'))}</p>
    <div class="panel" style="display:flex;flex-wrap:wrap;gap:18px;align-items:center"><span class="pwbadge"><img src="assets/logos/phaxsi-warmi-600.webp" alt="Phaxsi Warmi" width="180" height="80" style="height:80px"></span>
    <div><strong>${esc(t('about.initiative'))}</strong><br><strong>${esc(t('about.direction'))}</strong><br>${esc(t('about.place'))}</div></div>
    <p class="notice">${esc(t('about.notice'))}</p>
    <h2>${esc(t('about.method'))}</h2><p>${esc(t('about.method.text'))}</p>
    <h2>${esc(t('about.credits'))}</h2><p>${esc(t('about.credits.text'))}</p>${footer()}`;
  views.sources = () => {
    const pend = t('sources.pending.items');
    return `<h1 tabindex="-1">${esc(t('sources.title'))}</h1><p class="lead">${esc(t('sources.intro'))}</p>
    <ol class="sources">${Object.entries(S.sources).map(([k, s]) => { const used = S.places.filter((p) => (p.sources || []).includes(k)); return `<li id="src-${k}"><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>. ${esc(s.author)}, ${esc(s.year)}.<br><small class="muted">${esc(t('sources.consulted'))}: ${esc(fmtDate(S.sourcesConsulted))} · ${esc(t('sources.supports'))}: ${esc(s.supports)}</small>${used.length ? `<br><small>${used.map((p) => `<a href="#/lugar/${p.id}">${esc(name(p.id))}</a>`).join(' · ')}</small>` : ''}</li>`; }).join('')}</ol>
    <h2>${esc(t('sources.pending'))}</h2><ul>${(Array.isArray(pend) ? pend : []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${footer()}`;
  };
  views.settings = () => {
    const p = S.prefs;
    const voices = Player.voicesFor(langInfo());
    return `<h1 tabindex="-1">${esc(t('settings.title'))}</h1>
    <div class="field"><span id="lblLang" style="font-weight:700;display:block;margin-bottom:6px">${esc(t('settings.language'))}</span><div class="seg" role="group" aria-labelledby="lblLang">${LANGS.map((l) => `<button data-setlang="${l.code}" aria-pressed="${l.code === S.lang}" lang="${l.tag}"><span aria-hidden="true">${l.flag}</span> ${l.label}</button>`).join('')}</div></div>
    <div class="field"><span id="lblTheme" style="font-weight:700;display:block;margin-bottom:6px">${esc(t('settings.theme'))}</span><div class="seg" role="group" aria-labelledby="lblTheme">${['auto', 'light', 'dark'].map((k) => `<button data-theme="${k}" aria-pressed="${p.theme === k}">${esc(t('settings.theme.' + k))}</button>`).join('')}</div></div>
    <label class="switch"><input type="checkbox" id="optContrast" ${p.contrast ? 'checked' : ''}>${esc(t('settings.contrast'))}</label>
    <label class="switch"><input type="checkbox" id="optMotion" ${p.motion ? 'checked' : ''}>${esc(t('settings.motion'))}</label>
    <div class="field"><span id="lblSize" style="font-weight:700;display:block;margin-bottom:6px">${esc(t('settings.textsize'))}</span><div class="seg" role="group" aria-labelledby="lblSize">${[0.9, 1, 1.15, 1.3, 1.5].map((s) => `<button data-scale="${s}" aria-pressed="${p.scale === s}" style="font-size:${s}rem">A</button>`).join('')}</div></div>
    <div class="field"><label for="optRate">${esc(t('settings.speed'))}</label><select id="optRate">${[0.75, 1, 1.25, 1.5].map((r) => `<option value="${r}" ${p.rate === r ? 'selected' : ''}>${String(r).replace('.', ',')}×</option>`).join('')}</select></div>
    <div class="field"><label for="optVoice">${esc(t('settings.voice'))} (${esc(langInfo().label)})</label><select id="optVoice"><option value="">${esc(t('settings.voice.auto'))}</option>${voices.map((v) => `<option value="${esc(v.name)}" ${p.voices[S.lang] === v.name ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})${v.localService ? '' : ' ☁'}</option>`).join('')}</select>
      ${voices.length ? '' : `<p class="notice">${esc('speechSynthesis' in window ? t('player.novoice') : t('player.unsupported'))}</p>`}</div>
    <div class="actions">${S.deferredInstall ? `<button class="btn" data-install>${icon('download')}${esc(t('settings.install'))}</button>` : ''}<a class="btn secondary" href="qr.html">${esc(t('settings.qr'))}</a></div>
    <p class="muted">${esc(t('settings.install.ios'))}</p>
    <p class="notice">${esc(t('settings.privacy'))}</p>
    <button class="btn secondary" id="resetAll">${esc(t('settings.reset'))}</button>${footer()}`;
  };
  views.search = (q = '') => {
    const nq = norm(q).trim();
    const res = nq ? S.places.filter((p) => { const c = C(p.id), ce = (S.contentEs.places || {})[p.id] || {}; return norm([c.name, ce.name, ...(c.alt || []), ...(ce.alt || []), c.intro, p.id, p.tech && p.tech.number, t('cat.' + effCat(p))].join(' ')).includes(nq); }) : [];
    return `<h1 tabindex="-1">${esc(t('search.results'))}</h1>${searchBar(q)}${nq ? (res.length ? `<div class="grid">${res.map(card).join('')}</div>` : `<p class="notice">${esc(t('search.none'))}</p>`) : ''}${footer()}`;
  };
  views.notfound = () => `<h1 tabindex="-1">404</h1><p><a href="#/">${esc(t('nav.home'))}</a></p>`;

  // ---------- enrutador ----------
  function route() {
    const h = decodeURIComponent((location.hash || '#/').slice(1));
    const parts = h.split('/').filter(Boolean);
    let html, after;
    const [a, b] = parts;
    switch (a) {
      case undefined: html = views.home(); break;
      case 'explorar': html = views.explore(); break;
      case 'categoria': html = views.category(b); break;
      case 'lugar': html = views.place(b); after = () => { initMiniMap(b); fillCredits($('#main')); }; break;
      case 'mapa': html = views.map(); after = initMapView; break;
      case 'rutas': html = views.routes(); break;
      case 'ruta': html = views.route(b); after = () => initRouteMap(b); break;
      case 'audioguias': html = views.audio(); break;
      case 'galeria': html = views.gallery(); after = initGallery; break;
      case 'favoritos': html = views.favorites(); break;
      case 'descargas': html = views.offline(); after = initOffline; break;
      case 'visitantes': html = views.visitors(); break;
      case 'acerca': html = views.about(); break;
      case 'fuentes': html = views.sources(); break;
      case 'configuracion': html = views.settings(); break;
      case 'buscar': html = views.search(parts.slice(1).join('/')); after = () => { const q = $('#q'); q && q.focus(); }; break;
      default: html = views.notfound();
    }
    if (S.map) { try { S.map.remove(); } catch { } S.map = null; }
    const main = $('#main'); main.innerHTML = html; renderNav(); closeDrawers();
    window.scrollTo(0, 0);
    const h1 = main.querySelector('h1'); if (h1 && route.count++) h1.focus({ preventScroll: true });
    document.title = (h1 ? h1.textContent + ' · ' : '') + 'Historias de la Pampa';
    after && setTimeout(after, 0);
  }
  route.count = 0;

  function initMiniMap(id) {
    const p = P(id); if (!p || !p.coords || !$('#minimap')) return;
    const m = makeMap('minimap', { center: [p.coords.lat, p.coords.lng], zoom: p.coords.precision === 'general' ? 9 : 12 });
    if (!m) { $('#minimap').outerHTML = schematic([p]); return; }
    S.map = m;
    if (p.coords.precision === 'general') L.circle([p.coords.lat, p.coords.lng], { radius: 6000, color: CAT_COLORS[effCat(p)], dashArray: '6 6' }).addTo(m);
    else L.marker([p.coords.lat, p.coords.lng], { icon: markerIcon(p), alt: name(id) }).addTo(m);
  }
  function initRouteMap(id) {
    const r = S.routes.find((x) => x.id === id); if (!r || !$('#routemap')) return;
    const pts = r.places.map(P).filter((p) => p && p.coords);
    const m = makeMap('routemap'); if (!m) { $('#routemap').outerHTML = schematic(pts); return; }
    S.map = m;
    const ll = pts.map((p) => [p.coords.lat, p.coords.lng]);
    pts.forEach((p) => L.marker([p.coords.lat, p.coords.lng], { icon: markerIcon(p), alt: name(p.id) }).bindPopup(popupHTML(p)).addTo(m));
    L.polyline(ll, { color: '#5e1a24', dashArray: '8 8', weight: 3 }).addTo(m);
    m.fitBounds(L.latLngBounds(ll).pad(0.3));
  }

  // ---------- pronunciación para la síntesis de voz ----------
  const NUMWORD = { es: 'número', en: 'number', pt: 'número', fr: 'numéro' };
  function speakable(text, lang) {
    let s = ' ' + text + ' ';
    s = s.replace(/\b(N\.?\s?º|Nº|nº|N°|n°|No\.)\s?/g, NUMWORD[lang] + ' ');
    s = s.replace(/\b(\d)-(\d)-(\d)\b/g, '$1, $2, $3');
    s = s.replace(/\bkm\b/g, { es: 'kilómetros', en: 'kilometres', pt: 'quilômetros', fr: 'kilomètres' }[lang]);
    s = s.replace(/\bc\.\s(?=\d)/g, { es: 'hacia ', en: 'around ', pt: 'por volta de ', fr: 'vers ' }[lang]);
    s = s.replace(/\bD\.\s?S\./g, { es: 'decreto supremo', en: 'supreme decree', pt: 'decreto supremo', fr: 'décret suprême' }[lang]);
    s = s.replace(/–/g, ' – ').replace(/«|»|“|”/g, '');
    return s.trim();
  }

  // ---------- reproductor de audioguías ----------
  const Player = {
    id: null, chunks: [], idx: 0, starts: [], total: 0, playing: false, mode: 'tts', audio: null, token: 0, chunkStart: 0, estTotal: 0, voice: null, warned: '',
    supported: 'speechSynthesis' in window,
    voicesFor(li) { if (!this.supported) return []; const base = li.code; return speechSynthesis.getVoices().filter((v) => v.lang && v.lang.replace('_', '-').toLowerCase().startsWith(base)); },
    bestVoice(li) {
      const vs = this.voicesFor(li); if (!vs.length) return null;
      const pref = S.prefs.voices[li.code]; const pv = pref && vs.find((v) => v.name === pref); if (pv) return pv;
      const score = (v) => { let s = 0; const lang = v.lang.replace('_', '-').toLowerCase(); if (lang === li.tag.toLowerCase()) s += 20; const n = v.name.toLowerCase();
        if (/natural|neural|premium|enhanced|wavenet|online/.test(n)) s += 30; if (/google/.test(n)) s += 14; if (/microsoft/.test(n)) s += 8; if (/siri|paulina|m[oó]nica|luciana|daniel|thomas|am[eé]lie|samantha|catarina|francisca/.test(n)) s += 6;
        if (/compact|espeak|eloquence|novelty|bad news|bells|whisper/.test(n)) s -= 30; if (v.localService) s += 3; return s; };
      return vs.sort((a, b) => score(b) - score(a))[0];
    },
    onLang() { if (this.id && this.playing) this.stop(); },
    build(id) {
      const chs = narration(id); this.chunks = []; this.chapterIdx = [];
      chs.forEach((ch) => { this.chapterIdx.push(this.chunks.length); const parts = speakable((ch.t ? ch.t + '. ' : '') + ch.b, S.lang).replace(/\.\.\s/, '. ').split(/(?<=[.!?…])\s+/); let buf = '';
        parts.forEach((s) => { if ((buf + ' ' + s).length > 230 && buf) { this.chunks.push(buf.trim()); buf = s; } else buf += ' ' + s; }); if (buf.trim()) this.chunks.push(buf.trim()); });
      this.starts = []; let n = 0; this.chunks.forEach((c) => { this.starts.push(n); n += c.length; }); this.total = n;
      this.estTotal = words(chs) / 145 * 60;
    },
    load(id) {
      this.stop(true); this.id = id; const p = P(id), li = langInfo();
      $('#plTitle').textContent = name(id); $('#plSub').textContent = `${li.flag} ${li.label}`; $('#plArt').src = thumb(p); $('#plArt').alt = ''; $('#plArt').onerror = function () { this.onerror = null; this.src = `assets/illustrations/${p.illus || 'town'}.svg`; };
      $('#player').classList.add('show'); $('#plSpeed').value = String(S.prefs.rate);
      const file = p.audio && p.audio[S.lang];
      const msg = [];
      if (file) {
        this.mode = 'file'; this.audio = this.audio || new Audio(); this.audio.src = file; this.audio.playbackRate = S.prefs.rate;
        const dl = $('#plDownload'); dl.hidden = false; dl.href = file;
        this.audio.ontimeupdate = () => this.progress(); this.audio.onended = () => this.finish();
        this.audio.onloadedmetadata = () => this.progress();
      } else {
        this.mode = 'tts'; $('#plDownload').hidden = true; this.build(id);
        if (!this.supported) msg.push(t('player.unsupported'));
        else { this.voice = this.bestVoice(li); if (!this.voice) msg.push(t('player.novoice')); else { msg.push(t('player.tts') + ' ' + t('player.voice') + ': ' + this.voice.name + '.'); if (!this.voice.localService) msg.push(t('player.onlinevoice')); if (!/natural|neural|premium|enhanced|mejorad|wavenet|siri/i.test(this.voice.name)) msg.push(t('player.voicehint')); } }
      }
      $('#plMsg').textContent = msg.join(' ');
      this.idx = 0; this.progress(); this.setPlaying(false);
    },
    toggle() { if (this.playing) this.pause(); else this.play(); },
    play() {
      if (!this.id) return;
      if (this.mode === 'file') { this.audio.play().then(() => this.setPlaying(true)).catch(() => { }); return; }
      if (!this.supported || !this.voice) { $('#plMsg').textContent = !this.supported ? t('player.unsupported') : t('player.novoice'); return; }
      if (this.idx >= this.chunks.length) this.idx = 0;
      this.setPlaying(true); this.speak();
    },
    speak() {
      const tok = ++this.token; speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(this.chunks[this.idx]);
      u.lang = this.voice.lang; u.voice = this.voice; u.rate = S.prefs.rate; u.pitch = 1;
      u.onend = () => { if (tok !== this.token) return; this.idx++; if (this.idx < this.chunks.length) this.speak(); else this.finish(); };
      u.onerror = (e) => { if (tok !== this.token || e.error === 'interrupted' || e.error === 'canceled') return; this.idx++; if (this.idx < this.chunks.length) this.speak(); else this.finish(); };
      this.chunkStart = performance.now();
      setTimeout(() => { if (tok === this.token) speechSynthesis.speak(u); }, 60);
      clearInterval(this.tick); this.tick = setInterval(() => this.progress(), 400);
    },
    pause() { if (this.mode === 'file') { this.audio.pause(); this.setPlaying(false); return; } this.token++; speechSynthesis.cancel(); clearInterval(this.tick); this.setPlaying(false); $('#plStatus').textContent = t('player.pause'); },
    stop(silent) { this.token++; if (this.supported) speechSynthesis.cancel(); if (this.audio) { this.audio.pause(); try { this.audio.currentTime = 0; } catch { } } clearInterval(this.tick); this.idx = 0; this.setPlaying(false); if (!silent) { this.progress(); $('#plStatus').textContent = t('player.stop'); } },
    restart() { if (this.mode === 'file') { this.audio.currentTime = 0; this.audio.play(); this.setPlaying(true); return; } this.idx = 0; this.play(); },
    jump(d) {
      if (this.mode === 'file') { this.audio.currentTime = Math.max(0, this.audio.currentTime + d * 15); return; }
      this.idx = Math.max(0, Math.min(this.chunks.length - 1, this.idx + d)); if (this.playing) this.speak(); else this.progress();
    },
    seekFrac(f) {
      if (this.mode === 'file') { if (this.audio.duration) this.audio.currentTime = f * this.audio.duration; return; }
      const target = f * this.total; let i = 0; while (i < this.starts.length - 1 && this.starts[i + 1] <= target) i++; this.idx = i; if (this.playing) this.speak(); else this.progress();
    },
    setRate(r) { S.prefs.rate = r; persist(); if (this.mode === 'file' && this.audio) this.audio.playbackRate = r; else if (this.playing) this.speak(); this.progress(); },
    finish() { clearInterval(this.tick); this.setPlaying(false); this.idx = this.chunks.length; this.progress(); if (this.id) { S.listened.add(this.id); persist(); } $('#plStatus').textContent = '✓ ' + t('player.listened'); },
    progress() {
      let frac = 0, total = 0, el = 0;
      if (this.mode === 'file' && this.audio) { total = this.audio.duration || 0; el = this.audio.currentTime || 0; frac = total ? el / total : 0; }
      else if (this.chunks.length) {
        total = this.estTotal / (S.prefs.rate || 1);
        const base = this.idx >= this.chunks.length ? this.total : this.starts[this.idx];
        let within = 0; if (this.playing && this.idx < this.chunks.length) { const chLen = this.chunks[this.idx].length; const chDur = (chLen / this.total) * total; within = Math.min(chLen * 0.95, ((performance.now() - this.chunkStart) / 1000 / Math.max(chDur, .5)) * chLen); }
        frac = Math.min(1, (base + within) / this.total); el = frac * total;
      }
      $('#plFill').style.width = (frac * 100).toFixed(1) + '%'; const bar = $('#plBar'); bar.setAttribute('aria-valuenow', Math.round(frac * 100)); bar.setAttribute('aria-valuetext', fmtTime(el) + ' / ' + fmtTime(total));
      $('#plElapsed').textContent = fmtTime(el); $('#plTotal').textContent = (this.mode === 'tts' ? '≈ ' : '') + fmtTime(total);
      $('#plTotal').title = this.mode === 'tts' ? t('player.estimated') : '';
      if (frac > 0.85 && this.id && !S.listened.has(this.id)) { S.listened.add(this.id); persist(); }
    },
    setPlaying(on) {
      this.playing = on; $('#player').classList.toggle('playing', on);
      $('#plPlayIcon').innerHTML = on ? ICONS.pause : ICONS.play; $('#plPlay').setAttribute('aria-label', on ? t('player.pause') : (this.idx > 0 && this.idx < this.chunks.length ? t('player.resume') : t('player.play')));
      $('#plPlay').title = $('#plPlay').getAttribute('aria-label');
      if (on) $('#plStatus').textContent = '';
    },
    close() { this.stop(true); $('#player').classList.remove('show'); this.id = null; }
  };

  // ---------- pantalla de bienvenida ----------
  function showWelcome() {
    const root = $('#welcomeRoot');
    const sel = S.lang || (LANGS.find((l) => (navigator.language || 'es').toLowerCase().startsWith(l.code)) || LANGS[0]).code;
    root.innerHTML = `<div class="welcome" role="dialog" aria-modal="true" aria-labelledby="wTitle">
      <div class="sky">${sceneSVG()}</div>
      <div class="inner">
        <h1 id="wTitle" class="sr-only">${esc(t('app.name'))} – ${esc(t('app.descriptor'))}</h1>
        <img class="logo" src="assets/logos/historias-de-la-pampa-640.webp" alt="${esc(t('app.name'))}. ${esc(t('app.descriptor'))}. ${esc(t('app.slogan'))}" width="640" height="455">
        <p class="intro"><strong>${esc(t('app.slogan'))}</strong><br>${esc(t('welcome.intro'))}</p>
        <div role="group" aria-label="${esc(t('welcome.choose'))}"><p style="margin:.2em 0 .6em;font-weight:700">${esc(t('welcome.choose'))}</p><div class="langs">${LANGS.map((l) => `<button lang="${l.tag}" data-wlang="${l.code}" aria-pressed="${l.code === sel}"><span aria-hidden="true">${l.flag}</span>${l.label}</button>`).join('')}</div></div>
        <button class="btn start" id="wStart">${esc(t('welcome.start'))}</button>
        <div class="pw"><span class="pwbadge"><img src="assets/logos/phaxsi-warmi-600.webp" alt="Phaxsi Warmi" width="77" height="34"></span><span>${esc(t('welcome.credit'))}</span></div>
      </div></div>`;
    $$('[data-wlang]', root).forEach((b) => b.onclick = async () => { await setLang(b.dataset.wlang, false); showWelcome(); $(`[data-wlang="${b.dataset.wlang}"]`).focus(); });
    $('#wStart').onclick = async () => { if (!S.lang) await setLang(sel, false); store.set('welcomed', true); root.innerHTML = ''; route(); $('#main').focus(); };
    setTimeout(() => { const b = $('#wStart'); b && b.focus({ preventScroll: true }); }, 50);
  }

  // ---------- eventos globales ----------
  function share(id) {
    const url = location.href.split('#')[0] + '#/lugar/' + id; const title = name(id);
    if (navigator.share) navigator.share({ title, text: title + ' – Historias de la Pampa', url }).catch(() => { });
    else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast(t('place.shared')), () => prompt('URL', url));
    else prompt('URL', url);
  }
  function bind() {
    window.addEventListener('hashchange', route);
    document.addEventListener('click', async (e) => {
      const el = e.target.closest('button, a'); if (!el) return;
      const d = el.dataset;
      if (el.hasAttribute('data-close')) { if (el.closest('#lightbox')) { LB.close(); return; } closeDrawers(); return; }
      if (d.gal) { placeGallery(d.gal, +d.gi || 0); return; }
      if (el.classList.contains('lbnav')) { LB.go(+d.dir); return; }
      if (d.galfilter) { store.set('galFilter', d.galfilter); $$('[data-galfilter]').forEach((b) => b.setAttribute('aria-pressed', b === el)); const g = $('#photoGal'); if (g) g.dataset.filter = d.galfilter; return; }
      if (d.listen) { Player.load(d.listen); Player.play(); return; }
      if (d.listenRoute) { const r = S.routes.find((x) => x.id === d.listenRoute); if (r) { Player.load(r.places[0]); Player.play(); } return; }
      if (d.fav) { S.favs.has(d.fav) ? S.favs.delete(d.fav) : S.favs.add(d.fav); persist(); route(); return; }
      if (d.visited) { S.visited.has(d.visited) ? S.visited.delete(d.visited) : S.visited.add(d.visited); persist(); route(); return; }
      if (d.share) { share(d.share); return; }
      if (d.saveroute) { S.savedRoutes.has(d.saveroute) ? S.savedRoutes.delete(d.saveroute) : S.savedRoutes.add(d.saveroute); persist(); route(); return; }
      if (d.dlroute) { const r = S.routes.find((x) => x.id === d.dlroute); toast(t('dl.progress')); await runDownload(buildSelection({ langs: [S.lang], places: r.places, photos: true })); toast(t('dl.done')); return; }
      if (d.loco) { store.set('locoFilter', d.loco); route(); return; }
      if (d.setlang) { await setLang(d.setlang); return; }
      if (d.theme && el.closest('.seg')) { S.prefs.theme = d.theme; persist(); applyPrefs(); route(); return; }
      if (d.scale) { S.prefs.scale = +d.scale; persist(); applyPrefs(); route(); return; }
      if (d.install !== undefined && S.deferredInstall) { S.deferredInstall.prompt(); S.deferredInstall = null; return; }
      if (d.zoom) { LB.open([{ src: d.zoom, alt: d.cap, cap: d.cap }], 0); return; }
      if (d.filterClear !== undefined) { store.set('filters', []); route(); return; }
      if (el.id === 'locateBtn') { locate(); return; }
      if (el.id === 'resetAll') { if (confirm(t('settings.reset.confirm'))) { Object.keys(localStorage).filter((k) => k.startsWith('hdlp.')).forEach((k) => localStorage.removeItem(k)); location.reload(); } return; }
    });
    document.addEventListener('change', (e) => {
      const el = e.target;
      if (el.dataset.filter) { store.set('filters', $$('[data-filter]').filter((x) => x.checked).map((x) => x.dataset.filter)); route(); }
      if (el.id === 'optContrast') { S.prefs.contrast = el.checked; persist(); applyPrefs(); }
      if (el.id === 'optMotion') { S.prefs.motion = el.checked; persist(); applyPrefs(); }
      if (el.id === 'optRate') { Player.setRate(+el.value); }
      if (el.id === 'optVoice') { S.prefs.voices[S.lang] = el.value; persist(); }
    });
    document.addEventListener('input', (e) => {
      const r = e.target.closest('[data-compare] input'); if (r) { const box = r.closest('[data-compare]'); $('.after', box).style.clipPath = `inset(0 0 0 ${r.value}%)`; $('.handle', box).style.left = r.value + '%'; }
    });
    $('#lightbox img').onclick = (e) => e.target.classList.toggle('zoomed');
    $('#menuBtn').onclick = () => openDrawer('#drawer');
    $('#langBtn').onclick = () => { $('#langList').innerHTML = `<h2>${esc(t('settings.language'))}</h2><div class="seg" style="flex-direction:column;display:flex">${LANGS.map((l) => `<button data-setlang="${l.code}" data-close aria-pressed="${l.code === S.lang}" lang="${l.tag}" style="min-height:54px">${l.flag} ${l.label}</button>`).join('')}</div>`; openDrawer('#langDialog'); };
    $('#langList').addEventListener('click', async (e) => { const b = e.target.closest('[data-setlang]'); if (b) { e.stopPropagation(); closeDrawers(); await setLang(b.dataset.setlang); } });
    document.addEventListener('keydown', (e) => {
      const lbOpen = $('#lightbox').classList.contains('open');
      if (e.key === 'Escape') { if (lbOpen) LB.close(); else closeDrawers(); }
      if (lbOpen && e.key === 'ArrowRight') LB.go(1);
      if (lbOpen && e.key === 'ArrowLeft') LB.go(-1);
    });
    // deslizar con el dedo en el visor
    (() => { const lb = $('#lightbox'); let x0 = null, y0 = null;
      lb.addEventListener('touchstart', (e) => { if (e.touches.length === 1) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
      lb.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) LB.go(dx < 0 ? 1 : -1); x0 = null; }, { passive: true });
      lb.addEventListener('click', (e) => { if (e.target === lb) LB.close(); }); })();
    // reproductor
    $('#plPlay').onclick = () => Player.toggle(); $('#plStop').onclick = () => Player.stop(); $('#plRestart').onclick = () => Player.restart();
    $('#plBack').onclick = () => Player.jump(-1); $('#plFwd').onclick = () => Player.jump(1); $('#plClose').onclick = () => Player.close();
    $('#plSpeed').onchange = (e) => Player.setRate(+e.target.value);
    const bar = $('#plBar'); bar.onclick = (e) => { const r = bar.getBoundingClientRect(); Player.seekFrac((e.clientX - r.left) / r.width); };
    bar.onkeydown = (e) => { if (e.key === 'ArrowRight') Player.jump(1); if (e.key === 'ArrowLeft') Player.jump(-1); };
    if (Player.supported) speechSynthesis.onvoiceschanged = () => { if (Player.id && Player.mode === 'tts' && !Player.playing) Player.load(Player.id); if ((location.hash || '').startsWith('#/configuracion')) route(); };
    // conexión
    window.addEventListener('online', () => toast(t('toast.online'))); window.addEventListener('offline', () => toast(t('toast.offline')));
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.deferredInstall = e; });
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyPrefs);
  }

  function registerSW() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    navigator.serviceWorker.register('sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast(t('toast.update'), 8000); }); });
    }).catch((e) => console.warn('SW', e));
  }

  // ---------- inicio ----------
  async function init() {
    applyPrefs(); bind();
    try {
      const [pl, rt, src, gal] = await Promise.all([getJSON('data/places.json'), getJSON('data/routes.json'), getJSON('data/sources.json'), getJSON('data/gallery.json')]);
      S.places = pl.places; S.updated = pl.updated; S.places.forEach((p) => S.byId[p.id] = p);
      S.routes = rt.routes; S.sources = src.sources; S.sourcesConsulted = src.consulted; S.gallery = gal;
      const guess = (LANGS.find((l) => (navigator.language || 'es').toLowerCase().startsWith(l.code)) || LANGS[0]).code;
      await setLang(S.lang || guess, false);
    } catch (e) {
      console.error(e);
      $('#main').innerHTML = '<p class="notice warn">No fue posible cargar los contenidos. Si abriste el archivo directamente, usa un servidor local (ver INSTRUCCIONES.html).<br>Could not load content. Please use a local web server (see INSTRUCCIONES.html).</p>';
      return;
    }
    if (!store.get('welcomed', false)) showWelcome();
    route(); registerSW();
    const checkPhotos = async () => { const had = Photos.count(); const changed = await Photos.refresh(false); if (changed === true && (had || Photos.count()) && !DL.running) { toast(t('photos.found')); const pos = window.scrollY; route(); window.scrollTo(0, pos); } };
    checkPhotos(); window.addEventListener('online', checkPhotos); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkPhotos(); });
    if (!navigator.onLine) toast(t('toast.offline'));
  }
  window.HDLP = { S, Player, route, setLang, Photos, LB };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();
