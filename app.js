/* Historias de la Pampa 2.0 – aplicación principal
   Una iniciativa de Phaxsi Warmi. Sin dependencias externas salvo Leaflet (mapas).
   Contenidos: /data (estructura, configuración) e /i18n (textos por idioma).
   Todo se administra desde admin.html sin tocar este código. */
(() => {
  'use strict';

  const VERSION = '2.2.0';
  // Sitio oficial (dominio propio en GitHub Pages). Dirección pública permanente de la plataforma.
  const SITE = { url: 'https://historiasdelapampa.cl', domains: ['historiasdelapampa.cl', 'www.historiasdelapampa.cl'], owner: 'millaraytb-lgtm', repo: 'historias-de-la-pampa' };
  const LANGS = [
    { code: 'es', tag: 'es-CL', flag: '🇨🇱', label: 'Español' },
    { code: 'en', tag: 'en-GB', flag: '🇬🇧', label: 'English' },
    { code: 'pt', tag: 'pt-BR', flag: '🇧🇷', label: 'Português' },
    { code: 'fr', tag: 'fr-FR', flag: '🇫🇷', label: 'Français' }
  ];
  const DEFAULT_CATS = [
    { id: 'ferroviario', color: '#25211D', illus: 'rail', main: true }, { id: 'salitrero', color: '#733F30', illus: 'nitrate', main: true },
    { id: 'minero', color: '#9A5432', illus: 'mine', main: true }, { id: 'localidad', color: '#D4B48C', illus: 'town', main: true },
    { id: 'memoria', color: '#5E554C', illus: 'memory', main: false }
  ];
  const ACCESS_ICON = { green: '🟢', yellow: '🟡', red: '🔴', grey: '⚪' };
  const REFS = [['Baquedano', { lat: -23.333, lng: -69.85 }], ['Sierra Gorda', { lat: -22.9, lng: -69.317 }], ['Antofagasta', { lat: -23.65, lng: -70.4 }]];
  const A11Y_ICON = { verified: '♿✓', partial: '♿±', none: '♿✕', unverified: '♿?' };

  // ---------- almacenamiento local seguro ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem('hdlp.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('hdlp.' + k, JSON.stringify(v)); } catch { /* almacenamiento no disponible */ } },
    del(k) { try { localStorage.removeItem('hdlp.' + k); } catch { } }
  };
  const session = {
    get(k, d) { try { const v = sessionStorage.getItem('hdlp.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { sessionStorage.setItem('hdlp.' + k, JSON.stringify(v)); } catch { } }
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
    places: [], byId: {}, routes: [], sources: {}, gallery: { items: [], slots: [] }, updated: '', cats: DEFAULT_CATS,
    config: { gps: { radius: 300, radiusGeneral: 2000, maxAccuracy: 150, nearbyKm: 15 }, memorias: {}, cover: {} },
    passport: { stamps: {}, points: [] }, memorias: { items: [] }, documents: { items: [] }, activities: { auto: true, questions: [] },
    favs: new Set(store.get('favs', [])), visited: new Set(store.get('visited', [])), listened: new Set(store.get('listened', [])), savedRoutes: new Set(store.get('routes', [])),
    stamps: store.get('stamps', {}),
    prefs: Object.assign({ theme: 'auto', contrast: false, motion: false, scale: 1, rate: 1, voices: {} }, store.get('prefs', {})),
    deferredInstall: null, map: null, near: null
  };
  const persist = () => { store.set('favs', [...S.favs]); store.set('visited', [...S.visited]); store.set('listened', [...S.listened]); store.set('routes', [...S.savedRoutes]); store.set('prefs', S.prefs); store.set('stamps', S.stamps); };

  // ---------- utilidades ----------
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const langInfo = () => LANGS.find((l) => l.code === S.lang) || LANGS[0];
  const t = (k) => (k in S.ui ? S.ui[k] : (k in S.uiEs ? S.uiEs[k] : k));
  const tf = (k, vars) => Object.entries(vars).reduce((s, [a, b]) => s.split('{' + a + '}').join(b), t(k));
  const Lx = (obj) => (obj && typeof obj === 'object' ? (obj[S.lang] || obj.es || Object.values(obj).find(Boolean) || '') : (obj || ''));
  const fmtTime = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const fmtDate = (iso) => { try { return new Date(String(iso).length <= 10 ? iso + 'T12:00:00' : iso).toLocaleDateString(langInfo().tag, { year: 'numeric', month: 'long', day: 'numeric' }); } catch { return iso; } };
  const fmtShortDate = (ms) => { try { return new Date(ms).toLocaleDateString(langInfo().tag, { year: 'numeric', month: 'short', day: 'numeric' }); } catch { return ''; } };
  const fmtBytes = (b) => b > 1073741824 ? (b / 1073741824).toFixed(1).replace('.', ',') + ' GB' : b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const haversine = (a, b) => { const R = 6371, r = Math.PI / 180; const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r; const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
  const fmtKm = (k) => (k < 1 ? Math.round(k * 1000) + ' m' : (k < 10 ? k.toFixed(1).replace('.', ',') : Math.round(k)) + ' ' + t('common.km'));
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  async function getJSON(url) { const r = await fetch(url, { cache: 'no-cache' }).catch(() => fetch(url)); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }
  const optJSON = (url, d) => getJSON(url).catch(() => d);

  function toast(msg, ms = 3800) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('show'), ms); }

  const ICONS = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    train: '<rect x="5" y="3" width="14" height="13" rx="3"/><path d="M5 10h14M8 20l-2 2M16 20l2 2M9 16h.01M15 16h.01"/>',
    factory: '<path d="M3 21V10l6 4V10l6 4V5h4v16z"/><path d="M3 21h18"/>',
    pick: '<path d="M14 4c3 0 6 2 7 5-3-1-7-1-10 1"/><path d="M13 7 3 21"/>',
    house: '<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-7h6v7"/>',
    map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h8a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h8"/>',
    headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><path d="M4 15h3v5H5a1 1 0 0 1-1-1zM20 15h-3v5h2a1 1 0 0 0 1-1z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
    share: '<path d="M12 15V4M8 8l4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    play: '<path d="M7 4v16l13-8z" fill="currentColor"/>',
    pause: '<path d="M7 4h4v16H7zM13 4h4v16h-4z" fill="currentColor"/>',
    pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    print: '<path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M6 14h12v7H6z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    stamp: '<path d="M5 21h14M6 17h12v-3a2 2 0 0 0-2-2h-2V9a2 2 0 1 0-4 0v3H8a2 2 0 0 0-2 2z"/>',
    camera: '<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="4"/><path d="M8 6l1.5-2h5L16 6"/>',
    archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11h14V8M10 12h4"/>',
    game: '<rect x="3" y="7" width="18" height="11" rx="4"/><path d="M8 11v3M6.5 12.5h3M15 12h.01M17.5 13.5h.01"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    locate: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    quote: '<path d="M5 17V12a5 5 0 0 1 5-5M14 17v-5a5 5 0 0 1 5-5"/><path d="M5 12h4v5H5zM14 12h4v5h-4z"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    shield: '<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/><path d="m9 12 2 2 4-4"/>'
  };
  const icon = (n) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  // Navegación: menú completo, menú superior (computador) y barra inferior (móvil)
  const NAV = [
    ['home', '#/', 'home'], ['explore', '#/explorar', 'compass'], ['map', '#/mapa', 'map'], ['routes', '#/rutas', 'route'],
    ['audio', '#/audioguias', 'headphones'], ['passport', '#/pasaporte', 'stamp'], ['memories', '#/memorias', 'camera'], ['activities', '#/actividades', 'game'],
    ['gallery', '#/galeria', 'image'], ['favorites', '#/favoritos', 'heart'], ['offline', '#/descargas', 'download'], ['visitors', '#/visitantes', 'info'],
    ['sources', '#/fuentes', 'book'], ['about', '#/acerca', 'star'], ['settings', '#/configuracion', 'gear'], ['me', '#/mi-espacio', 'user']
  ];
  const TOP = ['explore', 'map', 'routes', 'audio', 'passport', 'memories', 'visitors'];
  const BOTTOM = ['home', 'explore', 'map', 'favorites', 'me'];

  // ---------- datos ----------
  const P = (id) => S.byId[id];
  const C = (id) => (S.content.places && S.content.places[id]) || (S.contentEs.places && S.contentEs.places[id]) || {};
  const name = (id) => C(id).name || id;
  const effCat = (p) => (p.cat === 'memoria' && p.parent && P(p.parent) ? effCat(P(p.parent)) : p.cat);
  const catInfo = (id) => S.cats.find((c) => c.id === id) || { id, color: '#733F30', illus: 'town', main: true };
  const mainCats = () => S.cats.filter((c) => c.main !== false).map((c) => c.id);
  const catColor = (id) => catInfo(id).color || '#733F30';
  const isLight = (hex) => { const h = String(hex || '').replace('#', ''); if (h.length < 6) return false; const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); return (r * 299 + g * 587 + b * 114) / 1000 > 150; };
  const catLabel = (id) => t('cat.' + id);
  const sharedSec = (k) => (S.content.shared && S.content.shared[k]) || (S.contentEs.shared && S.contentEs.shared[k]);
  // coordenadas efectivas: las del lugar o las de su lugar contenedor
  const effCoords = (p) => (p && p.coords && p.coords.lat != null ? p.coords : (p && p.parent && P(p.parent) ? effCoords(P(p.parent)) : null));

  async function loadLang(code) {
    const [ui, content, narr] = await Promise.all([getJSON(`i18n/ui/${code}.json`), getJSON(`i18n/content/${code}.json`), getJSON(`i18n/narration/${code}.json`).catch(() => ({}))]);
    S.ui = ui; S.content = content; S.narr = narr;
    if (!S.narrEs.__loaded) { S.narrEs = code === 'es' ? narr : await getJSON('i18n/narration/es.json').catch(() => ({})); S.narrEs.__loaded = true; }
    if (!S.uiEs['app.name']) { S.uiEs = code === 'es' ? ui : await getJSON('i18n/ui/es.json'); }
    if (!S.contentEs.places) { S.contentEs = code === 'es' ? content : await getJSON('i18n/content/es.json'); }
  }

  async function setLang(code, rerender = true) {
    if (!LANGS.some((l) => l.code === code)) code = 'es';
    S.lang = code; store.set('lang', code);
    try { await loadLang(code); } catch (e) { console.warn(e); if (code !== 'es') { return setLang('es', rerender); } }
    document.documentElement.lang = langInfo().tag;
    $('#langCode').textContent = code.toUpperCase();
    applyStaticI18n(); renderNav();
    Player.onLang();
    if (rerender) route();
  }

  function applyStaticI18n() {
    $$('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
    $$('[data-i18n-aria]').forEach((e) => e.setAttribute('aria-label', t(e.dataset.i18nAria)));
    const pl = { plRestart: 'player.restart', plBack: 'player.back', plFwd: 'player.forward', plClose: 'player.close', plClose2: 'player.close', plExpand: 'player.expand', plCollapse: 'player.collapse', plPlay2: 'player.play' };
    for (const [id, k] of Object.entries(pl)) { const el = document.getElementById(id); if (el) { el.setAttribute('aria-label', t(k)); el.title = t(k); } }
    $('#plSpeed').title = t('player.speed'); $('label[for="plSpeed"]').textContent = t('player.speed');
    $('#player').setAttribute('aria-label', t('nav.audio'));
    $('#langDialog').setAttribute('aria-label', t('settings.language'));
  }

  // ---------- preferencias visuales ----------
  function applyPrefs() {
    const h = document.documentElement, p = S.prefs;
    const dark = p.theme === 'dark' || (p.theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    h.dataset.theme = dark ? 'dark' : 'light';
    h.dataset.contrast = p.contrast ? 'high' : 'normal';
    h.dataset.motion = p.motion ? 'reduce' : 'normal';
    h.style.setProperty('--scale', p.scale);
    $('meta[name="theme-color"]').content = dark ? '#1E1B18' : '#F5EFE4';
  }

  // ---------- navegación ----------
  const navItem = (k) => NAV.find((x) => x[0] === k);
  function renderNav() {
    const cur = location.hash || '#/';
    const item = ([k, href, ic]) => `<li><a href="${href}" ${isCurrent(href, cur) ? 'aria-current="page"' : ''}>${icon(ic)}<span>${esc(t('nav.' + k))}</span></a></li>`;
    const catsNav = mainCats().map((c) => `<li><a href="#/categoria/${c}" ${isCurrent('#/categoria/' + c, cur) ? 'aria-current="page"' : ''}><span class="li-icon" style="width:24px;height:24px;background:${catColor(c)}" aria-hidden="true"></span><span>${esc(catLabel(c))}</span></a></li>`).join('');
    $('#drawerNav').innerHTML = NAV.slice(0, 2).map(item).join('') + catsNav + NAV.slice(2).map(item).join('') + (Install.canShow() ? `<li class="drawinst">${Install.btn('btn')}</li>` : '');
    $('#drawerCredit').innerHTML = `<span class="pwbadge"><img src="assets/logos/phaxsi-warmi-600.webp" alt="Phaxsi Warmi" width="77" height="34"></span><p style="margin:.6em 0 0">${esc(t('about.initiative'))}</p>`;
    $('#topNav').innerHTML = TOP.map((k) => { const n = navItem(k); return `<a href="${n[1]}" ${isCurrent(n[1], cur) ? 'aria-current="page"' : ''}>${esc(t(k === 'visitors' ? 'nav.visit' : (SHORT.includes(k) ? 'nav.' + k + '.s' : 'nav.' + k)))}</a>`; }).join('');
    $('#bottomNav').innerHTML = BOTTOM.map((k) => { const n = navItem(k); return `<a href="${n[1]}" ${isCurrent(n[1], cur) ? 'aria-current="page"' : ''}>${icon(n[2])}<span>${esc(t(SHORT.includes(k) ? 'nav.' + k + '.s' : 'nav.' + k))}</span></a>`; }).join('');
  }
  const SHORT = ['explore', 'map', 'routes', 'offline', 'audio'];
  const isCurrent = (href, cur) => (href === '#/' ? cur === '#/' || cur === '' || cur === '#' : cur === href || (cur.startsWith(href + '/') && href !== '#/'));

  let lastFocus = null;
  function openDrawer(sel) { const d = $(sel); lastFocus = document.activeElement; d.classList.add('open'); const f = d.querySelector('[aria-pressed="true"],a,button,input,select'); f && f.focus(); }
  function closeDrawers() { const open = $$('.drawer.open'); open.forEach((d) => d.classList.remove('open')); if (open.length && lastFocus && lastFocus.focus) lastFocus.focus(); }
  function openLang() {
    $('#langList').innerHTML = `<h2 id="langTitle" style="font-size:1.5rem">${esc(t('settings.language'))}</h2><div class="langchoice">${LANGS.map((l) => `<button data-setlang="${l.code}" aria-pressed="${l.code === S.lang}" lang="${l.tag}"><span><span aria-hidden="true">${l.flag}</span> ${l.label}</span>${l.code === S.lang ? icon('check') : ''}</button>`).join('')}</div>`;
    openDrawer('#langDialog');
  }

  // ---------- componentes ----------
  const accessBadge = (lvl) => `<span class="badge ${lvl}" title="${esc(t('access.title'))}"><span aria-hidden="true">${ACCESS_ICON[lvl]}</span>${esc(t('access.' + lvl))}</span>`;
  const a11yColor = { verified: 'green', partial: 'yellow', none: 'red', unverified: 'grey' };
  const a11yBadge = (lvl) => `<span class="badge ${a11yColor[lvl]}"><span aria-hidden="true">${A11Y_ICON[lvl]}</span>${esc(t('a11y.' + lvl))}</span>`;
  const catChip = (c, cls = '') => `<span class="chip ${cls}">${cls ? '' : `<span aria-hidden="true" style="width:10px;height:10px;border-radius:50%;background:${catColor(c)}"></span>`}${esc(catLabel(c))}</span>`;
  const clip = (s, n) => (s && s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s || '');
  const shortName = (id) => { const n = name(id); return n.replace(/^(Oficina Salitrera|Edificio de la|Localidad de|Ex |Office |Station |Oficina )/i, '').trim() || n; };

  // Portada tipográfica para lugares sin fotografía (identificada como tal)
  function coverHTML(p, big = false) {
    const col = catColor(effCat(p));
    const mono = p.tech && p.tech.number ? p.tech.number : shortName(p.id);
    return `<div class="cover ${isLight(col) ? 'light' : ''}" style="--cat:${col}" role="img" aria-label="${esc(t('cover.typo'))}: ${esc(name(p.id))}"><span class="lbl">${esc(t('cover.typo'))}</span><span class="mono" ${big ? '' : 'style="font-size:clamp(1.4rem,5vw,2rem)"'}>${esc(mono)}</span></div>`;
  }
  const thumbImg = (p, extra = '') => {
    const src = Photos.main(p.id) || p.photo;
    return src ? `<img src="${esc(src)}" alt="${esc(t('photo.alt').replace('{name}', name(p.id)))}" loading="lazy" decoding="async" ${extra} onerror="HDLPimgErr(this,'${p.id}')">` : coverHTML(p);
  };
  window.HDLPimgErr = (img, id) => { const p = P(id); if (!p) return; const d = document.createElement('div'); d.innerHTML = coverHTML(p); img.replaceWith(d.firstElementChild); };
  const hasPhoto = (p) => !!(Photos.main(p.id) || p.photo);

  function card(p) {
    const c = C(p.id), cat = effCat(p);
    const n = Photos.list(p.id).length;
    return `<a class="card" href="#/lugar/${p.id}">
      <div class="thumb">${thumbImg(p)}<span class="catlabel">${catChip(cat, 'onphoto')}</span>${n ? `<span class="photo-tag" aria-label="${n} ${esc(t('photo.count'))}">${icon('camera')} ${n}</span>` : ''}</div>
      <div class="body"><h3>${esc(c.name || p.id)}</h3>${c.intro ? `<p>${esc(clip(c.intro, 110))}</p>` : ''}
      <div class="meta">${accessBadge(p.access)}${S.favs.has(p.id) ? `<span class="chip">♥</span>` : ''}${S.stamps[p.id] ? `<span class="chip">${icon('stamp')}${esc(t('pp.stamped'))}</span>` : ''}${p.stub ? `<span class="chip">${esc(t('status.pendiente'))}</span>` : ''}</div></div></a>`;
  }
  function feature(p) {
    const c = C(p.id);
    return `<a class="feature" href="#/lugar/${p.id}">${hasPhoto(p) ? thumbImg(p) : coverHTML(p, true).replace('class="cover', 'class="cover')}
      <span class="catlabel">${catChip(effCat(p), 'onphoto')}</span>
      <span class="txt"><h3>${esc(c.name || p.id)}</h3><small>${esc(t('access.' + p.access))} · ${esc(t('audio.short'))} ≈ ${estMinutes(p.id)} ${esc(t('audio.minutes'))}</small></span></a>`;
  }

  function footer() {
    return `<footer class="footer full"><div class="in">
      <div class="who"><span class="pwbadge"><img src="assets/logos/phaxsi-warmi-600.webp" alt="Phaxsi Warmi" width="90" height="40"></span>
      <div><strong>${esc(t('about.initiative'))}</strong><br>${esc(t('about.direction'))}</div></div>
      <nav aria-label="${esc(t('footer.nav'))}"><a href="#/acerca">${esc(t('nav.about'))}</a><a href="#/fuentes">${esc(t('nav.sources'))}</a><a href="#/visitantes">${esc(t('nav.visitors'))}</a><a href="#/configuracion">${esc(t('nav.settings'))}</a></nav>
      <div><small>${esc(t('footer.free'))}</small><small>${esc(t('visit.disclaimer'))}</small><small>v${VERSION}</small></div></div></footer>`;
  }
  const railSep = () => `<svg class="rail-sep" viewBox="0 0 600 18" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="9" x2="600" y2="9" stroke="#D4B48C" stroke-width="14" stroke-dasharray="3 13"/><line x1="0" y1="4" x2="600" y2="4" stroke="currentColor" stroke-width="1.2"/><line x1="0" y1="14" x2="600" y2="14" stroke="currentColor" stroke-width="1.2"/></svg>`;
  function sceneSVG() { return $('#sceneTpl').innerHTML; }

  // ---------- fotografías y audios (detección automática) ----------
  // Fotos: assets/photos/<id-del-lugar>/ (principal.jpg, foto-01.jpg…). Portada: assets/photos/_portada/.
  // Audios profesionales: assets/audio/<id-del-lugar>/<idioma>.mp3 (es.mp3, en.mp3, pt.mp3, fr.mp3).
  // En GitHub Pages se detectan con UNA consulta pública a la API de GitHub (árbol del repositorio), sin claves.
  const IMG_RE = /\.(jpe?g|png|webp)$/i;
  const AUDIO_RE = /^(es|en|pt|fr)\.mp3$/i;
  const TIMING_RE = /^(es|en|pt|fr)\.json$/i; // tiempos de cada párrafo, creados por el generador de audioguías
  const Photos = {
    m: store.get('photos', null), // { checked, source, branch, files: {id:[{name,sha,size}]}, credits: {id:sha}, audio: {id:{lang:{sha,size}}} }
    credits: {},
    busy: null,
    repo() {
      const h = location.hostname.toLowerCase();
      if (SITE.domains.includes(h)) return { owner: SITE.owner, repo: SITE.repo }; // dominio oficial
      if (!/\.github\.io$/i.test(h)) return null;
      const owner = h.replace(/\.github\.io$/i, '');
      const seg = location.pathname.split('/').filter(Boolean)[0];
      return { owner, repo: seg && !/\.html?$/i.test(seg) ? seg : h };
    },
    sig(m) { return m ? JSON.stringify(m.files) + JSON.stringify(m.credits) + JSON.stringify(m.audio || {}) : ''; },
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
        catch (e) { console.warn('medios', e); }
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
      const files = {}, credits = {}, audio = {};
      tree.forEach((e) => {
        if (e.type !== 'blob') return;
        const parts = e.path.split('/'); if (parts.length !== 4) return;
        if (e.path.startsWith('assets/photos/')) {
          const id = parts[2], fname = parts[3];
          if (IMG_RE.test(fname)) (files[id] = files[id] || []).push({ name: fname, sha: e.sha.slice(0, 10), size: e.size || 0 });
          else if (fname.toLowerCase() === 'creditos.txt') credits[id] = e.sha.slice(0, 10);
        } else if (e.path.startsWith('assets/audio/') && AUDIO_RE.test(parts[3])) {
          const id = parts[2], lang = parts[3].slice(0, 2).toLowerCase();
          (audio[id] = audio[id] || {})[lang] = { sha: e.sha.slice(0, 10), size: e.size || 0 };
        }
      });
      tree.forEach((e) => { // tiempos de los párrafos (solo si existe el MP3 del mismo idioma)
        const parts = e.path.split('/');
        if (e.type === 'blob' && parts.length === 4 && e.path.startsWith('assets/audio/') && TIMING_RE.test(parts[3])) { const a = audio[parts[2]] && audio[parts[2]][parts[3].slice(0, 2).toLowerCase()]; if (a) a.t = e.sha.slice(0, 10); }
      });
      return { source: 'github', branch, files: this.sortAll(files), credits, audio };
    },
    async listDirs(base) {
      const top = await fetch(base, { cache: 'no-store' }).catch(() => null);
      if (!top || !top.ok || !/text\/html/.test(top.headers.get('content-type') || '')) return null;
      const html = await top.text();
      return [...html.matchAll(/href="([a-z0-9_-]+)\/"/gi)].map((m) => m[1]).filter((d) => P(d) || d === '_portada');
    },
    async listFiles(dir) {
      const r = await fetch(dir, { cache: 'no-store' }).catch(() => null); if (!r || !r.ok) return [];
      const h = await r.text();
      return [...h.matchAll(/href="([^"?#\/]+)"/gi)].map((m) => decodeURIComponent(m[1]));
    },
    async headVersion(url) { const h = await fetch(url, { method: 'HEAD', cache: 'no-store' }).catch(() => null); if (h && h.ok) { const size = +h.headers.get('content-length') || 0; return { size, sha: (Date.parse(h.headers.get('last-modified') || '') / 1000 || 0).toString(36) + size.toString(36) }; } return { size: 0, sha: '' }; },
    async fromListing() {
      // Solo para pruebas locales (servidores que muestran el contenido de las carpetas).
      const dirs = await this.listDirs('assets/photos/'); if (!dirs) return null;
      const files = {}, credits = {}, audio = {};
      await Promise.all(dirs.map(async (id) => {
        (await this.listFiles(`assets/photos/${id}/`)).forEach((f) => {
          if (IMG_RE.test(f)) (files[id] = files[id] || []).push({ name: f, sha: '', size: 0 });
          else if (f.toLowerCase() === 'creditos.txt') credits[id] = 'local';
        });
      }));
      const adirs = (await this.listDirs('assets/audio/')) || [];
      await Promise.all(adirs.map(async (id) => { const fs = await this.listFiles(`assets/audio/${id}/`); fs.filter((f) => AUDIO_RE.test(f)).forEach((f) => { const l = f.slice(0, 2).toLowerCase(); (audio[id] = audio[id] || {})[l] = { sha: '', size: 0, name: f }; if (fs.includes(l + '.json')) audio[id][l].t = 'local'; }); }));
      await Promise.all(Object.entries(files).flatMap(([id, arr]) => arr.map(async (f) => Object.assign(f, await this.headVersion(`assets/photos/${id}/${encodeURIComponent(f.name)}`)))));
      await Promise.all(Object.entries(audio).flatMap(([id, o]) => Object.entries(o).map(async ([l, f]) => Object.assign(f, await this.headVersion(`assets/audio/${id}/${f.name || l + '.mp3'}`)))));
      return { source: 'listing', files: this.sortAll(files), credits, audio };
    },
    sortAll(files) {
      const rank = (n) => (/^principal\./i.test(n) ? '0' : '1') + n.toLowerCase();
      Object.values(files).forEach((arr) => arr.sort((a, b) => rank(a.name).localeCompare(rank(b.name), 'es', { numeric: true })));
      return files;
    },
    url(id, f) { return `assets/photos/${id}/${encodeURIComponent(f.name)}${f.sha ? '?v=' + f.sha : ''}`; },
    list(id) { return ((this.m && this.m.files && this.m.files[id]) || []).map((f) => ({ ...f, src: this.url(id, f) })); },
    main(id) { const l = this.list(id); return l.length ? l[0].src : null; },
    audioURL(id, lang) { const a = this.m && this.m.audio && this.m.audio[id] && this.m.audio[id][lang]; return a ? `assets/audio/${id}/${a.name || lang + '.mp3'}${a.sha ? '?v=' + a.sha : ''}` : null; },
    timingURL(id, lang) { const a = this.m && this.m.audio && this.m.audio[id] && this.m.audio[id][lang]; return a && a.t ? `assets/audio/${id}/${lang}.json${a.t !== 'local' ? '?v=' + a.t : (a.sha ? '?v=' + a.sha : '')}` : null; },
    audioLangs(id) { return Object.keys((this.m && this.m.audio && this.m.audio[id]) || {}); },
    audioCount() { return this.m && this.m.audio ? Object.values(this.m.audio).reduce((n, o) => n + Object.keys(o).length, 0) : 0; },
    creditsURL(id) { const s = this.m && this.m.credits && this.m.credits[id]; return s ? `assets/photos/${id}/creditos.txt${s !== 'local' ? '?v=' + s : ''}` : null; },
    async loadCredits(id) {
      const u = this.creditsURL(id); if (!u) return {};
      if (this.credits[u]) return this.credits[u];
      try { const r = await fetch(u); if (!r.ok) return {}; this.credits[u] = parseCredits(await r.text()); } catch { return {}; }
      return this.credits[u];
    },
    bytes(ids) { let n = 0; ids.forEach((id) => this.list(id).forEach((f) => n += f.size || 250000)); return n; },
    count() { return this.m && this.m.files ? Object.entries(this.m.files).filter(([id]) => id !== '_portada').reduce((n, [, a]) => n + a.length, 0) : 0; }
  };
  // URL del audio profesional de un lugar en un idioma (detectado o declarado en places.json)
  const audioFile = (p, lang) => Photos.audioURL(p.id, lang) || (p.audio && p.audio[lang]) || null;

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
        if (e.tagName === 'IMG') { e.alt = (c && c.desc) || (id === '_portada' ? Lx(S.config.cover && S.config.cover.alt) || t('home.cover.alt') : t('photo.alt').replace('{name}', name(id))); return; }
        const era = c && c.era ? `<span class="chip era ${c.era}">${esc(t('photo.' + c.era))}</span> ` : '';
        e.innerHTML = e.dataset.mode === 'credit' ? esc(creditText(c)) : `${era}${c && c.desc ? esc(c.desc) + '<br>' : ''}<small>${esc(creditText(c))}</small>`;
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

  // ---------- vistas ----------
  const views = {};

  function heroMedia() {
    const cov = Photos.list('_portada')[0];
    if (cov) return { html: `<img src="${esc(cov.src)}" alt="${esc(Lx(S.config.cover && S.config.cover.alt) || t('home.cover.alt'))}" data-photo="_portada|${esc(cov.name)}" fetchpriority="high" decoding="async" onerror="this.closest('.media').innerHTML=document.getElementById('sceneTpl').innerHTML">`, credit: `<span class="credit" data-photo="_portada|${esc(cov.name)}" data-mode="credit"></span>` };
    const fp = S.places.find((p) => p.featured && Photos.main(p.id));
    if (fp) { const f = Photos.list(fp.id)[0]; return { html: `<img src="${esc(f.src)}" alt="${esc(t('photo.alt').replace('{name}', name(fp.id)))}" data-photo="${fp.id}|${esc(f.name)}" fetchpriority="high" decoding="async">`, credit: `<span class="credit">${esc(name(fp.id))} · <span data-photo="${fp.id}|${esc(f.name)}" data-mode="credit"></span></span>` }; }
    return { html: sceneSVG(), credit: `<span class="credit">${esc(t('gallery.illustration'))}</span>` };
  }

  views.home = () => {
    const featured = S.places.filter((p) => p.featured).sort((a, b) => hasPhoto(b) - hasPhoto(a)).slice(0, Math.max(3, +(S.config.home && S.config.home.featured) || 5));
    const hm = heroMedia();
    const audioPicks = S.places.filter((p) => p.featured && (S.narr[p.id] || []).length).slice(0, 3);
    const stampsN = Object.keys(S.stamps).filter((id) => P(id)).length;
    return `
    <section class="hero full"><div class="media">${hm.html}</div>${hm.credit}
      <div class="content"><span class="eyebrow">${esc(t('home.eyebrow'))}</span><h1>${esc(t('home.title'))}</h1><p class="sub">${esc(t('home.sub'))}</p>
      <div class="actions"><a class="btn big" href="#/explorar">${esc(t('home.cta'))}${icon('arrow')}</a><a class="textlink" href="#/mapa">${esc(t('home.map'))}</a></div></div></section>
    <nav class="quick" aria-label="${esc(t('home.quick'))}">
      <a href="#/audioguias">${icon('headphones')}<span>${esc(t('nav.audio.s'))}<small>${esc(t('home.quick.audio'))}</small></span></a>
      <a href="#/rutas">${icon('route')}<span>${esc(t('nav.routes.s'))}<small>${S.routes.length} ${esc(t('home.quick.routes'))}</small></span></a>
      <a href="#/pasaporte">${icon('stamp')}<span>${esc(t('nav.passport'))}<small>${stampsN} / ${S.places.length}</small></span></a>
      <a href="#/descargas">${icon('download')}<span>${esc(t('nav.offline.s'))}<small>${esc(t('home.quick.offline'))}</small></span></a>
      <a href="#/explorar" class="q5">${icon('compass')}<span>${esc(t('nav.explore.s'))}<small>${S.places.length} ${esc(t('common.places'))}</small></span></a>
    </nav>
    <div id="nearSlot"></div>
    <div data-install-slot="home">${Install.cardHTML('home')}</div>
    <section class="section"><div class="section-head"><div><span class="eyebrow">${S.places.length} ${esc(t('home.places.count'))}</span><h2>${esc(t('home.featured2'))}</h2></div><a href="#/explorar">${esc(t('common.all'))} →</a></div>
      <div class="scroller editorial">${featured.map(feature).join('')}</div></section>
    ${railSep()}
    <section class="section"><div class="section-head"><div><span class="eyebrow">${S.routes.length} ${esc(t('home.quick.routes'))}</span><h2>${esc(t('home.routes'))}</h2></div><a href="#/rutas">${esc(t('common.all'))} →</a></div>
      <div class="scroller routes">${S.routes.slice(0, 3).map(routeCard).join('')}</div></section>
    <section class="band full"><div class="inner" style="display:grid;gap:28px;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));align-items:center">
      <div><span class="eyebrow">${esc(t('app.slogan'))}</span><h2>${esc(t('home.audio.title'))}</h2><p class="muted">${esc(t('home.audio.text'))}</p><a class="btn light" href="#/audioguias">${esc(t('home.audio.all'))}</a></div>
      <ol class="place-list plain" style="margin:0">${audioPicks.map((p, i) => `<li style="border-color:var(--band-line)"><span style="font-family:var(--font-serif);font-size:1.6rem;color:#D98A5F;width:36px">0${i + 1}</span><div style="flex:1;min-width:0"><a href="#/lugar/${p.id}" style="color:inherit;text-decoration:none"><strong style="font-family:var(--font-serif);font-size:1.2rem;font-weight:600">${esc(name(p.id))}</strong></a><br><small class="muted">${esc(catLabel(effCat(p)))} · ≈ ${estMinutes(p.id)} ${esc(t('audio.minutes'))}</small></div><button class="iconbtn play" style="background:#B56840;color:#fff;width:48px;height:48px" data-listen="${p.id}" aria-label="${esc(t('place.listen'))}: ${esc(name(p.id))}">${icon('play')}</button></li>`).join('')}</ol>
    </div></section>
    <section class="section"><div class="tiles compact">
      <a class="tile paper" href="#/pasaporte">${icon('stamp')}<div><h3>${esc(t('nav.passport'))}</h3><p>${esc(t('home.pp.text'))}</p><div class="progress" style="margin-top:12px" role="img" aria-label="${stampsN} / ${S.places.length}"><span style="width:${Math.round(stampsN / Math.max(1, S.places.length) * 100)}%"></span></div></div></a>
      <a class="tile dark" href="#/memorias">${icon('camera')}<div><h3>${esc(t('nav.memories'))}</h3><p>${esc(t('home.mem.text'))}</p></div></a>
      <a class="tile" href="#/actividades">${icon('game')}<div><h3>${esc(t('nav.activities'))}</h3><p>${esc(t('home.act.text'))}</p></div></a>
      <a class="tile" href="#/memorias/archivo">${icon('archive')}<div><h3>${esc(t('home.archive'))}</h3><p>${Object.keys(S.sources).length} ${esc(t('home.archive.text'))}</p></div></a>
    </div></section>
    <section class="cta"><div><h2>${esc(t('home.before'))}</h2><div class="legend" style="margin:8px 0 0">${['green', 'yellow', 'red', 'grey'].map(accessBadge).join('')}</div></div><a class="btn" href="#/visitantes">${esc(t('nav.visitors'))}</a></section>
    ${footer()}`;
  };

  const searchBar = (q = '') => `<form class="searchbar" role="search" onsubmit="event.preventDefault();location.hash='#/buscar/'+encodeURIComponent(this.q.value)">
    <label class="sr-only" for="q">${esc(t('search.label'))}</label><input id="q" name="q" type="search" value="${esc(q)}" placeholder="${esc(t('search.placeholder'))}" autocomplete="off">
    <button class="btn" type="submit" aria-label="${esc(t('search.label'))}"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></button></form>`;

  const FILTERS = [['public', 'filter.public'], ['wheelchair', 'filter.wheelchair'], ['partial', 'filter.partial'], ['elderly', 'filter.elderly'], ['free', 'filter.free'], ['parking', 'filter.parking'], ['accessibleToilet', 'filter.toilet'], ['lowDifficulty', 'filter.lowdiff']];
  function passFilters(p, active) {
    return active.every((f) => {
      if (f === 'partial') return p.a11y === 'partial';
      if (f === 'wheelchair') return p.a11y === 'verified' && p.filters && p.filters.wheelchair === true;
      return p.filters && p.filters[f] === true;
    });
  }
  function filterBox(active) {
    return `<details class="acc" ${active.length ? 'open' : ''} style="border-bottom:1px solid var(--line-2);margin-bottom:10px"><summary>${esc(t('filter.title'))}${active.length ? ` (${active.length})` : ''}</summary><div class="inner"><div class="filters">${FILTERS.map(([k, l]) => `<label><input type="checkbox" data-filter="${k}" ${active.includes(k) ? 'checked' : ''}>${esc(t(l))}</label>`).join('')}
      <button class="btn small ghost" data-filter-clear>${esc(t('filter.clear'))}</button></div></div></details>`;
  }

  views.explore = () => {
    const active = store.get('filters', []);
    const list = S.places.filter((p) => passFilters(p, active));
    return `<span class="eyebrow">${esc(t('home.eyebrow'))}</span><h1 tabindex="-1">${esc(t('explore.title'))}</h1><p class="lead">${S.places.length} ${esc(t('explore.count'))}.</p>${searchBar()}
    <div class="filters" role="navigation" aria-label="${esc(t('dl.categories'))}">${mainCats().map((c) => `<a class="chip" style="min-height:40px;padding:0 14px;text-decoration:none" href="#/categoria/${c}"><span aria-hidden="true" style="width:10px;height:10px;border-radius:50%;background:${catColor(c)}"></span>${esc(catLabel(c))}</a>`).join('')}</div>
    ${filterBox(active)}
    ${list.length ? mainCats().map((c) => { const ps = list.filter((p) => effCat(p) === c); return ps.length ? `<section class="section"><div class="section-head"><h2><a href="#/categoria/${c}" style="color:inherit;text-decoration:none">${esc(catLabel(c))}</a></h2><span class="muted">${ps.length} ${esc(t('common.places'))}</span></div><div class="grid">${ps.map(card).join('')}</div></section>` : ''; }).join('') : `<p class="notice">${esc(t('filter.empty'))}</p>`}
    ${footer()}`;
  };

  const CAT_NAV = { ferroviario: 'rail', salitrero: 'nitrate', minero: 'mining', localidad: 'towns' };
  views.category = (cat) => {
    const ps = S.places.filter((p) => effCat(p) === cat);
    if (!ps.length && !S.cats.some((c) => c.id === cat)) return views.notfound();
    const groups = [...new Set(ps.map((p) => p.group))];
    const locoFilter = store.get('locoFilter', 'all');
    return `<p><a href="#/explorar">← ${esc(t('nav.explore'))}</a></p><span class="eyebrow">${ps.length} ${esc(t('common.places'))}</span><h1 tabindex="-1">${esc(CAT_NAV[cat] ? t('nav.' + CAT_NAV[cat]) : catLabel(cat))}</h1><p class="lead">${esc(t('cat.' + cat + '.desc'))}</p>
    ${groups.map((g) => {
      let items = ps.filter((p) => p.group === g);
      let extra = '';
      if (g === 'locomotoras') {
        extra = `<div class="seg loco-filter" role="group" aria-label="${esc(t('group.locomotoras'))}">${['all', 'present', 'gone'].map((k) => `<button data-loco="${k}" aria-pressed="${locoFilter === k}">${esc(t('loco.filter.' + k))}</button>`).join('')}</div>`;
        if (locoFilter === 'present') items = items.filter((p) => p.status === 'present');
        if (locoFilter === 'gone') items = items.filter((p) => p.status !== 'present');
      }
      return `<section class="section"><h2>${esc(t('group.' + g) === 'group.' + g ? (g || '') : t('group.' + g))}</h2>${extra}<div class="grid">${items.map(card).join('')}</div></section>`;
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
  const audioSourceLabel = (p) => (audioFile(p, S.lang) ? t(Photos.timingURL(p.id, S.lang) ? 'audio.synth' : 'audio.pro') : t('audio.tts'));

  function factsDl(rows) { return `<dl class="facts">${rows.filter(([, v]) => v != null && v !== '').map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v == null || v === '' ? `<span class="unv">${esc(t('unverified'))}</span>` : v}</dd>`).join('')}</dl>`; }
  const acc = (title, inner, open = false, cls = '', id = '') => `<details class="acc ${cls}" ${open ? 'open' : ''} ${id ? `id="${id}"` : ''}><summary>${esc(title)}</summary><div class="inner">${inner}</div></details>`;

  views.place = (id) => {
    const p = P(id); if (!p) return views.notfound();
    const c = C(id), cat = effCat(p);
    const children = S.places.filter((x) => x.parent === id);
    const sources = (p.sources || []).map((k) => S.sources[k]).filter(Boolean);
    const v = c.visit || {};
    const plist = Photos.list(id);
    const hero = !plist.length && !p.photo ? `<div class="placehero">${coverHTML(p, true)}</div>`
      : plist.length ? `<div class="placehero"><button class="herobtn" data-gal="${id}" data-gi="0" aria-label="${esc(t('photo.open'))}: ${esc(name(id))}"><img src="${esc(plist[0].src)}" alt="${esc(t('photo.alt').replace('{name}', name(id)))}" data-photo="${id}|${esc(plist[0].name)}" width="800" height="600" onerror="HDLPimgErr(this,'${id}')"></button><span class="caption" data-photo="${id}|${esc(plist[0].name)}"></span>${plist.length > 1 ? `<span class="count">${plist.length} ${esc(t('photo.count'))}</span>` : ''}</div>`
        : `<div class="placehero"><img src="${esc(p.photo)}" alt="${esc(t('photo.alt').replace('{name}', name(id)))}"></div>`;
    const heritage = p.heritage && p.heritage.type ? `${esc(t('place.heritage.' + p.heritage.type))}${p.heritage.decree ? ' · ' + esc(p.heritage.decree) : ''}${p.heritage.date ? ' · ' + esc(fmtDate(p.heritage.date)) : ''}${p.heritage.pending ? ` <span class="unv">(${esc(t('place.heritage.pending'))})</span>` : ''}` : null;
    const statusTxt = p.status ? esc(t('status.' + p.status)) : null;

    let tech = '';
    if (p.tech) {
      const tc = p.tech;
      tech = acc(t('tech.title'), factsDl([
        [t('tech.number'), esc(tc.number)], [t('tech.class'), tc.class && esc(tc.class)], [t('tech.wheel'), tc.wheel && esc(tc.wheel)],
        [t('tech.maker'), tc.maker && esc(tc.maker)], [t('tech.country'), tc.country && esc(t('country.' + tc.country))], [t('tech.year'), tc.year],
        [t('tech.power'), tc.power && esc(t('tech.' + tc.power))], [t('tech.fuel'), tc.fuel && esc(/^[a-z]+$/.test(tc.fuel) ? t('tech.fuel.' + tc.fuel) : tc.fuel)], [t('tech.gauge'), tc.gauge && esc(tc.gauge)], [t('tech.dimensions'), tc.dimensions],
        [t('place.status'), statusTxt]
      ]), true);
    }
    const history = [...(p.shared || []).map(sharedSec).filter(Boolean), ...(c.sections || [])];
    const script = S.narr[id] || [];
    const historyHTML = history.length ? history.map((s) => `<h3>${esc(s.t)}</h3><p>${esc(s.b)}</p>`).join('') : (script.length ? script.map((b) => `<p>${esc(b)}</p>`).join('') : `<p class="unv">${esc(p.stub ? t('place.stub') : t('notavailable'))}</p>`);
    const sd = p.salitre;
    const salitre = sd ? acc(t('salitre.title'), factsDl([[t('salitre.owner'), sd.owner ? esc(sd.owner) : null], [t('salitre.built'), sd.built ? esc(sd.built) : null], [t('salitre.period'), sd.period ? esc(sd.period) : null], [t('salitre.prod'), sd.prod1918 === 0 ? esc(t('salitre.noprod')) : (sd.prod1918 ? esc(sd.prod1918.toLocaleString(langInfo().tag) + ' ' + t('salitre.tons')) : null)], [t('salitre.workers'), sd.workers ? esc(sd.workers[0].toLocaleString(langInfo().tag) + ' / ' + sd.workers[1].toLocaleString(langInfo().tag)) : null], ...(sd.crisis1921 ? [[t('salitre.crisis'), '✓']] : [])]) + `<p class="muted"><small>${esc(S.sources.albumdesierto_oficina ? S.sources.albumdesierto_oficina.author : '')}</small></p>`) : '';
    const photoHTML = acc(t('place.photos') + (plist.length ? ` (${plist.length})` : ''), plist.length ? `<div class="gal">${plist.map((f, k) => `<figure><button data-gal="${id}" data-gi="${k}" aria-label="${esc(t('photo.open'))} ${k + 1}"><img src="${esc(f.src)}" alt="${esc(t('photo.alt').replace('{name}', name(id)))}" data-photo="${id}|${esc(f.name)}" loading="lazy" decoding="async" onerror="HDLPimgErr(this,'${id}')"></button><figcaption data-photo="${id}|${esc(f.name)}"></figcaption></figure>`).join('')}</div>` : `<div class="slot">${esc(t('place.photos.slot'))}</div>`, plist.length > 0);
    const timeline = (c.timeline && c.timeline.length) ? acc(t('place.timeline'), `<ol class="timeline">${c.timeline.map((e) => `<li><span class="when">${esc(e.d)}</span>${esc(e.t)}</li>`).join('')}</ol>`, true) : '';
    const curios = (c.curiosities && c.curiosities.length) ? acc(t('place.curiosities2'), `<ul>${c.curiosities.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`) : '';
    const vrow = (k, val) => [t('visit.' + k), val ? esc(val) : null];
    const ec = effCoords(p);
    const visit = acc(t('place.visit'), `
      ${factsDl([[t('visit.official'), esc(c.name || id)], [t('place.category'), esc(catLabel(cat))], vrow('access', v.access), vrow('how', v.how), [t('place.location'), p.coords ? esc(p.coords.note === 'gns' ? t('coords.gns') : t('coords.' + p.coords.precision)) + (p.coords.precision !== 'general' ? ` · ${p.coords.lat.toFixed(4)}, ${p.coords.lng.toFixed(4)}` : '') : null], [t('visit.distances'), p.coords ? REFS.map(([n, r]) => `${esc(n)}: ≈ ${esc(fmtKm(haversine(r, p.coords)))}`).filter((x, i) => haversine(REFS[i][1], p.coords) > 1).join(' · ') || null : null], [t('visit.commune'), p.commune ? esc(t('commune.' + p.commune)) : null], [t('visit.condition'), v.condition ? esc(v.condition) : (p.condition ? esc(t('condition.' + p.condition)) : null)], vrow('hours', v.hours), vrow('fees', v.fees), vrow('auth', v.auth), vrow('roads', v.roads), vrow('parking', v.parking), vrow('toilets', v.toilets), vrow('wheelchair', v.wheelchair), vrow('mobility', v.mobility), vrow('sensory', v.sensory), vrow('contact', v.contact), vrow('duration', v.duration), vrow('difficulty', v.difficulty)])}
      <p class="notice">${esc(t('visit.disclaimer'))}</p>`, false, 'visit', 'visita');
    const a11y = acc(t('place.accessibility'), `<p>${a11yBadge(p.a11y)}</p><p>${esc(c.a11y || t('a11y.generic'))}</p><p class="muted"><small>${esc(t('place.updated'))}: ${esc(fmtDate(p.updated || S.updated))}</small></p>`);
    const sv = c.services || {};
    const services = acc(t('place.services'), (sv.onsite || sv.nearby) ? factsDl([[t('services.onsite'), sv.onsite ? esc(sv.onsite) : null], [t('services.nearby'), sv.nearby ? esc(sv.nearby) : null]]) + `<p class="muted">${esc(t('services.generic'))}</p>` : `<p>${esc(t('services.generic'))}</p>`);
    const safety = acc(t('place.safety'), `<ul>${(c.safety || []).map((x) => `<li>${esc(x)}</li>`).join('')}<li>${esc(t('safety.generic'))}</li></ul>`);
    let loc = '';
    if (p.coords) {
      const gm = p.gmaps ? `<a class="btn small ghost" href="https://www.google.com/maps/search/?api=1&query=${p.coords.lat},${p.coords.lng}" target="_blank" rel="noopener">${icon('pin')}${esc(t('place.openmaps'))}</a>` : `<p class="muted"><small>${esc(t('place.nomapsbtn'))}</small></p>`;
      loc = `<div class="sidecard"><h2>${esc(t('place.location'))}</h2><p class="muted" style="font-size:.9rem">${esc(p.coords.note === 'gns' ? t('coords.gns') : t('coords.' + p.coords.precision))}${p.coords.precision !== 'general' ? ` · ${p.coords.lat.toFixed(4)}, ${p.coords.lng.toFixed(4)}` : ''}</p><div class="minimap" id="minimap" role="region" aria-label="${esc(t('place.location'))}: ${esc(name(id))}"></div><p style="margin:12px 0 0">${gm}</p></div>`;
    } else loc = `<div class="sidecard"><h2>${esc(t('place.location'))}</h2><p class="unv">${esc(t('coords.none'))}</p>${ec ? `<p class="muted" style="font-size:.9rem">${esc(t('coords.parent'))}: <a href="#/lugar/${p.parent}">${esc(name(p.parent))}</a></p>` : ''}</div>`;
    const transcript = acc(t('place.narration'), narration(id).map((ch) => `${ch.t ? `<h3>${esc(ch.t)}</h3>` : ''}<p>${esc(ch.b)}</p>`).join(''));
    const src = acc(t('place.sources'), sources.length ? `<ol class="sources">${sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>. ${esc(s.author)}, ${esc(s.year)}. <span class="muted">${esc(t('sources.consulted'))}: ${esc(fmtDate(S.sourcesConsulted))}. ${esc(t('sources.supports'))}: ${esc(s.supports)}</span></li>`).join('')}</ol>` : `<p class="unv">${esc(t('unverified'))}</p>`);
    const related = children.length ? `<section class="section"><h2>${esc(t('place.related'))}</h2><div class="grid">${children.map(card).join('')}</div></section>` : '';
    const parent = p.parent && P(p.parent) ? `<a href="#/lugar/${p.parent}">← ${esc(name(p.parent))}</a>` : `<a href="#/categoria/${cat}">← ${esc(catLabel(cat))}</a>`;
    const memoryNote = (p.cat === 'memoria' || p.memory || /memoria|memory|mémoire/i.test((c.alt || []).join(' ') + ' ' + (c.safety || []).join(' '))) ? `<p class="respect">${icon('info')} ${esc((c.safety && c.safety[0]) || t('place.respect'))}</p>` : '';
    const stamped = S.stamps[id];
    const pf = audioFile(p, S.lang);

    return `<p class="muted" style="margin:0 0 14px">${parent}</p>
    <div class="placetop">
      ${hero}
      <div class="placehead">
        <div class="chips"><span class="chip solid" style="background:${catColor(cat)};border-color:${catColor(cat)};color:${isLight(catColor(cat)) ? '#25211D' : '#fff'}">${esc(catLabel(cat))}</span>${p.cat === 'memoria' ? `<span class="chip">${esc(catLabel('memoria'))}</span>` : ''}${p.heritage && p.heritage.type ? `<span class="chip">${esc(t('place.heritage.' + p.heritage.type))}</span>` : ''}${accessBadge(p.access)}</div>
        <h1 tabindex="-1">${esc(c.name || id)}</h1>
        ${c.alt && c.alt.length ? `<p class="muted"><strong>${esc(t('place.altnames'))}:</strong> ${esc(c.alt.join(' · '))}</p>` : ''}
        <p class="lead serif">${esc(c.intro || '')}</p>
        <div class="listenbar"><button class="playbig" data-listen="${id}" aria-label="${esc(t('place.listen'))}">${icon('play')}</button>
          <div style="flex:1;min-width:0"><strong>${esc(t('place.listen'))}</strong><small>≈ ${estMinutes(id)} ${esc(t('audio.minutes'))} · ${esc(langInfo().label)}</small><br><span class="src">${esc(audioSourceLabel(p))}</span></div>
          <button class="btn small light" data-transcript="${id}">${esc(t('player.transcript'))}</button></div>
        <div class="actions">
          <button class="btn ghost small" data-fav="${id}" aria-pressed="${S.favs.has(id)}">${icon('heart')}<span>${esc(S.favs.has(id) ? t('place.favorite.remove') : t('place.favorite.add'))}</span></button>
          <button class="btn ghost small" data-share="${id}">${icon('share')}${esc(t('place.share'))}</button>
        </div>
      </div>
    </div>
    <div class="placegrid" style="margin-top:28px">
      <article class="prose">
        ${p.stub ? `<p class="notice">${esc(t('place.stub'))}</p>` : ''}${memoryNote}
        ${acc(t('place.details'), factsDl([[t('place.category'), esc(catLabel(cat))], [t('place.altnames'), c.alt && c.alt.length ? esc(c.alt.join(', ')) : null], [t('place.heritage'), heritage], ...(p.tech || !p.status ? [] : [[t('place.status'), statusTxt]])]))}
        ${tech}
        ${acc(t('place.history'), historyHTML, !p.stub)}
        ${salitre}${timeline}${curios}${photoHTML}${visit}${a11y}${services}${safety}${transcript}${src}
      </article>
      <aside>
        <div class="sidecard"><button class="stampbtn ${stamped ? 'done' : ''}" data-stamp="${id}">${icon('stamp')}<span><strong>${esc(stamped ? t('pp.have') : t('pp.here'))}</strong><small>${esc(stamped ? tf('pp.have.when', { date: fmtShortDate(stamped.t) }) : t('pp.here.sub'))}</small></span></button><p id="stampMsg" class="muted" aria-live="polite" style="font-size:.88rem;margin:10px 0 0"></p></div>
        <div class="sidecard"><h2>${esc(t('place.visit'))}</h2><p>${accessBadge(p.access)}</p>${p.access === 'red' ? `<p class="notice warn" style="font-size:.92rem">${esc(t('visit.virtual'))}</p>` : ''}
          ${factsDl([vrow('how', v.how), vrow('duration', v.duration), vrow('difficulty', v.difficulty)])}<p style="margin:12px 0 0"><a href="#visita" data-open="visita">${esc(t('place.visit.all'))} →</a></p></div>
        ${loc}
      </aside>
    </div>
    ${related}
    <p class="muted"><small>${esc(t('place.updated'))}: ${esc(fmtDate(p.updated || S.updated))}</small></p>
    ${footer()}`;
  };

  views.audio = () => {
    const pro = Photos.audioCount();
    return `<span class="eyebrow">${esc(t('app.slogan'))}</span><h1 tabindex="-1">${esc(t('audio.title'))}</h1><p class="lead">${esc(t('audio.intro'))}</p><p class="notice">${esc(t('audio.v2note'))}${pro ? ' ' + esc(tf('audio.procount', { n: pro })) : ''}</p><p class="muted">${esc(t('player.voicehint'))}</p>
    ${mainCats().map((c) => { const ps = S.places.filter((p) => effCat(p) === c); return ps.length ? `<section class="section"><h2>${esc(catLabel(c))}</h2><ul class="place-list plain audiolist">${ps.map((p) => `
      <li><span class="li-icon ${S.listened.has(p.id) ? 'done' : ''}" aria-hidden="true">${S.listened.has(p.id) ? '✓' : icon('headphones')}</span><div style="flex:1;min-width:0"><a href="#/lugar/${p.id}"><strong>${esc(name(p.id))}</strong></a><br><small class="muted">≈ ${estMinutes(p.id)} ${esc(t('audio.minutes'))} · ${esc(audioSourceLabel(p))}${S.listened.has(p.id) ? ' · ✓ ' + esc(t('player.listened')) : ''}</small></div>
      <button class="btn small" data-listen="${p.id}" aria-label="${esc(t('place.listen'))}: ${esc(name(p.id))}">${icon('play')}</button></li>`).join('')}</ul></section>` : ''; }).join('')}${footer()}`;
  };

  // ---- mapa ----
  const mapPlaces = () => S.places.filter((p) => p.coords && !(p.parent && P(p.parent) && P(p.parent).coords && P(p.parent).coords.lat === p.coords.lat && P(p.parent).coords.lng === p.coords.lng));
  const CAT_GLYPH = (c) => (catLabel(c) || c).charAt(0).toUpperCase();
  views.map = () => {
    const off = !navigator.onLine || !window.L;
    const nocoords = S.places.filter((p) => !p.coords && !p.parent);
    return `<span class="eyebrow">${esc(t('home.eyebrow'))}</span><h1 tabindex="-1">${esc(t('map.title'))}</h1><p class="lead">${esc(t('map.intro'))}</p>
    <div class="filters" role="group" aria-label="${esc(t('map.filters'))}">${mainCats().map((c) => `<label><input type="checkbox" data-mapcat="${c}" checked><span aria-hidden="true" style="width:12px;height:12px;border-radius:50%;background:${catColor(c)}"></span>${esc(catLabel(c))}</label>`).join('')}
      <button class="btn small" id="locateBtn">${icon('locate')}${esc(t('map.locate'))}</button></div>
    ${off ? `<p class="notice">${esc(t('map.offline'))}</p>` : ''}
    <div id="map" ${off ? 'hidden' : ''} role="region" aria-label="${esc(t('map.title'))}"></div>
    <details class="acc" ${off ? 'open' : ''}><summary>${esc(t('map.schematic'))}</summary><div class="inner">${schematic(mapPlaces())}</div></details>
    <p id="locStatus" class="muted" aria-live="polite"></p>
    <section class="section"><h2>${esc(t('map.list'))}</h2><ul id="mapList" class="place-list plain">${mapPlaces().map((p) => `<li data-cat="${effCat(p)}"><span class="li-icon" aria-hidden="true" style="background:${catColor(effCat(p))};color:${isLight(catColor(effCat(p))) ? '#25211D' : '#fff'}">${CAT_GLYPH(effCat(p))}</span><div style="flex:1"><a href="#/lugar/${p.id}"><strong>${esc(name(p.id))}</strong></a><br>${accessBadge(p.access)} <small class="muted">${esc(p.coords.note === 'gns' ? t('coords.gns') : t('coords.' + p.coords.precision))}</small> <small class="dist" data-id="${p.id}"></small></div></li>`).join('')}</ul></section>
    <section class="section"><h2>${esc(t('map.nocoords'))}</h2><div class="grid">${nocoords.map(card).join('')}</div></section>${footer()}`;
  };

  function schematic(ps) {
    const b = { n: -22.75, s: -23.45, w: -69.95, e: -68.85 }, W = 800, H = 520;
    const X = (lng) => ((lng - b.w) / (b.e - b.w)) * W, Y = (lat) => ((lat - b.n) / (b.s - b.n)) * H;
    const kmPerDegLng = 111.32 * Math.cos(23.1 * Math.PI / 180), px20 = (20 / kmPerDegLng) / (b.e - b.w) * W;
    const grid = [-23, -23.25].map((la) => `<line x1="0" x2="${W}" y1="${Y(la)}" y2="${Y(la)}" stroke="currentColor" opacity=".15"/><text x="6" y="${Y(la) - 4}" font-size="12" fill="currentColor" opacity=".6">${Math.abs(la)}°S</text>`).join('') +
      [-69.75, -69.5, -69.25, -69].map((lo) => `<line y1="0" y2="${H}" x1="${X(lo)}" x2="${X(lo)}" stroke="currentColor" opacity=".15"/><text x="${X(lo) + 4}" y="${H - 6}" font-size="12" fill="currentColor" opacity=".6">${Math.abs(lo)}°O</text>`).join('');
    const pts = ps.map((p) => { const x = X(p.coords.lng), y = Y(p.coords.lat), col = catColor(effCat(p)), gen = p.coords.precision === 'general';
      return `<a href="#/lugar/${p.id}" aria-label="${esc(name(p.id))}">${gen ? `<circle cx="${x}" cy="${y}" r="${(6 / kmPerDegLng) / (b.e - b.w) * W}" fill="${col}" opacity=".15" stroke="${col}" stroke-dasharray="5 4"/>` : ''}<circle cx="${x}" cy="${y}" r="9" fill="${col}" stroke="#fff" stroke-width="3"/><text x="${x > W - 260 ? x - 13 : x + 13}" text-anchor="${x > W - 260 ? 'end' : 'start'}" y="${y + 5}" font-size="15" font-weight="600" fill="currentColor" paint-order="stroke" stroke="var(--surface)" stroke-width="4">${esc(name(p.id))}</text></a>`; }).join('');
    return `<svg class="schematic" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('map.schematic'))}" style="color:var(--text)">${grid}${pts}
      <g transform="translate(${W - px20 - 30} 24)"><rect width="${px20}" height="6" fill="currentColor"/><text y="-6" font-size="12" fill="currentColor">20 km</text></g>
      <text x="${W - 30}" y="${H - 30}" font-size="22" text-anchor="middle" fill="currentColor">N ↑</text></svg><p class="muted"><small>${esc(t('map.schematic'))}</small></p>`;
  }

  function markerIcon(p) {
    const cat = effCat(p), gen = p.coords.precision === 'general';
    return L.divIcon({ className: '', html: `<div class="mapmarker ${gen ? 'general' : ''}" style="background:${catColor(cat)}"><span style="color:${isLight(catColor(cat)) ? '#25211D' : '#fff'}">${CAT_GLYPH(cat)}</span></div>`, iconSize: [34, 34], iconAnchor: [17, 34], popupAnchor: [0, -32] });
  }
  function popupHTML(p) {
    const kids = S.places.filter((x) => x.parent === p.id);
    const src = Photos.main(p.id);
    return `${src ? `<img src="${esc(src)}" alt="${esc(t('photo.alt').replace('{name}', name(p.id)))}" onerror="this.remove()">` : ''}<strong>${esc(name(p.id))}</strong><br><small>${esc(clip(C(p.id).intro || '', 110))}</small><br>${accessBadge(p.access)}<br><small>${esc(t('coords.' + p.coords.precision))}</small>
      ${kids.length ? `<br><small>${kids.slice(0, 6).map((k) => `<a href="#/lugar/${k.id}">${esc(name(k.id))}</a>`).join(' · ')}</small>` : ''}
      <p style="margin:.6em 0 0"><a class="btn small" style="color:#fff" href="#/lugar/${p.id}">${esc(t('map.open'))}</a>${p.gmaps ? ` <a href="https://www.google.com/maps/search/?api=1&query=${p.coords.lat},${p.coords.lng}" target="_blank" rel="noopener">${esc(t('place.openmaps'))}</a>` : ''}</p>`;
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
      if (p.coords.precision === 'general') L.circle([p.coords.lat, p.coords.lng], { radius: 6000, color: catColor(cat), dashArray: '6 6', fillOpacity: .08 }).addTo(layers[cat]);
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
    const fp = r.places.map(P).find((p) => p && hasPhoto(p)) || P(r.places[0]);
    return `<a class="card" href="#/ruta/${r.id}"><div class="thumb">${fp ? thumbImg(fp) : ''}<span class="catlabel"><span class="chip onphoto">${esc(t('mode.' + r.mode))}</span></span></div><div class="body"><h3>${esc(c.name || r.id)}</h3><p>${esc(clip(c.desc || '', 110))}</p><div class="meta"><span class="chip">${r.places.length} ${esc(t('common.places'))}</span><span class="chip">${esc(t('visit.difficulty'))}: ${esc(t('difficulty.' + r.difficulty))}</span>${accessBadge(r.access)}</div></div></a>`;
  }
  views.routes = () => `<span class="eyebrow">${S.routes.length} ${esc(t('home.quick.routes'))}</span><h1 tabindex="-1">${esc(t('routes.title'))}</h1><p class="lead">${esc(t('routes.intro'))}</p><div class="grid">${S.routes.map(routeCard).join('')}</div>
    <p class="notice" style="margin-top:20px">${esc(t('routes.accessible.none'))}</p>${footer()}`;
  views.route = (id) => {
    const r = S.routes.find((x) => x.id === id); if (!r) return views.notfound();
    const c = (S.content.routes || {})[id] || (S.contentEs.routes || {})[id] || {};
    const withC = r.places.map(P).filter((p) => p && p.coords);
    let dist = [];
    for (let i = 1; i < withC.length; i++) { const a = withC[i - 1], b = withC[i]; const d = haversine(a.coords, b.coords); if (d > 0.05) dist.push(`${esc(name(a.id))} → ${esc(name(b.id))}: ${fmtKm(d)}`); }
    const stops = r.stops && c.stops ? `<h3>${esc(t('routes.order'))}</h3><ol>${r.stops.map((s) => `<li>${esc(c.stops[s] || s)}</li>`).join('')}</ol>` : '';
    return `<p><a href="#/rutas">← ${esc(t('routes.title'))}</a></p><span class="eyebrow">${esc(t('mode.' + r.mode))} · ${r.places.length} ${esc(t('common.places'))}</span><h1 tabindex="-1">${esc(c.name || id)}</h1><p class="lead serif">${esc(c.desc || '')}</p>
    <div style="display:flex;flex-wrap:wrap;gap:8px">${accessBadge(r.access)}<span class="chip">${esc(t('routes.transport'))}: ${esc(t('mode.' + r.mode))}</span><span class="chip">${esc(t('visit.difficulty'))}: ${esc(t('difficulty.' + r.difficulty))}</span></div>
    ${r.virtual ? `<p class="notice warn">${esc(t('visit.virtual'))}</p>` : ''}
    <div class="actions" style="margin-top:18px"><button class="btn" data-listen-route="${id}">${icon('headphones')}${esc(t('place.listen'))}</button>
      <button class="btn ghost" data-saveroute="${id}" aria-pressed="${S.savedRoutes.has(id)}">${icon('heart')}${esc(S.savedRoutes.has(id) ? t('routes.saved.done') : t('routes.saved'))}</button>
      <button class="btn ghost" data-dlroute="${id}">${icon('download')}${esc(t('routes.download'))}</button>
      <button class="btn ghost" onclick="window.print()">${icon('print')}PDF</button></div>
    <h2>${esc(t('routes.places'))}</h2><ol class="place-list">${r.places.map((pid) => P(pid) ? `<li><div style="flex:1"><a href="#/lugar/${pid}"><strong>${esc(name(pid))}</strong></a><br>${accessBadge(P(pid).access)} <small class="muted">≈ ${estMinutes(pid)} ${esc(t('audio.minutes'))}</small>${S.stamps[pid] ? ` <span class="chip">${icon('stamp')}${esc(t('pp.stamped'))}</span>` : ''}</div></li>` : '').join('')}</ol>
    ${stops}
    ${withC.length > 1 ? `<div class="minimap" id="routemap" style="height:340px;margin-top:18px"></div>` : ''}
    <div style="margin-top:20px">${factsDl([[t('routes.time'), c.time ? esc(c.time) : null], [t('routes.distances'), dist.length ? dist.join('<br>') + `<br><small class="muted">${esc(t('routes.distances.note'))}</small>` : null], [t('place.accessibility'), esc(t('a11y.unverified'))], [t('place.safety'), c.safety ? esc(c.safety) : null], [t('nav.audio'), esc(r.places.length + ' ' + t('common.places'))]])}</div>
    <p class="notice">${esc(t('visit.disclaimer'))}</p>${footer()}`;
  };

  // ---- galería ----
  views.gallery = () => {
    const items = S.gallery.items;
    const used = new Set(items.filter((i) => i.kind !== 'compare').map((i) => i.topic));
    const cmp = items.filter((i) => i.kind === 'compare');
    const withPhotos = S.places.filter((p) => Photos.list(p.id).length);
    const filter = store.get('galFilter', 'all');
    const photoFigs = withPhotos.map((p) => Photos.list(p.id).map((f, k) => `<figure data-era-of="${p.id}|${esc(f.name)}"><button data-gal="${p.id}" data-gi="${k}" aria-label="${esc(t('gallery.zoom'))}: ${esc(name(p.id))}"><img src="${esc(f.src)}" alt="${esc(t('photo.alt').replace('{name}', name(p.id)))}" data-photo="${p.id}|${esc(f.name)}" loading="lazy" decoding="async" onerror="HDLPimgErr(this,'${p.id}')"></button>
      <figcaption><a href="#/lugar/${p.id}"><strong>${esc(name(p.id))}</strong></a><br><span data-photo="${p.id}|${esc(f.name)}"></span></figcaption></figure>`).join('')).join('');
    return `<h1 tabindex="-1">${esc(t('gallery.title'))}</h1><p class="lead">${esc(t('gallery.intro'))}</p>
    <section class="section"><h2>${esc(t('gallery.photos'))}</h2>
    ${withPhotos.length ? `<div class="seg" role="group" aria-label="${esc(t('gallery.photos'))}">${['all', 'current', 'historical'].map((k) => `<button data-galfilter="${k}" aria-pressed="${filter === k}">${esc(t('gallery.filter.' + k))}</button>`).join('')}</div>
      <div class="gal" id="photoGal" data-filter="${filter}" style="margin-top:12px">${photoFigs}</div>` : `<div class="empty">${icon('camera')}<h3>${esc(t('gallery.nophotos.t'))}</h3><p>${esc(t('gallery.nophotos'))}</p></div>`}</section>
    <section class="section"><h2>${esc(t('gallery.illustrations'))}</h2>
    <div class="gal">${items.filter((i) => i.kind !== 'compare').map((i) => `<figure><button data-zoom="${esc(i.src)}" data-cap="${esc(galCaption(i))}" aria-label="${esc(t('gallery.zoom'))}: ${esc(name(i.place))}"><img src="${esc(i.src)}" alt="${esc(t('gallery.illustration'))}: ${esc(name(i.place))}" loading="lazy"></button>
      <figcaption><strong>${esc(t('gallery.topic.' + i.topic))}</strong> · ${esc(name(i.place))}<br>${esc(t('gallery.illustration'))}<br>${esc(t('gallery.author'))}: ${esc(i.author)} · ${esc(t('gallery.date'))}: ${esc(i.date)} · ${esc(t('gallery.license'))}: ${esc(i.license)}</figcaption></figure>`).join('')}
    ${S.gallery.slots.filter((s) => !used.has(s)).map((s) => `<div class="slot"><div><strong>${esc(t('gallery.topic.' + s))}</strong><br>${esc(t('gallery.slot'))}</div></div>`).join('')}</div></section>
    <section class="section"><h2>${esc(t('gallery.byplace'))}</h2><p class="muted">${esc(t('place.photos.slot'))}</p><div class="gal">${S.places.filter((p) => !Photos.list(p.id).length).map((p) => `<a href="#/lugar/${p.id}" style="text-decoration:none;color:inherit;border-radius:var(--radius);overflow:hidden;aspect-ratio:4/3;display:block">${coverHTML(p)}</a>`).join('')}</div></section>
    ${cmp.map((i) => `<section class="section"><h2>${esc(t('gallery.compare'))}</h2>${i.demo ? `<p class="notice">${esc(t('gallery.compare.demo'))}</p>` : ''}
      <div class="compare" data-compare><img src="${esc(i.before)}" alt="${esc(t('gallery.illustration'))} 1"><img class="after" src="${esc(i.after)}" alt="${esc(t('gallery.illustration'))} 2"><div class="handle"></div>
      <input type="range" min="0" max="100" value="50" aria-label="${esc(t('gallery.compare'))}"></div></section>`).join('')}${footer()}`;
  };
  const galCaption = (i) => `${t('gallery.illustration')} · ${name(i.place)} · ${i.author} (${i.date})`;
  async function initGallery() {
    await fillCredits($('#main'));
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
    const stamped = Object.keys(S.stamps).map(P).filter(Boolean);
    return `<h1 tabindex="-1">${esc(t('fav.title'))}</h1>${favs.length ? `<div class="grid">${favs.map(card).join('')}</div>` : `<div class="empty">${icon('heart')}<h3>${esc(t('fav.empty.t'))}</h3><p>${esc(t('fav.empty'))}</p><a class="btn" href="#/explorar">${esc(t('nav.explore'))}</a></div>`}
    <section class="section"><h2>${esc(t('fav.routes'))}</h2>${routes.length ? `<div class="grid">${routes.map(routeCard).join('')}</div>` : `<p class="muted">${esc(t('fav.none'))}</p>`}</section>
    <section class="section"><h2>${esc(t('fav.visited'))}</h2>${li(stamped)}<p><a href="#/pasaporte">${esc(t('nav.passport'))} →</a></p></section>
    <section class="section"><h2>${esc(t('fav.listened'))}</h2>${li(list(S.listened))}</section>${footer()}`;
  };

  // ---- Mi espacio ----
  views.me = () => {
    const stampsN = Object.keys(S.stamps).filter((id) => P(id)).length;
    const row = (href, ic, label, end = '') => `<li><a href="${href}">${icon(ic)}<span>${esc(label)}</span><span class="end">${end}</span></a></li>`;
    return `<h1 tabindex="-1">${esc(t('nav.me'))}</h1><p class="lead">${esc(t('me.intro'))}</p>
    <div class="tiles" style="margin-bottom:10px">
      <a class="tile paper" href="#/pasaporte">${icon('stamp')}<div><h3>${esc(t('nav.passport'))}</h3><p>${stampsN} / ${S.places.length} ${esc(t('pp.stamps'))}</p><div class="progress" style="margin-top:10px"><span style="width:${Math.round(stampsN / Math.max(1, S.places.length) * 100)}%"></span></div></div></a>
      <a class="tile" href="#/favoritos">${icon('heart')}<div><h3>${esc(t('nav.favorites'))}</h3><p>${S.favs.size} ${esc(t('common.places'))} · ${S.listened.size} ${esc(t('me.listened'))}</p></div></a>
    </div>
    <div data-install-slot="me">${Install.cardHTML('me')}</div>
    <h2 class="grouptitle">${esc(t('settings.title'))}</h2>
    <div class="field"><span id="lblLangMe" style="font-weight:600;display:block;margin-bottom:6px">${esc(t('settings.language'))}</span><div class="seg" role="group" aria-labelledby="lblLangMe">${LANGS.map((l) => `<button data-setlang="${l.code}" aria-pressed="${l.code === S.lang}" lang="${l.tag}">${l.code.toUpperCase()}</button>`).join('')}</div></div>
    <div class="field"><span id="lblThemeMe" style="font-weight:600;display:block;margin-bottom:6px">${esc(t('settings.theme'))}</span><div class="seg" role="group" aria-labelledby="lblThemeMe">${['light', 'dark', 'auto'].map((k) => `<button data-theme="${k}" aria-pressed="${S.prefs.theme === k}">${esc(t('settings.theme.' + k))}</button>`).join('')}</div></div>
    <ul class="menulist">${row('#/descargas', 'download', t('nav.offline'))}${row('#/configuracion', 'gear', t('me.more.settings'))}${row('#/actividades', 'game', t('nav.activities'))}${row('#/memorias', 'camera', t('nav.memories'))}</ul>
    <h2 class="grouptitle">${esc(t('me.info'))}</h2>
    <ul class="menulist">${row('#/visitantes', 'info', t('nav.visitors'))}${row('#/rutas', 'route', t('nav.routes'))}${row('#/galeria', 'image', t('nav.gallery'))}${row('#/fuentes', 'book', t('nav.sources'))}${row('#/acerca', 'star', t('nav.about'))}<li><button type="button" data-shareapp>${icon('share')}<span>${esc(t('share.app'))}</span></button></li></ul>
    <p class="notice">${esc(t('settings.privacy'))}</p>${footer()}`;
  };

  // ---- descargas ----
  const OFFLINE_CACHE = 'hdlp-offline';
  const DATA_FILES = ['data/places.json', 'data/routes.json', 'data/sources.json', 'data/gallery.json', 'data/config.json', 'data/passport.json', 'data/memorias.json', 'data/documents.json', 'data/activities.json'];
  const CORE_FILES = ['./', 'index.html', 'styles.css', 'app.js', 'stamps.js', 'manifest.json', ...DATA_FILES, 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'assets/textures/topo-light.svg', 'assets/textures/topo-dark.svg'];
  views.offline = () => {
    const ck = (nm, val, label, checked) => `<label><input type="checkbox" name="${nm}" value="${esc(val)}" ${checked ? 'checked' : ''}>${label}</label>`;
    const sw = 'serviceWorker' in navigator && 'caches' in window;
    const pc = Photos.count(), ac = Photos.audioCount();
    return `<h1 tabindex="-1">${esc(t('dl.title'))}</h1><p class="lead">${esc(t('dl.intro'))}</p>
    ${sw ? '' : `<p class="notice warn">${esc(t('dl.nosw'))}</p>`}
    <section class="panel" style="margin:14px 0"><h2 style="margin-top:0;font-size:1.5rem">${esc(t('dl.quick'))}</h2>
      <div class="actions" style="margin:0">
        <button class="btn" type="button" data-dlpreset="all" ${sw ? '' : 'disabled'}>${icon('download')}${esc(t('dl.preset.all'))}</button>
        <button class="btn ghost" type="button" data-dlpreset="photos" ${sw && pc ? '' : 'disabled'}>${icon('image')}${esc(t('dl.preset.photos'))} (${pc})</button>
        <button class="btn ghost" type="button" data-dlpreset="text" ${sw ? '' : 'disabled'}>${icon('book')}${esc(t('dl.preset.text'))}</button>
      </div>
      <p class="muted" style="margin:.8em 0 0"><small>${esc(t('photos.checked'))}: <span id="phChecked">${Photos.m && Photos.m.checked ? esc(new Date(Photos.m.checked).toLocaleString(langInfo().tag)) : '—'}</span> · ${pc} ${esc(t('photo.count'))} · ${ac} ${esc(t('audio.files'))}</small> <button class="btn small ghost" type="button" id="phCheck">${esc(t('photos.check'))}</button></p>
    </section>
    <form id="dlForm" class="panel">
      <h2 style="margin-top:0;font-size:1.5rem">${esc(t('dl.custom'))}</h2>
      <fieldset><legend>${esc(t('dl.languages'))}</legend><div class="checks">${LANGS.map((l) => ck('lang', l.code, `${l.flag} ${l.label}`, l.code === S.lang)).join('')}</div></fieldset>
      <fieldset><legend>${esc(t('dl.categories'))}</legend><div class="checks">${mainCats().map((c) => ck('cat', c, esc(catLabel(c)), true)).join('')}</div></fieldset>
      <fieldset><legend>${esc(t('dl.routes'))}</legend><div class="checks">${S.routes.map((r) => ck('route', r.id, esc(((S.content.routes || {})[r.id] || {}).name || r.id), false)).join('')}</div></fieldset>
      <details class="acc"><summary>${esc(t('dl.places'))}</summary><div class="inner"><div class="checks">${S.places.map((p) => ck('place', p.id, esc(name(p.id)) + (Photos.list(p.id).length ? ` <small class="muted">(${Photos.list(p.id).length} 📷)</small>` : ''), false)).join('')}</div></div></details>
      <fieldset><legend>${esc(t('place.photos'))}</legend><label class="switch"><input type="checkbox" name="photos" value="1" checked>${esc(t('dl.includePhotos'))}</label>
        <label class="switch"><input type="checkbox" name="mp3" value="1" ${ac ? 'checked' : 'disabled'}>${esc(t('dl.includeAudio'))} (${ac})</label></fieldset>
      <fieldset><legend>${esc(t('dl.audio'))}</legend><p class="muted" style="margin:0">${esc(t('dl.audio.note'))}</p></fieldset>
      <p class="muted">${esc(t('dl.maps'))}</p>
      <p><strong>${esc(t('dl.size'))}:</strong> <span id="dlSize">…</span></p>
      <div class="actions"><button class="btn" type="submit" ${sw ? '' : 'disabled'}>${icon('download')}${esc(t('dl.start'))}</button>
        <button class="btn ghost" type="button" id="dlUpdate" ${sw ? '' : 'disabled'}>${esc(t('dl.update'))}</button>
        <button class="btn ghost" type="button" id="dlDelete">${esc(t('dl.delete'))}</button>
        ${Install.canShow() ? Install.btn('btn ghost') : ''}</div>
    </form>
    <div class="panel" id="dlPanel" hidden aria-live="polite" style="margin-top:14px"><progress id="dlProg" value="0" max="100"></progress>
      <p style="margin:.5em 0 0"><strong id="dlPct">0 %</strong> · <span id="dlFiles"></span></p><p id="dlMsg" style="margin:.3em 0 0"></p></div>
    <section class="section"><h2>${esc(t('dl.storage'))}</h2><div id="dlQuota" class="muted">…</div></section>
    <section class="section"><h2>${esc(t('dl.stored'))}</h2><div id="dlStored" class="muted">…</div></section>${footer()}`;
  };

  // Construye la lista de archivos de una selección
  function buildSelection({ langs, cats = [], routes = [], places = [], photos = true, mp3 = true, audioLangs = null }) {
    const aLangs = audioLangs || langs; // audioguías: solo en el idioma elegido
    const sel = new Set(places);
    routes.forEach((rid) => { const r = S.routes.find((x) => x.id === rid); r && r.places.forEach((p) => sel.add(p)); });
    S.places.forEach((p) => { if (cats.includes(effCat(p))) sel.add(p.id); });
    const text = new Set(CORE_FILES), img = new Set();
    langs.forEach((l) => { text.add(`i18n/ui/${l}.json`); text.add(`i18n/content/${l}.json`); text.add(`i18n/narration/${l}.json`); });
    if (photos) { Photos.list('_portada').forEach((f) => img.add(f.src)); const cu = Photos.creditsURL('_portada'); cu && text.add(cu); }
    sel.forEach((id) => {
      const p = P(id); if (!p) return;
      text.add(`assets/illustrations/${p.illus || 'town'}.svg`);
      if (photos) { Photos.list(id).forEach((f) => img.add(f.src)); const cu = Photos.creditsURL(id); cu && text.add(cu); }
      if (mp3) aLangs.forEach((l) => { const a = audioFile(p, l); a && img.add(a); const tj = Photos.timingURL(id, l); tj && text.add(tj); });
    });
    if (photos) (S.memorias.items || []).forEach((m) => m.file && /\.(jpe?g|png|webp)$/i.test(m.file) && img.add(m.file));
    return { langs, places: [...sel], routes, photos, mp3, text: [...text], img: [...img] };
  }
  function formSelection(form) {
    const fd = new FormData(form);
    return buildSelection({ langs: fd.getAll('lang'), cats: fd.getAll('cat'), routes: fd.getAll('route'), places: fd.getAll('place'), photos: fd.get('photos') === '1', mp3: fd.get('mp3') === '1' });
  }
  function presetSelection(kind) {
    const all = S.places.map((p) => p.id);
    if (kind === 'photos') return buildSelection({ langs: [S.lang], places: all, photos: true, mp3: false }); // todos los lugares: así «Actualizar» incorpora las fotos nuevas
    return buildSelection({ langs: LANGS.map((l) => l.code), places: all, photos: kind === 'all', mp3: kind === 'all', audioLangs: [S.lang] });
  }
  async function estimateSel(sel) {
    let total = 0;
    await Promise.all(sel.text.map(async (u) => { try { const r = await fetch(u, { method: 'HEAD', cache: 'no-store' }); total += +r.headers.get('content-length') || 20000; } catch { total += 20000; } }));
    const sizes = {}; S.places.concat([{ id: '_portada' }]).forEach((p) => Photos.list(p.id).forEach((f) => sizes[f.src] = f.size || 250000));
    if (Photos.m && Photos.m.audio) Object.entries(Photos.m.audio).forEach(([id, o]) => Object.keys(o).forEach((l) => sizes[Photos.audioURL(id, l)] = o[l].size || 2000000));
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
      `<p class="notice ${persisted ? 'ok' : 'warn'}">${esc(persisted ? t('dl.persist.ok') : t('dl.persist.no'))}</p>`;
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
          const isMedia = sel.img.includes(u);
          if (isMedia && await cache.match(u)) { done++; dlUI(done, list.length); continue; } // ya descargado (misma versión)
          const r = await fetch(u, { cache: 'reload' });
          if (r.ok && r.status === 200) await cache.put(u, r.clone()); else errors++;
        } catch (e) { errors++; if (e && e.name === 'QuotaExceededError') { dlUI(done, list.length, t('dl.nospace').replace('{size}', fmtBytes(need))); break; } }
        done++; dlUI(done, list.length);
      }
      await cleanupOldPhotoVersions();
      if (!opts.noRecord) await idb.put({ id: Date.now(), date: Date.now(), langs: sel.langs, places: sel.places, routes: sel.routes, photos: sel.photos, mp3: sel.mp3, bytes: need, files: list.length }).catch(() => { });
      dlUI(done, list.length, errors ? t('dl.error') : t('dl.done'));
      renderStored(); renderQuota();
    } finally { DL.running = false; }
  }
  // Elimina versiones antiguas de fotos y audios reemplazados (mismo nombre, otra versión)
  async function cleanupOldPhotoVersions() {
    if (!Photos.m || !Photos.m.checked || Date.now() - Photos.m.checked > 60 * 60 * 1000) return 0; // sin lista reciente: no se borra nada
    const cache = await caches.open(OFFLINE_CACHE); const keys = await cache.keys();
    const current = new Set();
    S.places.concat([{ id: '_portada' }]).forEach((p) => Photos.list(p.id).forEach((f) => current.add(new URL(f.src, location.href).href)));
    if (Photos.m.audio) Object.entries(Photos.m.audio).forEach(([id, o]) => Object.keys(o).forEach((l) => current.add(new URL(Photos.audioURL(id, l), location.href).href)));
    let removed = 0;
    for (const k of keys) {
      const u = new URL(k.url);
      const media = (/\/assets\/photos\//.test(u.pathname) && IMG_RE.test(u.pathname)) || (/\/assets\/audio\//.test(u.pathname) && /\.mp3$/i.test(u.pathname));
      if (!media || current.has(u.href)) continue;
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
    const langs = new Set(), places = new Set(); let photos = false, mp3 = false;
    recs.forEach((r) => { (r.langs || []).forEach((l) => langs.add(l)); (r.places || []).forEach((p) => places.add(p)); if (r.photos !== false) photos = true; if (r.mp3) mp3 = true; });
    const cache = await caches.open(OFFLINE_CACHE);
    const sel = buildSelection({ langs: [...langs], places: [...places], photos, mp3 });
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
      el.innerHTML = recs.length ? `<ul>${recs.map((r) => `<li>${esc(new Date(r.date).toLocaleString(langInfo().tag))}: ${esc((r.langs || []).join(', ').toUpperCase())} · ${(r.places || []).length} ${esc(t('common.places'))} · ${r.photos === false ? esc(t('dl.preset.text')) : '📷'}${r.mp3 ? ' · MP3' : ''} · ${esc(fmtBytes(r.bytes || 0))}</li>`).join('')}</ul>` : esc(t('fav.none'));
    } catch { el.textContent = t('fav.none'); }
  }
  function initOffline() {
    const form = $('#dlForm'); if (!form) return;
    const upd = async () => { const z = $('#dlSize'); if (!z) return; z.textContent = '…'; const b = await estimateSel(formSelection(form)); const z2 = $('#dlSize'); if (z2) z2.textContent = '≈ ' + fmtBytes(b); };
    form.addEventListener('change', upd); upd(); renderStored(); renderQuota();
    form.onsubmit = (e) => { e.preventDefault(); runDownload(formSelection(form)); };
    $$('[data-dlpreset]').forEach((b) => b.onclick = async () => { const sel = presetSelection(b.dataset.dlpreset); const size = await estimateSel(sel); if (confirm(t('dl.confirm').replace('{size}', fmtBytes(size)).replace('{n}', sel.text.length + sel.img.length))) runDownload(sel); });
    $('#dlUpdate').onclick = updateDownloads;
    $('#dlDelete').onclick = async () => { if (!confirm(t('dl.delete.confirm'))) return; await caches.delete(OFFLINE_CACHE); await idb.clear().catch(() => { }); dlUI(0, 0, t('dl.deleted')); renderStored(); renderQuota(); };
    $('#phCheck').onclick = async () => { $('#phCheck').disabled = true; const r = await Photos.refresh(true); toast(r === 'error' ? t('photos.ratelimit') : (r ? t('photos.found') : t('photos.none'))); route(); };
  }

  // ---- información, acerca, fuentes, ajustes ----
  views.visitors = () => {
    const blk = (k) => `<section class="panel" style="margin:14px 0"><h2 style="font-size:1.4rem">${esc(t('visitors.' + k))}</h2><p style="margin:0">${esc(t('visitors.' + k + '.text'))}</p></section>`;
    const items = t('visitors.respect.items');
    return `<h1 tabindex="-1">${esc(t('visitors.title'))}</h1><p class="lead">${esc(t('visitors.intro'))}</p>
    <h2>${esc(t('access.title'))}</h2><div class="legend">${['green', 'yellow', 'red', 'grey'].map(accessBadge).join('')}</div>
    <div class="legend">${['verified', 'partial', 'none', 'unverified'].map(a11yBadge).join('')}</div>
    ${['climate', 'water', 'signal', 'roads', 'danger'].map(blk).join('')}
    <section class="panel" style="margin:14px 0"><h2 style="font-size:1.4rem">${esc(t('visitors.respect'))}</h2><ul style="margin:0">${(Array.isArray(items) ? items : []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>
    ${blk('emergency')}${blk('tourism')}
    <p class="notice">${esc(t('visit.disclaimer'))}</p>${footer()}`;
  };
  views.about = () => `<h1 tabindex="-1">${esc(t('about.title'))}</h1>
    <p><img src="assets/logos/hdlp-logo-800.webp" srcset="assets/logos/hdlp-logo-400.webp 400w, assets/logos/hdlp-logo-800.webp 800w, assets/logos/hdlp-logo-full.webp 1365w" sizes="(max-width: 480px) 90vw, 440px" alt="${esc(t('app.name'))} – ${esc(t('app.descriptor'))}" width="440" height="330" style="width:min(440px,100%);height:auto"></p>
    <div class="prose"><p class="lead">${esc(t('about.p1'))}</p><p>${esc(t('about.p2'))}</p><p>${esc(t('about.p3'))}</p></div>
    <div class="panel" style="display:flex;flex-wrap:wrap;gap:18px;align-items:center"><span class="pwbadge"><img src="assets/logos/phaxsi-warmi-600.webp" alt="Phaxsi Warmi" width="180" height="80" style="height:80px"></span>
    <div><strong>${esc(t('about.initiative'))}</strong><br><strong>${esc(t('about.direction'))}</strong><br>${esc(t('about.place'))}</div></div>
    <p class="notice">${esc(t('about.notice'))}</p>
    <section class="origin" aria-labelledby="originT"><span class="origin-mark" aria-hidden="true">“</span><h2 id="originT">${esc(t('about.origin.title'))}</h2>${(Array.isArray(t('about.origin.text')) ? t('about.origin.text') : []).map((x, i, a) => `<p${i === a.length - 1 ? ' class="origin-close"' : ''}>${esc(x)}</p>`).join('')}<p class="origin-sign"><strong>${esc(t('about.origin.sign'))}</strong><span>${esc(t('about.origin.role'))}</span></p></section>
    <h2>${esc(t('about.credits'))}</h2><p>${esc(t('about.credits.text'))}</p>${footer()}`;
  views.sources = () => {
    const pend = t('sources.pending.items');
    return `<h1 tabindex="-1">${esc(t('sources.title'))}</h1><p class="lead">${esc(t('sources.intro'))}</p>
    <ol class="sources">${Object.entries(S.sources).map(([k, s]) => { const used = S.places.filter((p) => (p.sources || []).includes(k)); return `<li id="src-${k}"><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>. ${esc(s.author)}, ${esc(s.year)}.<br><small class="muted">${esc(t('sources.consulted'))}: ${esc(fmtDate(S.sourcesConsulted))} · ${esc(t('sources.supports'))}: ${esc(s.supports)}</small>${used.length ? `<br><small>${used.map((p) => `<a href="#/lugar/${p.id}">${esc(name(p.id))}</a>`).join(' · ')}</small>` : ''}</li>`; }).join('')}</ol>
    ${Array.isArray(pend) && pend.length ? `<h2>${esc(t('sources.pending'))}</h2><ul>${pend.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${footer()}`;
  };
  views.settings = () => {
    const p = S.prefs;
    const voices = Player.voicesFor(langInfo());
    return `<h1 tabindex="-1">${esc(t('settings.title'))}</h1>
    <div class="field"><span id="lblLang" style="font-weight:600;display:block;margin-bottom:6px">${esc(t('settings.language'))}</span><div class="seg" role="group" aria-labelledby="lblLang">${LANGS.map((l) => `<button data-setlang="${l.code}" aria-pressed="${l.code === S.lang}" lang="${l.tag}"><span aria-hidden="true">${l.flag}</span> ${l.label}</button>`).join('')}</div></div>
    <div class="field"><span id="lblTheme" style="font-weight:600;display:block;margin-bottom:6px">${esc(t('settings.theme'))}</span><div class="seg" role="group" aria-labelledby="lblTheme">${['auto', 'light', 'dark'].map((k) => `<button data-theme="${k}" aria-pressed="${p.theme === k}">${esc(t('settings.theme.' + k))}</button>`).join('')}</div></div>
    <label class="switch"><input type="checkbox" id="optContrast" ${p.contrast ? 'checked' : ''}>${esc(t('settings.contrast'))}</label>
    <label class="switch"><input type="checkbox" id="optMotion" ${p.motion ? 'checked' : ''}>${esc(t('settings.motion'))}</label>
    <div class="field"><span id="lblSize" style="font-weight:600;display:block;margin-bottom:6px">${esc(t('settings.textsize'))}</span><div class="seg" role="group" aria-labelledby="lblSize">${[0.9, 1, 1.15, 1.3, 1.5].map((s) => `<button data-scale="${s}" aria-pressed="${p.scale === s}" style="font-size:${s}rem">A</button>`).join('')}</div></div>
    <div class="field"><label for="optRate">${esc(t('settings.speed'))}</label><select id="optRate">${[0.75, 1, 1.25, 1.5].map((r) => `<option value="${r}" ${p.rate === r ? 'selected' : ''}>${String(r).replace('.', ',')}×</option>`).join('')}</select></div>
    <div class="field"><label for="optVoice">${esc(t('settings.voice'))} (${esc(langInfo().label)})</label><select id="optVoice"><option value="">${esc(t('settings.voice.auto'))}</option>${voices.map((v) => `<option value="${esc(v.name)}" ${p.voices[S.lang] === v.name ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})${v.localService ? '' : ' ☁'}</option>`).join('')}</select>
      ${voices.length ? '' : `<p class="notice">${esc('speechSynthesis' in window ? t('player.novoice') : t('player.unsupported'))}</p>`}</div>
    <h2 class="grouptitle">${esc(t('inst.section'))}</h2>
    <p class="muted">${esc(Install.installed() ? t('inst.isInstalled') : t('inst.card.text'))} ${esc(t('inst.updates'))}</p>
    <div class="actions">${Install.canShow() ? Install.btn('btn') : ''}<button class="btn ghost" type="button" data-shareapp>${icon('share')}${esc(t('share.app'))}</button></div>
    <p class="notice">${esc(t('settings.privacy'))}</p>
    <button class="btn ghost" id="resetAll">${esc(t('settings.reset'))}</button>${footer()}`;
  };
  views.search = (q = '') => {
    const nq = norm(q).trim();
    const res = nq ? S.places.filter((p) => { const c = C(p.id), ce = (S.contentEs.places || {})[p.id] || {}; return norm([c.name, ce.name, ...(c.alt || []), ...(ce.alt || []), c.intro, p.id, p.tech && p.tech.number, catLabel(effCat(p))].join(' ')).includes(nq); }) : [];
    return `<h1 tabindex="-1">${esc(t('search.results'))}</h1>${searchBar(q)}${nq ? (res.length ? `<div class="grid">${res.map(card).join('')}</div>` : `<div class="empty">${icon('compass')}<h3>${esc(t('search.none'))}</h3></div>`) : ''}${footer()}`;
  };
  views.notfound = () => `<div class="empty" style="margin-top:30px">${icon('compass')}<h1 tabindex="-1" style="font-size:2rem">${esc(t('notfound.title'))}</h1><p>${esc(t('notfound.text'))}</p><a class="btn" href="#/">${esc(t('nav.home'))}</a></div>`;

  // ---------- Pasaporte de la Pampa ----------
  // Sellos únicos por lugar (generados a partir de los datos del lugar; personalizables en el panel),
  // visitas validadas por GPS bajo demanda (sin seguimiento), sin duplicados, con respaldo y recuerdo descargable.
  function stampYear(p) {
    const ce = (S.contentEs.places || {})[p.id] || {};
    const tl = (ce.timeline || []).map((e) => String(e.d)).find((d) => /^\d{4}$/.test(d.trim()));
    return tl || '';
  }
  function stampSVG(p, opts = {}) {
    const ov = (S.passport.stamps || {})[p.id] || {};
    if (!window.HDLPStamps) return '';
    return window.HDLPStamps.svg(p, ov, {
      effCat: effCat(p), off: !!opts.off, size: opts.size,
      label: Lx(ov.label) || shortName(p.id),
      year: ov.year != null && ov.year !== '' ? String(ov.year) : stampYear(p),
      serial: 'N.º ' + String(S.places.indexOf(p) + 1).padStart(2, '0'),
      aria: t('pp.stamp') + ': ' + name(p.id) + (opts.off ? ' – ' + t('pp.nostamp') : '')
    });
  }

  // Objetivos de validación de un lugar: puntos definidos en el panel y/o sus coordenadas
  function stampTargets(p) {
    const gps = S.config.gps || {};
    const ov = (S.passport.stamps || {})[p.id] || {};
    const pts = (S.passport.points || []).filter((x) => x.place === p.id && x.lat != null && x.lng != null).map((x) => ({ lat: +x.lat, lng: +x.lng, r: +(x.radius || ov.radius || gps.radius || 300), point: x.id, label: Lx(x.name) }));
    const ec = effCoords(p);
    if (p.access !== 'red' && ec && ov.onsite !== false) pts.push({ lat: ec.lat, lng: ec.lng, r: +(ov.radius || (ec.precision === 'general' ? gps.radiusGeneral || 2000 : gps.radius || 300)), point: null });
    return pts;
  }
  function getPosition() {
    return new Promise((res, rej) => {
      if (!navigator.geolocation) return rej({ code: 'unsupported' });
      navigator.geolocation.getCurrentPosition((pos) => res({ lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy || 9999 }), (e) => rej(e), { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
    });
  }
  const geoError = (e) => (e && e.code === 1 ? t('geo.denied') : e && e.code === 'unsupported' ? t('geo.unsupported') : t('geo.error'));

  async function stampHere(id, btn) {
    const p = P(id); if (!p) return;
    const msg = $('#stampMsg');
    const say = (s) => { if (msg) msg.textContent = s; else toast(s); };
    if (S.stamps[id]) { say(tf('pp.have.when', { date: fmtShortDate(S.stamps[id].t) })); return; }
    const targets = stampTargets(p);
    if (!targets.length) { say(p.access === 'red' ? t('pp.restricted') : t('pp.nopoint')); return; }
    if (btn) btn.disabled = true;
    say(t('geo.locating'));
    try {
      const me = await getPosition();
      const maxAcc = +((S.config.gps || {}).maxAccuracy || 150);
      const best = targets.map((x) => ({ ...x, d: haversine(me, x) * 1000 })).sort((a, b) => (a.d - a.r) - (b.d - b.r))[0];
      if (me.acc > Math.max(maxAcc, best.r)) { say(tf('geo.lowacc', { acc: Math.round(me.acc) })); return; }
      if (best.d <= best.r) {
        S.stamps[id] = { t: Date.now(), m: best.point ? 'point' : 'gps', d: Math.round(best.d), a: Math.round(me.acc), pt: best.point || undefined };
        persist(); say(t('pp.added'));
        showStampModal(p);
        if ($('#ppNear') && S.near) $('#ppNear').innerHTML = nearListHTML(S.near); else if ($('#nearSlot')) renderNearSlot();
        if (btn) { btn.classList.add('done'); btn.innerHTML = `${icon('stamp')}<span><strong>${esc(t('pp.have'))}</strong><small>${esc(tf('pp.have.when', { date: fmtShortDate(S.stamps[id].t) }))}</small></span>`; }
      } else {
        say(tf('pp.far', { dist: fmtKm(best.d / 1000), radius: fmtKm(best.r / 1000) }) + (best.label ? ' (' + best.label + ')' : ''));
      }
    } catch (e) { say(geoError(e)); }
    finally { if (btn) btn.disabled = false; }
  }
  function showModal(html, label) {
    const d = document.createElement('div');
    d.className = 'drawer sheet open'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', label || '');
    d.innerHTML = `<div class="scrim" data-dismiss></div><div class="panel" style="text-align:center">${html}<p style="margin:16px 0 0"><button class="btn" data-dismiss>${esc(t('common.ok'))}</button></p></div>`;
    document.body.appendChild(d);
    const prev = document.activeElement;
    d.addEventListener('click', (e) => { if (e.target.closest('[data-dismiss]')) { d.remove(); prev && prev.focus && prev.focus(); } });
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape') { d.remove(); prev && prev.focus && prev.focus(); } });
    setTimeout(() => { const b = $('button.btn', d); b && b.focus(); }, 30);
    return d;
  }
  function showStampModal(p) {
    const n = Object.keys(S.stamps).filter((id) => P(id)).length;
    showModal(`<span class="eyebrow">${esc(t('pp.new'))}</span><div style="width:180px;margin:6px auto">${stampSVG(p)}</div><h2 style="font-size:1.6rem;margin:6px 0">${esc(name(p.id))}</h2><p class="muted">${esc(tf('pp.progress', { n, m: S.places.length }))}</p><p><a href="#/pasaporte" data-dismiss>${esc(t('nav.passport'))} →</a></p>`, t('pp.new'));
  }

  // Lugares cercanos (una sola lectura de ubicación, sin seguimiento)
  async function findNearby() {
    const me = await getPosition();
    const km = +((S.config.gps || {}).nearbyKm || 15);
    const list = S.places.map((p) => {
      const tg = stampTargets(p); const ec = effCoords(p);
      const pts = tg.length ? tg : (ec ? [{ lat: ec.lat, lng: ec.lng, r: 0 }] : []);
      if (!pts.length) return null;
      const best = pts.map((x) => ({ ...x, d: haversine(me, x) * 1000 })).sort((a, b) => a.d - b.d)[0];
      return { id: p.id, d: best.d, within: tg.length > 0 && best.d <= best.r && me.acc <= Math.max(+((S.config.gps || {}).maxAccuracy || 150), best.r) };
    }).filter((x) => x && x.d <= km * 1000).sort((a, b) => a.d - b.d);
    S.near = { t: Date.now(), acc: Math.round(me.acc), list };
    session.set('near', S.near);
    return S.near;
  }
  const nearListHTML = (near) => near.list.length ? `<ul class="nearlist">${near.list.slice(0, 8).map((x) => `<li>${icon('pin')}<div style="min-width:0"><a href="#/lugar/${x.id}"><strong>${esc(name(x.id))}</strong></a><br><small class="muted">${esc(catLabel(effCat(P(x.id))))}</small></div><span class="d">${esc(fmtKm(x.d / 1000))}</span>${x.within && !S.stamps[x.id] ? `<button class="btn small" data-stamp="${x.id}">${esc(t('pp.stampit'))}</button>` : (S.stamps[x.id] ? `<span class="chip">${icon('check')}</span>` : '')}</li>`).join('')}</ul>` : `<p class="muted">${esc(tf('near.none', { km: (S.config.gps || {}).nearbyKm || 15 }))}</p>`;
  async function renderNearSlot() {
    const slot = $('#nearSlot'); if (!slot) return;
    const near = S.near || session.get('near', null);
    if (near) { S.near = near; slot.innerHTML = `<section class="section" style="margin-top:28px"><div class="section-head"><div><span class="eyebrow">${esc(t('near.eyebrow'))}</span><h2 style="font-size:1.6rem">${esc(t('near.title'))}</h2></div><button class="btn small ghost" data-near>${icon('locate')}${esc(t('near.refresh'))}</button></div>${nearListHTML(near)}</section>`; return; }
    let state = 'prompt';
    try { if (navigator.permissions) state = (await navigator.permissions.query({ name: 'geolocation' })).state; } catch { }
    if (!navigator.geolocation || state === 'denied' || store.get('nearDismissed', false)) { slot.innerHTML = ''; return; }
    if (state === 'granted' && !session.get('nearAuto', false)) {
      session.set('nearAuto', true);
      try { await findNearby(); return renderNearSlot(); } catch { slot.innerHTML = ''; return; }
    }
    slot.innerHTML = `<div class="nearcard" style="margin-top:18px">${icon('locate')}<div style="flex:1"><strong>${esc(t('near.ask.t'))}</strong><br><small class="muted">${esc(t('near.ask'))}</small></div><button class="btn small" data-near>${esc(t('near.allow'))}</button><button class="iconbtn" data-neardismiss aria-label="${esc(t('nav.close'))}">${icon('close')}</button></div>`;
  }

  // ---- vista del pasaporte ----
  views.passport = () => {
    const stamped = S.places.filter((p) => S.stamps[p.id]);
    const n = stamped.length, m = S.places.length;
    const C2 = 2 * Math.PI * 36;
    const tab = store.get('ppTab', mainCats()[0]);
    const legacy = [...S.visited].filter((id) => P(id) && !S.stamps[id]);
    const badge = (c) => { const ps = S.places.filter((p) => effCat(p) === c); const k = ps.filter((p) => S.stamps[p.id]).length; return `<div class="b ${k ? '' : 'off'}"><svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true"><path d="M36 4l28 16v32L36 68 8 52V20z" fill="${k ? catColor(c) : 'none'}" stroke="${k ? catColor(c) : 'currentColor'}" stroke-width="2" ${k ? '' : 'stroke-dasharray="4 4"'}/><text x="36" y="42" text-anchor="middle" font-family="Playfair Display, Georgia" font-size="18" fill="${k ? (isLight(catColor(c)) ? '#25211D' : '#F5EFE4') : 'currentColor'}">${k}/${ps.length}</text></svg><strong>${esc(catLabel(c))}</strong>${k === ps.length && ps.length ? `<small>${esc(t('pp.complete'))}</small>` : ''}</div>`; };
    const ps = S.places.filter((p) => effCat(p) === tab);
    return `<section class="ppcover">
      <span class="eyebrow">${esc(t('pp.eyebrow'))}</span><h1 tabindex="-1">${esc(t('nav.passport'))}</h1>
      <div class="stat"><svg width="92" height="92" viewBox="0 0 92 92" role="img" aria-label="${esc(tf('pp.progress', { n, m }))}"><circle cx="46" cy="46" r="36" fill="none" stroke="#8F5644" stroke-width="8"/><circle cx="46" cy="46" r="36" fill="none" stroke="#D4B48C" stroke-width="8" stroke-dasharray="${(C2 * n / Math.max(1, m)).toFixed(1)} ${C2.toFixed(1)}" stroke-linecap="round" transform="rotate(-90 46 46)"/><text x="46" y="53" text-anchor="middle" font-family="Playfair Display, Georgia" font-size="22" fill="#F5EFE4">${n}</text></svg>
      <p>${esc(tf('pp.progress', { n, m }))}<br><small>${esc(t('pp.local'))}</small></p></div></section>
    <div class="actions" style="margin-top:18px"><button class="btn" data-near>${icon('locate')}${esc(t('pp.check'))}</button><a class="btn ghost" href="#/mapa">${icon('map')}${esc(t('nav.map'))}</a></div>
    <div id="ppNear" aria-live="polite">${S.near ? nearListHTML(S.near) : ''}</div>
    <p class="muted" style="font-size:.9rem">${esc(tf('pp.how', { r: (S.config.gps || {}).radius || 300 }))}</p>
    ${legacy.length ? `<p class="notice">${esc(tf('pp.legacy', { n: legacy.length }))}</p>` : ''}
    <section class="section"><h2>${esc(t('pp.badges'))}</h2><div class="badges" tabindex="0" role="region" aria-label="${esc(t('pp.badges'))}">${mainCats().map(badge).join('')}</div></section>
    <section class="section"><h2>${esc(t('pp.pages'))}</h2>
      <div class="tabs" role="tablist">${mainCats().map((c) => `<button role="tab" aria-selected="${c === tab}" data-pptab="${c}">${esc(catLabel(c))}</button>`).join('')}</div>
      <div class="stamps">${ps.map((p) => { const s = S.stamps[p.id]; return `<a class="stamp ${s ? '' : 'off'}" href="#/lugar/${p.id}">${stampSVG(p, { off: !s })}<span class="nm">${esc(name(p.id))}</span><span class="dt">${s ? esc(fmtShortDate(s.t)) : esc(t('pp.nostamp'))}</span></a>`; }).join('')}</div></section>
    <section class="section pp-print-hide"><h2>${esc(t('pp.keep'))}</h2>
      <div class="tiles">
        <div class="tile"><div>${icon('image')}<h3 style="margin-top:12px">${esc(t('pp.souvenir'))}</h3><p>${esc(t('pp.souvenir.text'))}</p></div><div class="actions" style="margin:0"><button class="btn small" id="ppPng">${icon('download')}${esc(t('pp.png'))}</button><button class="btn small ghost" onclick="window.print()">${icon('print')}${esc(t('pp.print'))}</button></div></div>
        <div class="tile"><div>${icon('shield')}<h3 style="margin-top:12px">${esc(t('pp.backup'))}</h3><p>${esc(t('pp.backup.text'))}</p></div><div class="actions" style="margin:0"><button class="btn small" id="ppExport">${icon('download')}${esc(t('pp.export'))}</button><label class="btn small ghost" style="cursor:pointer">${icon('upload')}${esc(t('pp.import'))}<input type="file" id="ppImport" accept="application/json,.json" hidden></label></div>
          <details><summary style="cursor:pointer;font-weight:600;font-size:.9rem">${esc(t('pp.code'))}</summary><p class="muted" style="font-size:.86rem">${esc(t('pp.code.text'))}</p><div class="actions" style="margin:0"><button class="btn small ghost" id="ppCopy">${esc(t('pp.code.copy'))}</button><button class="btn small ghost" id="ppPaste">${esc(t('pp.code.paste'))}</button></div></details></div>
      </div></section>
    <p class="notice">${esc(t('pp.privacy'))}</p>${footer()}`;
  };

  // Respaldo del progreso: archivo JSON o código de texto
  function backupData() {
    const data = { app: 'historias-de-la-pampa', v: 2, created: new Date().toISOString(), stamps: S.stamps, favs: [...S.favs], listened: [...S.listened], routes: [...S.savedRoutes], prefs: S.prefs, lang: S.lang };
    data.check = hash(JSON.stringify(data.stamps) + '|pampa').toString(36);
    return data;
  }
  function applyBackup(data) {
    if (!data || data.app !== 'historias-de-la-pampa' || typeof data.stamps !== 'object') throw new Error('format');
    if (data.check && data.check !== hash(JSON.stringify(data.stamps) + '|pampa').toString(36)) throw new Error('check');
    let added = 0;
    Object.entries(data.stamps || {}).forEach(([id, s]) => { if (!P(id) || !s || !s.t) return; if (!S.stamps[id] || s.t < S.stamps[id].t) { if (!S.stamps[id]) added++; S.stamps[id] = s; } });
    (data.favs || []).forEach((x) => P(x) && S.favs.add(x)); (data.listened || []).forEach((x) => P(x) && S.listened.add(x)); (data.routes || []).forEach((x) => S.savedRoutes.add(x));
    persist();
    return added;
  }
  const toB64 = (s) => btoa(unescape(encodeURIComponent(s)));
  const fromB64 = (s) => decodeURIComponent(escape(atob(s.trim())));
  function download(blob, filename) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

  async function passportPNG() {
    const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    const img = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
    try { await document.fonts.ready; } catch { }
    g.fillStyle = '#F5EFE4'; g.fillRect(0, 0, W, H);
    const topo = await img('assets/textures/topo-light.svg'); if (topo) for (let x = 0; x < W; x += 600) for (let y = 0; y < H; y += 400) g.drawImage(topo, x, y, 600, 400);
    g.fillStyle = '#733F30'; g.fillRect(0, 0, W, 290);
    const logo = await img('assets/logos/hdlp-logo-400.webp'); if (logo) g.drawImage(logo, W - 250, 34, 200, 150);
    g.fillStyle = '#E8D9C4'; g.font = '600 22px Inter, Arial'; g.fillText(t('pp.eyebrow').toUpperCase(), 60, 82);
    g.fillStyle = '#F5EFE4'; g.font = '600 64px "Playfair Display", Georgia'; g.fillText(t('nav.passport'), 60, 160);
    const n = S.places.filter((p) => S.stamps[p.id]).length;
    g.font = '400 28px Inter, Arial'; g.fillStyle = '#EADCC8'; g.fillText(tf('pp.progress', { n, m: S.places.length }), 60, 222);
    g.font = '400 22px Inter, Arial'; g.fillText(fmtDate(new Date().toISOString().slice(0, 10)), 60, 258);
    const cols = 6, cell = 160, x0 = (W - cols * cell) / 2, y0 = 312, rowH = Math.min(148, Math.floor((H - 100 - y0) / Math.ceil(S.places.length / cols)));
    for (let i = 0; i < S.places.length; i++) {
      const p = S.places[i], s = S.stamps[p.id];
      const svg = stampSVG(p, { off: !s, size: 140 });
      const im = await img('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
      const cx = x0 + (i % cols) * cell, cy = y0 + Math.floor(i / cols) * rowH, sz = Math.min(140, rowH - 6);
      if (im) { g.globalAlpha = s ? 1 : .45; g.drawImage(im, cx + (cell - sz) / 2, cy, sz, sz); g.globalAlpha = 1; }
    }
    g.fillStyle = '#5E554C'; g.font = '400 22px Inter, Arial'; g.textAlign = 'center';
    g.fillText(t('app.name') + ' · ' + t('about.initiative'), W / 2, H - 40); g.textAlign = 'left';
    return new Promise((res) => cv.toBlob(res, 'image/png'));
  }
  function initPassport() {
    const ex = $('#ppExport'); if (!ex) return;
    ex.onclick = () => { download(new Blob([JSON.stringify(backupData(), null, 1)], { type: 'application/json' }), `pasaporte-de-la-pampa-${new Date().toISOString().slice(0, 10)}.json`); toast(t('pp.exported')); };
    $('#ppImport').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const n = applyBackup(JSON.parse(await f.text())); toast(tf('pp.imported', { n })); route(); } catch (err) { toast(t('pp.import.error')); } };
    $('#ppCopy').onclick = async () => { const code = toB64(JSON.stringify(backupData())); try { await navigator.clipboard.writeText(code); toast(t('pp.code.copied')); } catch { prompt(t('pp.code'), code); } };
    $('#ppPaste').onclick = () => { const code = prompt(t('pp.code.paste')); if (!code) return; try { const n = applyBackup(JSON.parse(fromB64(code))); toast(tf('pp.imported', { n })); route(); } catch { toast(t('pp.import.error')); } };
    $('#ppPng').onclick = async () => { const b = $('#ppPng'); b.disabled = true; try { const blob = await passportPNG(); if (blob) download(blob, 'pasaporte-de-la-pampa.png'); } finally { b.disabled = false; } };
  }

  // ---------- Memorias de la Pampa ----------
  // Solo se muestran aportes aprobados en el panel (data/memorias.json). No se publica contenido ficticio.
  const memPlace = (m) => (m.place && P(m.place) ? `<a href="#/lugar/${m.place}">${esc(name(m.place))}</a>` : esc(m.placeText || m.place || ''));
  views.memories = (tab = 'fotos') => {
    const items = (S.memorias.items || []).filter((m) => m.status !== 'hidden' && m.consent === true);
    const photos = items.filter((m) => m.type === 'foto' && m.file);
    const stories = items.filter((m) => m.type === 'testimonio' || m.type === 'recuerdo');
    const docs = (S.documents.items || []);
    const form = S.config.memorias && S.config.memorias.formUrl;
    const tabs = [['fotos', t('mem.photos'), photos.length], ['relatos', t('mem.stories'), stories.length], ['archivo', t('mem.archive'), docs.length], ['comparte', t('mem.share'), null]];
    const filter = store.get('memEra', 'all');
    let body = '';
    if (tab === 'fotos') {
      body = photos.length ? `<div class="seg" role="group" aria-label="${esc(t('mem.photos'))}" style="margin-bottom:18px">${['all', 'historical', 'current'].map((k) => `<button data-memera="${k}" aria-pressed="${filter === k}">${esc(t('gallery.filter.' + k))}</button>`).join('')}</div>
        <div class="memgrid">${photos.filter((m) => filter === 'all' || m.era === filter).map((m, i) => `<figure class="memory"><button class="ph" data-memlb="${i}" aria-label="${esc(t('photo.open'))}: ${esc(Lx(m.title) || m.text || '')}"><img src="${esc(m.file)}" alt="${esc(Lx(m.alt) || Lx(m.title) || t('mem.photo'))}" loading="lazy"></button>
          <figcaption><span class="yr">${esc(m.year || '—')}</span><span><strong>${esc(Lx(m.title) || '')}</strong>${m.era ? ` <span class="chip era ${m.era}">${esc(t('photo.' + m.era))}</span>` : ''}<br>${Lx(m.text) ? esc(clip(Lx(m.text), 160)) + '<br>' : ''}<small class="muted">${memPlace(m)}${m.place || m.placeText ? ' · ' : ''}${esc(t('photo.by'))} ${esc(m.author || t('mem.anon'))}${m.license ? ' · ' + esc(m.license) : ''}</small></span></figcaption></figure>`).join('')}</div>`
        : emptyMem(t('mem.photos.empty'));
    } else if (tab === 'relatos') {
      body = stories.length ? `<div class="memgrid">${stories.map((m) => `<article class="quote">${icon('quote')}<blockquote>${esc(Lx(m.text))}</blockquote><p style="margin:0"><strong>${esc(m.author || t('mem.anon'))}</strong>${m.year ? ' · ' + esc(m.year) : ''}<br><small class="muted">${memPlace(m)}${m.recorded ? ' · ' + esc(t('mem.recorded')) + ': ' + esc(fmtDate(m.recorded)) : ''}</small></p>${m.audio ? `<audio controls preload="none" src="${esc(m.audio)}" style="width:100%;margin-top:10px"></audio>` : ''}</article>`).join('')}</div>` : emptyMem(t('mem.stories.empty'));
    } else if (tab === 'archivo') {
      body = `${docs.length ? `<ul class="menulist">${docs.map((d) => `<li><a href="${esc(d.file || d.url || '#')}" target="_blank" rel="noopener">${icon('doc')}<span><strong>${esc(Lx(d.title))}</strong><br><small class="muted">${esc([d.year, d.author, d.source, d.license].filter(Boolean).join(' · '))}</small>${Lx(d.desc) ? `<br><small>${esc(clip(Lx(d.desc), 140))}</small>` : ''}</span></a></li>`).join('')}</ul>` : emptyMem(t('mem.docs.empty'))}
        <div class="panel paper" style="margin-top:18px"><h2 style="font-size:1.4rem">${esc(t('nav.sources'))}</h2><p>${Object.keys(S.sources).length} ${esc(t('home.archive.text'))}</p><a class="btn" href="#/fuentes">${esc(t('mem.sources.all'))}</a></div>`;
    } else {
      body = `<div class="prose"><p class="lead">${esc(t('mem.share.intro'))}</p><ol>${['mem.req.1', 'mem.req.2', 'mem.req.3', 'mem.req.4'].map((k) => `<li>${esc(t(k))}</li>`).join('')}</ol></div>
        ${form ? `<p><a class="btn" href="${esc(form)}" target="_blank" rel="noopener">${icon('upload')}${esc(t('mem.share.btn'))}</a></p><p class="muted" style="font-size:.9rem">${esc(t('mem.share.google'))}</p>` : `<p class="notice">${esc(t('mem.share.soon'))}</p>`}
        <p class="notice ok">${esc(t('mem.share.review'))}</p>`;
    }
    return `<span class="eyebrow">${esc(t('mem.eyebrow'))}</span><h1 tabindex="-1">${esc(t('nav.memories'))}</h1><p class="lead">${esc(t('mem.intro'))}</p>
      <nav class="tabs" aria-label="${esc(t('nav.memories'))}">${tabs.map(([k, l, c]) => `<a href="#/memorias/${k}" ${k === tab ? 'aria-current="page"' : ''}>${esc(l)}${c != null ? ` (${c})` : ''}</a>`).join('')}</nav>${body}${footer()}`;
  };
  const emptyMem = (txt) => `<div class="empty">${icon('camera')}<h3>${esc(t('mem.empty.t'))}</h3><p>${esc(txt)}</p><a class="btn ghost" href="#/memorias/comparte">${esc(t('mem.share'))}</a></div>`;
  function memLightbox(i) {
    const filter = store.get('memEra', 'all');
    const photos = (S.memorias.items || []).filter((m) => m.status !== 'hidden' && m.consent === true && m.type === 'foto' && m.file && (filter === 'all' || m.era === filter));
    LB.open(photos.map((m) => ({ src: m.file, alt: Lx(m.alt) || Lx(m.title) || '', cap: [Lx(m.title), m.year, (m.author ? t('photo.by') + ' ' + m.author : ''), m.license].filter(Boolean).join(' · '), era: m.era })), i);
  }

  // ---------- Actividades educativas ----------
  // Preguntas generadas desde los datos verificados de la aplicación + preguntas propias del panel.
  const shuffle = (a, seed = Math.random) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(seed() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pickN = (arr, n, excl = []) => shuffle(arr.filter((x) => !excl.includes(x))).slice(0, n);
  const yearOf = (d) => { const m = String(d).match(/\d{4}/); return m ? +m[0] : null; };
  function timelineEvents() {
    const out = [];
    S.places.forEach((p) => (C(p.id).timeline || []).forEach((e) => { if (/^\s*\d{4}\s*$/.test(String(e.d)) && e.t && e.t.length > 12) out.push({ id: p.id, d: String(e.d).trim(), y: yearOf(e.d), t: e.t }); }));
    // un hecho por (año, texto) para evitar ambigüedades
    const seen = new Set(); return out.filter((e) => { const k = e.d + '|' + e.t; if (seen.has(k)) return false; seen.add(k); return true; });
  }
  function genQuestions(level) {
    const qs = [];
    const places = S.places.filter((p) => C(p.id).name);
    const cats = mainCats();
    const auto = S.activities.auto !== false;
    if (auto && level === 'facil') {
      shuffle(places).slice(0, 8).forEach((p) => { const ans = catLabel(effCat(p)); qs.push({ q: tf('quiz.cat', { name: name(p.id) }), a: ans, opts: shuffle([ans, ...pickN(cats.map(catLabel), 3, [ans])]), place: p.id }); });
      shuffle(S.routes).slice(0, 4).forEach((r) => { const rc = ((S.content.routes || {})[r.id] || {}); const inR = r.places.filter(P); if (!inR.length) return; const yes = P(inR[Math.floor(Math.random() * inR.length)]); const no = pickN(places.filter((p) => !r.places.includes(p.id) && p.parent !== yes.id), 3).map((p) => name(p.id)); if (no.length < 3) return; qs.push({ q: tf('quiz.route', { route: rc.name || r.id }), a: name(yes.id), opts: shuffle([name(yes.id), ...no]), place: yes.id }); });
    }
    if (auto && level === 'medio') {
      const ev = timelineEvents();
      shuffle(ev).slice(0, 12).forEach((e) => { const years = [...new Set(ev.map((x) => x.d))]; const others = pickN(years.filter((y) => Math.abs(+y - e.y) >= 3), 3); if (others.length < 3) return; qs.push({ q: tf('quiz.year', { name: name(e.id), event: e.t }), a: e.d, opts: shuffle([e.d, ...others]), place: e.id }); });
    }
    if (auto && level === 'dificil') {
      const ev = timelineEvents();
      const counts = {}; ev.forEach((e) => { counts[e.t] = (counts[e.t] || 0) + 1; });
      shuffle(ev.filter((e) => counts[e.t] === 1)).slice(0, 7).forEach((e) => { const others = pickN(places.map((p) => p.id), 3, [e.id]).map(name); qs.push({ q: tf('quiz.which', { event: e.d + ': ' + e.t }), a: name(e.id), opts: shuffle([name(e.id), ...others]), place: e.id }); });
      const her = S.places.filter((p) => p.heritage && p.heritage.decree);
      const decrees = [...new Set(her.map((p) => p.heritage.decree))];
      shuffle(her).slice(0, 4).forEach((p) => { const others = pickN(decrees, 3, [p.heritage.decree]); if (others.length < 3) return; qs.push({ q: tf('quiz.decree', { name: name(p.id) }), a: p.heritage.decree, opts: shuffle([p.heritage.decree, ...others]), place: p.id }); });
    }
    // preguntas propias (panel de administración)
    (S.activities.questions || []).filter((x) => (x.level || 'medio') === level && Lx(x.q) && Array.isArray(x.options) && x.options.length >= 2).forEach((x) => {
      const opts = x.options.map((o) => Lx(o)); const ans = opts[+x.answer || 0];
      qs.push({ q: Lx(x.q), a: ans, opts: shuffle(opts), place: x.place || null, explain: Lx(x.explain) });
    });
    return shuffle(qs).slice(0, 10);
  }
  const Game = { kind: null, level: 'facil', qs: [], i: 0, score: 0, answered: false, cards: [], open: [], moves: 0, matched: 0, t0: 0 };
  views.activities = (kind) => {
    const best = store.get('best', {});
    const lv = (k) => `<button data-level="${k}" aria-pressed="${Game.level === k}">${esc(t('level.' + k))}</button>`;
    if (!kind) return `<span class="eyebrow">${esc(t('act.eyebrow'))}</span><h1 tabindex="-1">${esc(t('nav.activities'))}</h1><p class="lead">${esc(t('act.intro'))}</p>
      <div class="field"><span id="lblLv" style="font-weight:600;display:block;margin-bottom:6px">${esc(t('act.level'))}</span><div class="seg" role="group" aria-labelledby="lblLv">${['facil', 'medio', 'dificil'].map(lv).join('')}</div></div>
      <div class="tiles">
        <a class="tile paper" href="#/actividades/trivia">${icon('book')}<div><h3>${esc(t('act.trivia'))}</h3><p>${esc(t('act.trivia.text'))}</p>${best['trivia-' + Game.level] != null ? `<p class="muted" style="margin-top:6px">${esc(t('act.best'))}: ${best['trivia-' + Game.level]}/10</p>` : ''}</div></a>
        <a class="tile dark" href="#/actividades/memoria">${icon('game')}<div><h3>${esc(t('act.memory'))}</h3><p>${esc(t('act.memory.text'))}</p>${best['memory-' + Game.level] != null ? `<p style="margin-top:6px">${esc(t('act.best'))}: ${best['memory-' + Game.level]} ${esc(t('act.moves'))}</p>` : ''}</div></a>
      </div><p class="notice" style="margin-top:20px">${esc(t('act.verified'))}</p>${footer()}`;
    return `<p><a href="#/actividades">← ${esc(t('nav.activities'))}</a></p><h1 tabindex="-1">${esc(kind === 'trivia' ? t('act.trivia') : t('act.memory'))}</h1>
      <div class="seg" role="group" aria-label="${esc(t('act.level'))}" style="margin-bottom:18px">${['facil', 'medio', 'dificil'].map(lv).join('')}</div>
      <div id="game" class="game" aria-live="polite"></div>${footer()}`;
  };
  function startTrivia() {
    Game.kind = 'trivia'; Game.qs = genQuestions(Game.level); Game.i = 0; Game.score = 0; renderTrivia();
  }
  function renderTrivia() {
    const el = $('#game'); if (!el) return;
    if (!Game.qs.length) { el.innerHTML = `<div class="empty">${icon('book')}<h3>${esc(t('act.none'))}</h3></div>`; return; }
    if (Game.i >= Game.qs.length) {
      const best = store.get('best', {}); const k = 'trivia-' + Game.level; if (best[k] == null || Game.score > best[k]) { best[k] = Game.score; store.set('best', best); }
      el.innerHTML = `<div class="panel paper" style="text-align:center"><span class="eyebrow">${esc(t('act.result'))}</span><p class="q" style="font-size:2.4rem">${Game.score} / ${Game.qs.length}</p><p>${esc(Game.score >= Game.qs.length * .8 ? t('act.great') : t('act.keep'))}</p><div class="actions" style="justify-content:center"><button class="btn" data-game="trivia">${esc(t('act.again'))}</button><a class="btn ghost" href="#/actividades">${esc(t('nav.activities'))}</a></div></div>`; return;
    }
    const q = Game.qs[Game.i]; Game.answered = false;
    el.innerHTML = `<div class="scorebar"><span>${esc(t('act.question'))} ${Game.i + 1} / ${Game.qs.length}</span><span>${esc(t('act.score'))}: ${Game.score}</span></div><div class="progress" style="margin-bottom:22px"><span style="width:${Game.i / Game.qs.length * 100}%"></span></div>
      <p class="q">${esc(q.q)}</p><div class="opts">${q.opts.map((o, k) => `<button data-opt="${k}">${esc(o)}</button>`).join('')}</div><div id="fb" style="margin-top:16px"></div>`;
  }
  function answerTrivia(k) {
    if (Game.answered) return; Game.answered = true;
    const q = Game.qs[Game.i], ok = q.opts[k] === q.a; if (ok) Game.score++;
    $$('#game [data-opt]').forEach((b, j) => { b.disabled = true; if (q.opts[j] === q.a) b.classList.add('ok'); else if (j === +k) b.classList.add('ko'); });
    $('#fb').innerHTML = `<p class="notice ${ok ? 'ok' : 'warn'}"><strong>${esc(ok ? t('act.right') : t('act.wrong'))}</strong> ${esc(t('act.answer'))}: ${esc(q.a)}.${q.explain ? ' ' + esc(q.explain) : ''}${q.place && P(q.place) ? ` <a href="#/lugar/${q.place}">${esc(t('player.place'))}</a>` : ''}</p><button class="btn" data-next>${esc(Game.i + 1 < Game.qs.length ? t('act.next') : t('act.finish'))}</button>`;
    $('[data-next]').focus();
  }
  function memoryPairs(level) {
    const n = { facil: 6, medio: 8, dificil: 10 }[level] || 6;
    let pairs = [];
    if (level === 'facil') {
      // lugar ↔ categoría (una carta por categoría distinta, para que cada par sea único)
      const byCat = {}; shuffle(S.places).forEach((p) => { const c = effCat(p); if (!byCat[c]) byCat[c] = p; });
      pairs = Object.entries(byCat).map(([c, p]) => [name(p.id), catLabel(c), p.id]);
      const ev = timelineEvents(); const used = new Set(pairs.map((x) => x[2]));
      shuffle(ev).forEach((e) => { if (pairs.length < n && !pairs.some((x) => x[0] === e.d) && !used.has(e.id)) { pairs.push([e.d, name(e.id) + ': ' + clip(e.t, 50), e.id]); used.add(e.id); } });
    } else {
      // año ↔ hito (años distintos)
      const ev = shuffle(timelineEvents()); const years = new Set();
      ev.forEach((e) => { if (pairs.length < n && !years.has(e.d)) { years.add(e.d); pairs.push([e.d, (level === 'dificil' ? '' : name(e.id) + ': ') + clip(e.t, level === 'dificil' ? 70 : 50), e.id]); } });
    }
    return pairs.slice(0, n);
  }
  function startMemory() {
    Game.kind = 'memory';
    const pairs = memoryPairs(Game.level);
    Game.cards = shuffle(pairs.flatMap(([a, b, id], k) => [{ k, txt: a, id }, { k, txt: b, id }])).map((c, i) => ({ ...c, i, done: false }));
    Game.open = []; Game.moves = 0; Game.matched = 0; Game.t0 = Date.now(); Game.pairs = pairs; renderMemory();
  }
  function renderMemory() {
    const el = $('#game'); if (!el) return;
    if (!Game.cards.length) { el.innerHTML = `<div class="empty">${icon('game')}<h3>${esc(t('act.none'))}</h3></div>`; return; }
    if (Game.matched === Game.pairs.length) {
      const best = store.get('best', {}); const k = 'memory-' + Game.level; if (best[k] == null || Game.moves < best[k]) { best[k] = Game.moves; store.set('best', best); }
      const secs = Math.round((Date.now() - Game.t0) / 1000);
      el.innerHTML = `<div class="panel paper" style="text-align:center"><span class="eyebrow">${esc(t('act.result'))}</span><p class="q">${esc(tf('act.memory.done', { moves: Game.moves, time: fmtTime(secs) }))}</p><ul style="text-align:left">${Game.pairs.map(([a, b, id]) => `<li><strong>${esc(a)}</strong> — ${esc(b)} <a href="#/lugar/${id}">${esc(t('player.place'))}</a></li>`).join('')}</ul><div class="actions" style="justify-content:center"><button class="btn" data-game="memoria">${esc(t('act.again'))}</button><a class="btn ghost" href="#/actividades">${esc(t('nav.activities'))}</a></div></div>`; return;
    }
    el.innerHTML = `<div class="scorebar"><span>${esc(t('act.moves'))}: ${Game.moves}</span><span>${esc(t('act.pairs'))}: ${Game.matched} / ${Game.pairs.length}</span></div><p class="muted">${esc(t('act.memory.how'))}</p>
      <div class="mgrid">${Game.cards.map((c) => { const up = c.done || Game.open.includes(c.i); return `<button class="mcard ${c.done ? 'done' : ''}" data-card="${c.i}" aria-pressed="${up && !c.done}" aria-label="${up ? esc(c.txt) : esc(t('act.card')) + ' ' + (c.i + 1)}" ${c.done ? 'disabled' : ''}>${up ? esc(c.txt) : ''}</button>`; }).join('')}</div>`;
  }
  function flipCard(i) {
    const c = Game.cards[i]; if (!c || c.done || Game.open.includes(i) || Game.open.length >= 2) return;
    Game.open.push(i); renderMemory();
    if (Game.open.length === 2) {
      Game.moves++;
      const [a, b] = Game.open.map((x) => Game.cards[x]);
      if (a.k === b.k) { a.done = b.done = true; Game.matched++; Game.open = []; setTimeout(() => { renderMemory(); const f = $('#game .mcard:not([disabled])'); f && f.focus(); }, 300); }
      else setTimeout(() => { Game.open = []; renderMemory(); const f = $(`#game [data-card="${b.i}"]`); f && f.focus(); }, 1100);
    }
  }

  // =====================================================================
  // Instalación en la pantalla de inicio (gratuita, opcional, sin cuenta)
  // - Android/Chrome/Edge/Samsung: instalación directa con beforeinstallprompt.
  // - iPhone/iPad: instrucciones visuales (Compartir → Agregar a pantalla de inicio).
  // - Se oculta cuando la app ya está instalada o abierta como app.
  // =====================================================================
  const Install = {
    evt: null,
    ua: navigator.userAgent || '',
    get ios() { return /iPad|iPhone|iPod/.test(this.ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); },
    get android() { return /Android/i.test(this.ua); },
    get inApp() { return /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|TikTok|musical_ly|LinkedInApp|Snapchat/i.test(this.ua); },
    get mobile() { return this.ios || this.android || /Mobi/i.test(this.ua); },
    standalone() {
      try { return ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some((m) => matchMedia(`(display-mode: ${m})`).matches) || navigator.standalone === true; } catch { return navigator.standalone === true; }
    },
    installed() { return this.standalone() || store.get('installed', false) === true; },
    // ¿Mostrar la invitación? En celulares siempre que no esté instalada; en computador solo si el navegador permite instalar.
    canShow() { return !this.installed() && (this.mobile || !!this.evt); },
    dismissed() { const d = store.get('installDismissed', 0); return d && Date.now() - d < 14 * 864e5; },
    refreshUI() {
      $$('[data-install-slot]').forEach((el) => { el.innerHTML = this.cardHTML(el.dataset.installSlot); });
      if (typeof renderNav === 'function' && $('#drawerNav')) renderNav();
      if (/^#\/(mi-espacio|configuracion|descargas)/.test(location.hash || '')) route();
    },
    async open() {
      if (this.evt) {
        const ev = this.evt; this.evt = null;
        try { await ev.prompt(); const r = await ev.userChoice; if (r && r.outcome === 'accepted') { this.done(); return; } } catch (e) { console.warn('install', e); }
        this.refreshUI(); return;
      }
      this.sheet();
    },
    done() {
      store.set('installed', true); this.closeSheet();
      toast(t('inst.done'), 6000); this.refreshUI();
    },
    btn(cls = 'btn') { return `<button class="${cls} instbtn" type="button" data-install>${this.glyph()}<span>${esc(t('inst.btn'))}</span></button>`; },
    glyph() { return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7.5v7m-3-3 3 3 3-3M10 18.5h4"/></svg>'; },
    // Tarjeta para el inicio / Mi espacio. kind: 'home' | 'me'
    cardHTML(kind) {
      if (!this.canShow() || (kind === 'home' && this.dismissed())) {
        if (kind === 'home' && this.standalone() && !store.get('offlineTip', false)) {
          return `<aside class="installcard tip" aria-labelledby="offTipT"><div class="ictext"><h2 id="offTipT">${esc(t('inst.offline.title'))}</h2><p>${esc(t('inst.offline.text'))}</p>
            <div class="actions"><a class="btn" href="#/descargas" data-offtip>${icon('download')}${esc(t('inst.offline.go'))}</a><button class="textlink" type="button" data-offtip>${esc(t('inst.later'))}</button></div></div></aside>`;
        }
        return '';
      }
      return `<aside class="installcard" aria-labelledby="instT-${kind}">
        <img class="icimg" src="assets/icons/icon-192.png" alt="" width="72" height="72">
        <div class="ictext"><h2 id="instT-${kind}">${esc(t('inst.card.title'))}</h2><p>${esc(t('inst.card.text'))}</p>
        <div class="actions">${this.btn('btn')}${kind === 'home' ? `<button class="textlink" type="button" data-install-later>${esc(t('inst.later'))}</button>` : ''}</div>
        <p class="small muted">${esc(t('inst.free'))}</p></div></aside>`;
    },
    steps() {
      const sv = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
      const SHARE = sv('<path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/>');
      const DOTS = sv('<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>');
      const ADD = sv('<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M12 8.5v7M8.5 12h7"/>');
      const OK = sv('<path d="m5 12.5 4.5 4.5L19 7.5"/>');
      const MENU = sv('<circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/>');
      const DL = this.glyph().replace('class="icon" ', '');
      if (this.ios) return [
        [SHARE, t('inst.ios.1'), t('inst.ios.1b').replace('{dots}', '⋯')],
        [ADD, t('inst.ios.2'), t('inst.ios.2b')],
        [OK, t('inst.ios.3'), t('inst.ios.3b')],
      ].map((s, i) => ({ n: i + 1, ic: i === 0 ? SHARE : s[0], alt: i === 0 ? DOTS : '', title: s[1], text: s[2] }));
      return [
        [MENU, t('inst.and.1'), t('inst.and.1b')],
        [DL, t('inst.and.2'), t('inst.and.2b')],
        [OK, t('inst.and.3'), t('inst.and.3b')],
      ].map((s, i) => ({ n: i + 1, ic: s[0], alt: '', title: s[1], text: s[2] }));
    },
    sheet() {
      const root = $('#installRoot'); if (!root) return;
      const st = this.steps();
      const where = this.ios ? t('inst.ios.where') : t('inst.and.where');
      root.innerHTML = `<div class="instsheet" role="dialog" aria-modal="true" aria-labelledby="isTitle">
        <div class="scrim" data-install-close></div>
        <div class="panel">
          <button class="iconbtn close" type="button" data-install-close aria-label="${esc(t('inst.close'))}"><svg class="icon" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
          <div class="ishead"><img src="assets/icons/apple-touch-icon-180.png" alt="" width="64" height="64"><div><h2 id="isTitle">${esc(t('inst.sheet.title'))}</h2><p class="muted">${esc(where)}</p></div></div>
          ${this.inApp ? `<p class="notice warn">${esc(t('inst.inapp'))}</p>` : ''}
          <ol class="isteps">${st.map((s) => `<li><span class="isnum" aria-hidden="true">${s.n}</span><span class="isic" aria-hidden="true">${s.ic}${s.alt ? `<span class="isalt">${s.alt}</span>` : ''}</span><span class="istext"><strong>${esc(s.title)}</strong><span>${esc(s.text)}</span></span></li>`).join('')}</ol>
          <figure class="ispreview" aria-hidden="true"><div class="isphone"><span></span><span></span><span></span><span class="me"><img src="assets/icons/apple-touch-icon-180.png" alt="" width="48" height="48"><small>Historias…</small></span></div></figure>
          <p class="small muted">${esc(t('inst.free'))} ${esc(t('inst.updates'))}</p>
          <div class="actions"><button class="btn" type="button" data-install-close>${esc(t('inst.understood'))}</button></div>
        </div></div>`;
      this.lastFocus = document.activeElement;
      document.documentElement.classList.add('noscroll');
      setTimeout(() => { const b = $('.instsheet .close'); b && b.focus(); }, 30);
    },
    closeSheet() {
      const root = $('#installRoot'); if (!root || !root.innerHTML) return;
      root.innerHTML = ''; document.documentElement.classList.remove('noscroll');
      if (this.lastFocus && this.lastFocus.isConnected) this.lastFocus.focus();
    },
    async checkRelated() {
      // Chrome (Android) puede confirmar si esta misma app web ya está instalada.
      try { if (navigator.getInstalledRelatedApps) { const l = await navigator.getInstalledRelatedApps(); if (l && l.length) { store.set('installed', true); this.refreshUI(); } } } catch { }
    },
    init() {
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault(); this.evt = e; S.deferredInstall = e;
        if (store.get('installed', false) && !this.standalone()) store.set('installed', false); // se desinstaló
        this.refreshUI();
      });
      window.addEventListener('appinstalled', () => { this.evt = null; S.deferredInstall = null; this.done(); });
      if (this.standalone()) store.set('installed', true);
      try { matchMedia('(display-mode: standalone)').addEventListener('change', () => this.refreshUI()); } catch { }
      document.addEventListener('click', (e) => {
        const el = e.target.closest('[data-install],[data-install-close],[data-install-later],[data-offtip]'); if (!el) return;
        if (el.hasAttribute('data-install')) { e.preventDefault(); e.stopImmediatePropagation(); closeDrawers(); this.open(); }
        else if (el.hasAttribute('data-install-close')) this.closeSheet();
        else if (el.hasAttribute('data-install-later')) { store.set('installDismissed', Date.now()); this.refreshUI(); }
        else if (el.hasAttribute('data-offtip')) { store.set('offlineTip', true); if (el.tagName === 'BUTTON') this.refreshUI(); }
      }, true);
      document.addEventListener('keydown', (e) => {
        const sh = $('.instsheet'); if (!sh) return;
        if (e.key === 'Escape') { e.stopImmediatePropagation(); this.closeSheet(); }
        if (e.key === 'Tab') { const f = $$('button, a[href]', sh); const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
      }, true);
      this.checkRelated();
    },
  };

  // ---------- enrutador ----------
  function route() {
    const h = decodeURIComponent((location.hash || '#/').slice(1));
    const parts = h.split('/').filter(Boolean);
    let html, after;
    const [a, b] = parts;
    let key = a || 'home';
    switch (a) {
      case undefined: html = views.home(); after = () => { fillCredits($('#main')); renderNearSlot(); }; break;
      case 'explorar': html = views.explore(); break;
      case 'categoria': html = views.category(b); break;
      case 'lugar': html = views.place(b); after = () => { initMiniMap(b); fillCredits($('#main')); }; break;
      case 'mapa': html = views.map(); after = initMapView; break;
      case 'rutas': html = views.routes(); break;
      case 'ruta': html = views.route(b); after = () => initRouteMap(b); break;
      case 'audioguias': html = views.audio(); break;
      case 'galeria': html = views.gallery(); after = initGallery; break;
      case 'favoritos': html = views.favorites(); break;
      case 'mi-espacio': html = views.me(); break;
      case 'pasaporte': html = views.passport(); after = initPassport; break;
      case 'memorias': html = views.memories(b || 'fotos'); break;
      case 'actividades': html = views.activities(b); after = () => { if (b === 'trivia') startTrivia(); if (b === 'memoria') startMemory(); }; break;
      case 'descargas': html = views.offline(); after = initOffline; break;
      case 'visitantes': html = views.visitors(); break;
      case 'acerca': html = views.about(); break;
      case 'fuentes': html = views.sources(); break;
      case 'configuracion': html = views.settings(); break;
      case 'buscar': html = views.search(parts.slice(1).join('/')); after = () => { const q = $('#q'); q && q.focus(); }; break;
      default: html = views.notfound(); key = 'notfound';
    }
    if (S.map) { try { S.map.remove(); } catch { } S.map = null; }
    document.documentElement.dataset.route = key;
    const main = $('#main'); main.innerHTML = html; renderNav(); closeDrawers();
    window.scrollTo(0, 0); onScroll(); setVW();
    const h1 = main.querySelector('h1'); if (h1 && route.count++) h1.focus({ preventScroll: true });
    document.title = (h1 && key !== 'home' ? h1.textContent + ' · ' : '') + 'Historias de la Pampa';
    after && setTimeout(after, 0);
  }
  route.count = 0;
  function setVW() { document.documentElement.style.setProperty('--vw', document.documentElement.clientWidth / 100 + 'px'); }
  function onScroll() { $('#header').classList.toggle('scrolled', window.scrollY > 40); }

  function initMiniMap(id) {
    const p = P(id); if (!p || !p.coords || !$('#minimap')) return;
    const m = makeMap('minimap', { center: [p.coords.lat, p.coords.lng], zoom: p.coords.precision === 'general' ? 9 : 12 });
    if (!m) { $('#minimap').outerHTML = schematic([p]); return; }
    S.map = m;
    if (p.coords.precision === 'general') L.circle([p.coords.lat, p.coords.lng], { radius: 6000, color: catColor(effCat(p)), dashArray: '6 6' }).addTo(m);
    else L.marker([p.coords.lat, p.coords.lng], { icon: markerIcon(p), alt: name(id) }).addTo(m);
  }
  function initRouteMap(id) {
    const r = S.routes.find((x) => x.id === id); if (!r || !$('#routemap')) return;
    const pts = r.places.map(P).filter((p) => p && p.coords);
    const m = makeMap('routemap'); if (!m) { $('#routemap').outerHTML = schematic(pts); return; }
    S.map = m;
    const ll = pts.map((p) => [p.coords.lat, p.coords.lng]);
    pts.forEach((p) => L.marker([p.coords.lat, p.coords.lng], { icon: markerIcon(p), alt: name(p.id) }).bindPopup(popupHTML(p)).addTo(m));
    L.polyline(ll, { color: '#9A5432', dashArray: '8 8', weight: 3 }).addTo(m);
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
  // MP3 profesional si existe para el idioma (assets/audio/<lugar>/<idioma>.mp3); si no, voz del dispositivo.
  const Player = {
    id: null, chunks: [], display: [], idx: 0, times: null, loadTok: 0, starts: [], total: 0, playing: false, mode: 'tts', audio: null, token: 0, chunkStart: 0, estTotal: 0, voice: null,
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
    onLang() { if (this.id) { const id = this.id, was = this.playing; this.load(id); if (was) this.play(); } },
    build(id) {
      const chs = narration(id); this.chunks = []; this.display = [];
      chs.forEach((ch) => { const parts = speakable((ch.t ? ch.t + '. ' : '') + ch.b, S.lang).replace(/\.\.\s/, '. ').split(/(?<=[.!?…])\s+/); let buf = '';
        parts.forEach((s) => { if ((buf + ' ' + s).length > 230 && buf) { this.chunks.push(buf.trim()); buf = s; } else buf += ' ' + s; }); if (buf.trim()) this.chunks.push(buf.trim()); });
      // texto visible de cada fragmento (sin las adaptaciones de pronunciación)
      chs.forEach((ch) => { const parts = ((ch.t ? ch.t + '. ' : '') + ch.b).split(/(?<=[.!?…])\s+/); let buf = '';
        parts.forEach((s) => { if ((buf + ' ' + s).length > 230 && buf) { this.display.push(buf.trim()); buf = s; } else buf += ' ' + s; }); if (buf.trim()) this.display.push(buf.trim()); });
      if (this.display.length !== this.chunks.length) this.display = this.chunks.slice();
      this.starts = []; let n = 0; this.chunks.forEach((c) => { this.starts.push(n); n += c.length; }); this.total = n;
      this.estTotal = words(chs) / 145 * 60;
    },
    load(id) {
      this.stop(true); this.id = id; const p = P(id), li = langInfo();
      const src = Photos.main(id) || p.photo;
      $('#plTitle').textContent = name(id); $('#plTitle2').textContent = name(id); $('#plSub').textContent = `${li.label} · ${catLabel(effCat(p))}`;
      const art = $('#plArt'); if (src) { art.hidden = false; art.src = src; art.alt = ''; art.onerror = function () { this.hidden = true; }; } else { art.hidden = true; }
      $('#plBigArt').innerHTML = src ? `<img src="${esc(src)}" alt="${esc(t('photo.alt').replace('{name}', name(id)))}" onerror="HDLPimgErr(this,'${id}')">` : coverHTML(p, true);
      $('#plPlace').href = '#/lugar/' + id;
      $('#plLangs').innerHTML = LANGS.map((l) => `<button data-plang="${l.code}" aria-pressed="${l.code === S.lang}" lang="${l.tag}" title="${esc(l.label)}">${l.code.toUpperCase()}${audioFile(p, l.code) ? ' ♪' : ''}</button>`).join('');
      $('#player').classList.add('show'); $('#plSpeed').value = String(S.prefs.rate);
      const file = audioFile(p, S.lang);
      const msg = [];
      this.build(id);
      if (file) {
        this.mode = 'file'; this.audio = this.audio || new Audio(); this.audio.src = file; this.audio.preload = 'metadata'; this.audio.playbackRate = S.prefs.rate;
        const dl = $('#plDownload'); dl.hidden = false; dl.href = file; dl.setAttribute('download', `${id}-${S.lang}.mp3`);
        this.audio.ontimeupdate = () => this.progress(); this.audio.onended = () => this.finish();
        this.audio.onloadedmetadata = () => this.progress();
        this.audio.onerror = () => { if (this.mode === 'file') { $('#plMsg').textContent = t('audio.fileerror'); this.mode = 'tts'; this.prepareTTS(li); } };
        const tj = Photos.timingURL(id, S.lang);
        $('#plSource').textContent = t(tj ? 'audio.synth' : 'audio.pro');
        this.times = null; const lt = ++this.loadTok;
        if (tj) fetch(tj).then((r) => (r.ok ? r.json() : null)).then((j) => {
          if (lt !== this.loadTok || !j) return;
          const n = narration(id).length;
          if (Array.isArray(j.parrafos) && j.parrafos.length === n) { this.times = j.parrafos; this.renderTranscript(); this.progress(); }
          $('#plSource').textContent = t(j.fuente === 'sintetica' ? 'audio.synth' : 'audio.pro');
        }).catch(() => { });
      } else {
        this.mode = 'tts'; $('#plDownload').hidden = true; this.prepareTTS(li, msg);
      }
      $('#plMsg').textContent = msg.join(' ');
      this.renderTranscript();
      this.idx = 0; this.progress(); this.setPlaying(false);
    },
    prepareTTS(li, msg = []) {
      $('#plSource').textContent = t('audio.tts');
      if (!this.supported) msg.push(t('player.unsupported'));
      else { this.voice = this.bestVoice(li); if (!this.voice) msg.push(t('player.novoice')); else { msg.push(t('player.voice') + ': ' + this.voice.name + '.'); if (!this.voice.localService) msg.push(t('player.onlinevoice')); if (!/natural|neural|premium|enhanced|mejorad|wavenet|siri/i.test(this.voice.name)) msg.push(t('player.voicehint')); } }
      $('#plMsg').textContent = msg.join(' ');
    },
    renderTranscript() {
      const box = $('#plTranscript');
      const item = (txt, i) => `<p data-chunk="${i}" tabindex="0" class="${i === this.idx ? 'cur' : ''}"${i === this.idx ? ' aria-current="true"' : ''}>${esc(txt)}</p>`;
      if (this.mode === 'file') {
        // con los tiempos de cada párrafo, el texto acompaña la narración; sin ellos, se muestra completo
        if (this.times) { box.innerHTML = narration(this.id).map((ch, i) => item(ch.b, i)).join(''); box.classList.add('sync'); return; }
        box.classList.remove('sync');
        box.innerHTML = narration(this.id).map((ch) => `${ch.t ? `<p class="cur"><strong>${esc(ch.t)}</strong></p>` : ''}<p class="cur">${esc(ch.b)}</p>`).join(''); return;
      }
      box.classList.add('sync');
      box.innerHTML = this.display.map((c, i) => item(c, i)).join('');
    },
    markChunk(follow) {
      if (this.mode === 'file' && !this.times) return;
      $$('#plTranscript [data-chunk]').forEach((p) => { const on = +p.dataset.chunk === this.idx; p.classList.toggle('cur', on); if (on) p.setAttribute('aria-current', 'true'); else p.removeAttribute('aria-current');
        if (on && follow && $('#player').classList.contains('expanded') && !p.contains(document.activeElement)) p.scrollIntoView({ block: 'nearest', behavior: S.prefs.motion ? 'auto' : 'smooth' }); });
    },
    toggle() { if (this.playing) this.pause(); else this.play(); },
    play() {
      if (!this.id) return;
      if (this.mode === 'file') { this.audio.play().then(() => this.setPlaying(true)).catch(() => { $('#plMsg').textContent = t('audio.fileerror'); }); return; }
      if (!this.supported || !this.voice) { $('#plMsg').textContent = !this.supported ? t('player.unsupported') : t('player.novoice'); return; }
      if (this.idx >= this.chunks.length) this.idx = 0;
      this.setPlaying(true); this.speak();
    },
    speak() {
      const tok = ++this.token; speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(this.chunks[this.idx]);
      u.lang = this.voice.lang; u.voice = this.voice; u.rate = S.prefs.rate; u.pitch = 1;
      u.onend = () => { if (tok !== this.token) return; this.idx++; this.markChunk(); if (this.idx < this.chunks.length) this.speak(); else this.finish(); };
      u.onerror = (e) => { if (tok !== this.token || e.error === 'interrupted' || e.error === 'canceled') return; this.idx++; if (this.idx < this.chunks.length) this.speak(); else this.finish(); };
      this.chunkStart = performance.now(); this.markChunk();
      setTimeout(() => { if (tok === this.token) speechSynthesis.speak(u); }, 60);
      clearInterval(this.tick); this.tick = setInterval(() => this.progress(), 400);
    },
    pause() { if (this.mode === 'file') { this.audio.pause(); this.setPlaying(false); return; } this.token++; speechSynthesis.cancel(); clearInterval(this.tick); this.setPlaying(false); $('#plStatus').textContent = t('player.pause'); },
    stop(silent) { this.token++; if (this.supported) speechSynthesis.cancel(); if (this.audio) { this.audio.pause(); try { this.audio.currentTime = 0; } catch { } } clearInterval(this.tick); this.idx = 0; this.setPlaying(false); if (!silent) { this.progress(); $('#plStatus').textContent = t('player.stop'); this.markChunk(); } },
    restart() { if (this.mode === 'file') { this.audio.currentTime = 0; this.audio.play(); this.setPlaying(true); return; } this.idx = 0; this.play(); },
    jump(d) {
      if (this.mode === 'file') { this.audio.currentTime = Math.max(0, this.audio.currentTime + d * 15); return; }
      this.idx = Math.max(0, Math.min(this.chunks.length - 1, this.idx + d)); this.markChunk(); if (this.playing) this.speak(); else this.progress();
    },
    goChunk(i) {
      if (this.mode === 'file') { if (!this.times || !this.audio) return; this.idx = Math.max(0, Math.min(this.times.length - 1, i)); this.audio.currentTime = this.times[this.idx]; this.markChunk(); if (!this.playing) this.play(); return; } this.idx = Math.max(0, Math.min(this.chunks.length - 1, i)); this.markChunk(); if (this.playing) this.speak(); else this.play(); },
    seekFrac(f) {
      if (this.mode === 'file') { if (this.audio.duration) this.audio.currentTime = f * this.audio.duration; return; }
      const target = f * this.total; let i = 0; while (i < this.starts.length - 1 && this.starts[i + 1] <= target) i++; this.idx = i; this.markChunk(); if (this.playing) this.speak(); else this.progress();
    },
    setRate(r) { S.prefs.rate = r; persist(); if (this.mode === 'file' && this.audio) this.audio.playbackRate = r; else if (this.playing) this.speak(); this.progress(); $('#plSpeed').value = String(r); },
    finish() { clearInterval(this.tick); this.setPlaying(false); this.idx = this.chunks.length; this.progress(); if (this.id) { S.listened.add(this.id); persist(); } $('#plStatus').textContent = '✓ ' + t('player.listened'); },
    progress() {
      let frac = 0, total = 0, el = 0;
      if (this.mode === 'file' && this.audio) {
        total = this.audio.duration || 0; el = this.audio.currentTime || 0; frac = total ? el / total : 0;
        if (this.times) { let k = 0; for (let i = 0; i < this.times.length; i++) if (el >= this.times[i] - 0.05) k = i; if (k !== this.idx) { this.idx = k; this.markChunk(this.playing); } }
      }
      else if (this.chunks.length) {
        total = this.estTotal / (S.prefs.rate || 1);
        const base = this.idx >= this.chunks.length ? this.total : this.starts[this.idx];
        let within = 0; if (this.playing && this.idx < this.chunks.length) { const chLen = this.chunks[this.idx].length; const chDur = (chLen / this.total) * total; within = Math.min(chLen * 0.95, ((performance.now() - this.chunkStart) / 1000 / Math.max(chDur, .5)) * chLen); }
        frac = Math.min(1, (base + within) / this.total); el = frac * total;
      }
      ['', '2'].forEach((s) => {
        $('#plFill' + s).style.width = (frac * 100).toFixed(1) + '%'; const bar = $('#plBar' + s); bar.setAttribute('aria-valuenow', Math.round(frac * 100)); bar.setAttribute('aria-valuetext', fmtTime(el) + ' / ' + fmtTime(total));
        $('#plElapsed' + s).textContent = fmtTime(el); $('#plTotal' + s).textContent = (this.mode === 'tts' ? '≈ ' : '') + fmtTime(total);
        $('#plTotal' + s).title = this.mode === 'tts' ? t('player.estimated') : '';
      });
      if (frac > 0.85 && this.id && !S.listened.has(this.id)) { S.listened.add(this.id); persist(); }
    },
    setPlaying(on) {
      this.playing = on; $('#player').classList.toggle('playing', on);
      const lbl = on ? t('player.pause') : (this.idx > 0 && this.idx < this.chunks.length ? t('player.resume') : t('player.play'));
      ['', '2'].forEach((s) => { $('#plPlayIcon' + s).innerHTML = on ? ICONS.pause : ICONS.play; $('#plPlay' + s).setAttribute('aria-label', lbl); $('#plPlay' + s).title = lbl; });
      if (on) $('#plStatus').textContent = '';
    },
    expand() { $('#player').classList.add('expanded'); document.body.classList.add('player-open'); this.lastFocus = document.activeElement; setTimeout(() => $('#plCollapse').focus(), 30); },
    collapse() { $('#player').classList.remove('expanded'); document.body.classList.remove('player-open'); const f = this.lastFocus; f && f.focus && document.contains(f) ? f.focus() : $('#plExpand').focus(); },
    close() { this.stop(true); $('#player').classList.remove('show', 'expanded'); document.body.classList.remove('player-open'); this.id = null; }
  };

  // ---------- pantalla de bienvenida ----------
  function showWelcome() {
    const root = $('#welcomeRoot');
    const sel = S.lang || (LANGS.find((l) => (navigator.language || 'es').toLowerCase().startsWith(l.code)) || LANGS[0]).code;
    root.innerHTML = `<div class="welcome" role="dialog" aria-modal="true" aria-labelledby="wTitle">
      <div class="inner">
        <h1 id="wTitle" class="sr-only">${esc(t('app.name'))} – ${esc(t('app.descriptor'))}</h1>
        <img class="logo" src="assets/logos/hdlp-logo-800.webp" srcset="assets/logos/hdlp-logo-400.webp 400w, assets/logos/hdlp-logo-800.webp 800w, assets/logos/hdlp-logo-full.webp 1365w" sizes="(max-width: 520px) 80vw, 420px" alt="${esc(t('app.name'))}. ${esc(t('app.descriptor'))}. ${esc(t('app.slogan'))}" width="640" height="480">
        <p class="intro"><strong>${esc(t('home.title'))}</strong>${esc(t('welcome.intro'))}</p>
        <div role="group" aria-label="${esc(t('welcome.choose'))}" style="width:100%"><p style="margin:.2em 0 .6em;font-weight:600">${esc(t('welcome.choose'))}</p><div class="langs">${LANGS.map((l) => `<button lang="${l.tag}" data-wlang="${l.code}" aria-pressed="${l.code === sel}"><span aria-hidden="true">${l.flag}</span>${l.label}</button>`).join('')}</div></div>
        <button class="btn start" id="wStart">${esc(t('welcome.start'))}</button>
        ${Install.canShow() ? `<div class="winstall"><p>${esc(t('inst.welcome'))}</p><button class="btn ghost instbtn" type="button" id="wInstall">${Install.glyph()}<span>${esc(t('inst.btn'))}</span></button></div>` : ''}
        <div class="pw"><span class="pwbadge"><img src="assets/logos/phaxsi-warmi-600.webp" alt="Phaxsi Warmi" width="77" height="34"></span><span>${esc(t('welcome.credit'))}</span></div>
      </div></div>`;
    $$('[data-wlang]', root).forEach((b) => b.onclick = async () => { await setLang(b.dataset.wlang, false); showWelcome(); $(`[data-wlang="${b.dataset.wlang}"]`).focus(); });
    $('#wStart').onclick = async () => { if (!S.lang) await setLang(sel, false); store.set('welcomed', true); root.innerHTML = ''; route(); $('#main').focus(); };
    const wi = $('#wInstall'); if (wi) wi.onclick = async () => { if (!S.lang) await setLang(sel, false); store.set('welcomed', true); root.innerHTML = ''; route(); Install.open(); };
    setTimeout(() => { const b = $('#wStart'); b && b.focus({ preventScroll: true }); }, 50);
  }

  // ---------- eventos globales ----------
  function share(id) {
    const url = location.href.split('#')[0] + '#/lugar/' + id; const title = name(id);
    if (navigator.share) navigator.share({ title, text: title + ' – Historias de la Pampa', url }).catch(() => { });
    else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast(t('place.shared')), () => prompt('URL', url));
    else prompt('URL', url);
  }
  function shareApp() {
    const url = SITE.domains.includes(location.hostname.toLowerCase()) ? SITE.url : location.href.split('#')[0];
    if (navigator.share) navigator.share({ title: 'Historias de la Pampa', text: t('share.app.text'), url }).catch(() => { });
    else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast(t('share.app.copied')), () => prompt('URL', url));
    else prompt('URL', url);
  }
  function bind() {
    window.addEventListener('hashchange', route);
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('click', async (e) => {
      const el = e.target.closest('button, a, p[data-chunk]'); if (!el) return;
      const d = el.dataset;
      if (el.hasAttribute('data-close')) { if (el.closest('#lightbox')) { LB.close(); return; } closeDrawers(); return; }
      if (d.chunk !== undefined && el.closest('#plTranscript')) { Player.goChunk(+d.chunk); return; }
      if (d.gal) { placeGallery(d.gal, +d.gi || 0); return; }
      if (el.classList.contains('lbnav')) { LB.go(+d.dir); return; }
      if (d.galfilter) { store.set('galFilter', d.galfilter); $$('[data-galfilter]').forEach((b) => b.setAttribute('aria-pressed', b === el)); const g = $('#photoGal'); if (g) g.dataset.filter = d.galfilter; return; }
      if (d.memera) { store.set('memEra', d.memera); route(); return; }
      if (d.memlb !== undefined) { memLightbox(+d.memlb); return; }
      if (d.listen) { Player.load(d.listen); Player.play(); return; }
      if (d.transcript) { if (Player.id !== d.transcript) Player.load(d.transcript); Player.expand(); return; }
      if (d.listenRoute) { const r = S.routes.find((x) => x.id === d.listenRoute); if (r) { Player.load(r.places[0]); Player.play(); } return; }
      if (d.plang) { await setLang(d.plang); return; }
      if (d.fav) { S.favs.has(d.fav) ? S.favs.delete(d.fav) : S.favs.add(d.fav); persist(); route(); return; }
      if (d.stamp) { e.preventDefault(); stampHere(d.stamp, el.classList.contains('stampbtn') ? el : null); return; }
      if (d.near !== undefined) {
        const tgt = $('#ppNear') || $('#nearSlot'); el.disabled = true; if (tgt) tgt.innerHTML = `<p class="muted"><span class="spinner"></span> ${esc(t('geo.locating'))}</p>`;
        try { await findNearby(); if ($('#ppNear')) $('#ppNear').innerHTML = nearListHTML(S.near); else renderNearSlot(); }
        catch (err) { if (tgt) tgt.innerHTML = `<p class="notice warn">${esc(geoError(err))}</p>`; }
        el.disabled = false; return;
      }
      if (d.neardismiss !== undefined) { store.set('nearDismissed', true); renderNearSlot(); return; }
      if (d.pptab) { store.set('ppTab', d.pptab); route(); return; }
      if (d.level) { Game.level = d.level; const k = (location.hash.split('/')[2] || ''); if (k) { $$('[data-level]').forEach((b) => b.setAttribute('aria-pressed', b === el)); k === 'trivia' ? startTrivia() : startMemory(); } else route(); return; }
      if (d.opt !== undefined) { answerTrivia(+d.opt); return; }
      if (d.next !== undefined) { Game.i++; renderTrivia(); const f = $('#game [data-opt]'); f && f.focus(); return; }
      if (d.game) { d.game === 'trivia' ? startTrivia() : startMemory(); return; }
      if (d.card !== undefined) { flipCard(+d.card); return; }
      if (d.open) { const det = document.getElementById(d.open); if (det) { det.open = true; } return; }
      if (d.share) { share(d.share); return; }
      if (d.shareapp !== undefined) { shareApp(); return; }
      if (d.saveroute) { S.savedRoutes.has(d.saveroute) ? S.savedRoutes.delete(d.saveroute) : S.savedRoutes.add(d.saveroute); persist(); route(); return; }
      if (d.dlroute) { const r = S.routes.find((x) => x.id === d.dlroute); toast(t('dl.progress')); await runDownload(buildSelection({ langs: [S.lang], places: r.places, photos: true, mp3: true })); toast(t('dl.done')); return; }
      if (d.loco) { store.set('locoFilter', d.loco); route(); return; }
      if (d.setlang) { closeDrawers(); await setLang(d.setlang); return; }
      if (d.theme && el.closest('.seg')) { S.prefs.theme = d.theme; persist(); applyPrefs(); route(); return; }
      if (d.scale) { S.prefs.scale = +d.scale; persist(); applyPrefs(); route(); return; }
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
    $('#menuBtnDesk').onclick = () => openDrawer('#drawer');
    $('#langBtn').onclick = openLang;
    document.addEventListener('keydown', (e) => {
      const lbOpen = $('#lightbox').classList.contains('open');
      const ch = e.target.closest && e.target.closest('#plTranscript [data-chunk]');
      if (ch && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); Player.goChunk(+ch.dataset.chunk); return; }
      if (e.key === 'Escape') { if (lbOpen) LB.close(); else if ($('#player').classList.contains('expanded')) Player.collapse(); else closeDrawers(); }
      if (lbOpen && e.key === 'ArrowRight') LB.go(1);
      if (lbOpen && e.key === 'ArrowLeft') LB.go(-1);
    });
    // deslizar con el dedo en el visor
    (() => { const lb = $('#lightbox'); let x0 = null, y0 = null;
      lb.addEventListener('touchstart', (e) => { if (e.touches.length === 1) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
      lb.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) LB.go(dx < 0 ? 1 : -1); x0 = null; }, { passive: true });
      lb.addEventListener('click', (e) => { if (e.target === lb) LB.close(); }); })();
    // reproductor
    $('#plPlay').onclick = () => Player.toggle(); $('#plPlay2').onclick = () => Player.toggle();
    $('#plStop').onclick = () => Player.stop(); $('#plRestart').onclick = () => Player.restart();
    $('#plBack').onclick = () => Player.jump(-1); $('#plFwd').onclick = () => Player.jump(1);
    $('#plClose').onclick = () => Player.close(); $('#plClose2').onclick = () => Player.close();
    $('#plExpand').onclick = () => Player.expand(); $('#plCollapse').onclick = () => Player.collapse();
    $('#plPlace').addEventListener('click', () => Player.collapse());
    $('#plSpeed').onchange = (e) => Player.setRate(+e.target.value);
    ['plBar', 'plBar2'].forEach((id) => { const bar = $('#' + id); bar.onclick = (e) => { const r = bar.getBoundingClientRect(); Player.seekFrac((e.clientX - r.left) / r.width); }; bar.onkeydown = (e) => { if (e.key === 'ArrowRight') Player.jump(1); if (e.key === 'ArrowLeft') Player.jump(-1); }; });
    if (Player.supported) speechSynthesis.onvoiceschanged = () => { if (Player.id && Player.mode === 'tts' && !Player.playing) Player.load(Player.id); if ((location.hash || '').startsWith('#/configuracion')) route(); };
    // conexión
    window.addEventListener('online', () => toast(t('toast.online'))); window.addEventListener('offline', () => toast(t('toast.offline')));
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyPrefs);
  }

  function registerSW() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    navigator.serviceWorker.register('sw.js').then((reg) => {
      // Actualizaciones automáticas: se busca una versión nueva al abrir y al volver a la app (máx. 1 vez por hora).
      let last = Date.now();
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && navigator.onLine && Date.now() - last > 36e5) { last = Date.now(); reg.update().catch(() => { }); } });
      reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast(t('toast.update'), 4000); }); });
    }).catch((e) => console.warn('SW', e));
  }

  // ---------- inicio ----------
  async function init() {
    applyPrefs(); Install.init(); bind(); setVW(); window.addEventListener('resize', setVW);
    try {
      const [pl, rt, src, gal, cfg, pp, mem, docs, act] = await Promise.all([getJSON('data/places.json'), getJSON('data/routes.json'), getJSON('data/sources.json'), getJSON('data/gallery.json'),
        optJSON('data/config.json', {}), optJSON('data/passport.json', {}), optJSON('data/memorias.json', {}), optJSON('data/documents.json', {}), optJSON('data/activities.json', {})]);
      S.places = pl.places; S.updated = pl.updated; S.places.forEach((p) => S.byId[p.id] = p);
      if (Array.isArray(pl.categories) && pl.categories.length) S.cats = pl.categories.map((c) => (typeof c === 'string' ? (DEFAULT_CATS.find((d) => d.id === c) || { id: c, color: '#733F30', main: true }) : c));
      S.routes = rt.routes; S.sources = src.sources; S.sourcesConsulted = src.consulted; S.gallery = gal;
      S.config = Object.assign(S.config, cfg || {}); S.config.gps = Object.assign({ radius: 300, radiusGeneral: 2000, maxAccuracy: 150, nearbyKm: 15 }, (cfg || {}).gps || {});
      S.passport = Object.assign({ stamps: {}, points: [] }, pp || {}); S.memorias = Object.assign({ items: [] }, mem || {}); S.documents = Object.assign({ items: [] }, docs || {}); S.activities = Object.assign({ auto: true, questions: [] }, act || {});
      S.near = session.get('near', null);
      const guess = (LANGS.find((l) => (navigator.language || 'es').toLowerCase().startsWith(l.code)) || LANGS[0]).code;
      await setLang(S.lang || guess, false);
    } catch (e) {
      console.error(e);
      $('#main').innerHTML = '<p class="notice warn">No fue posible cargar los contenidos. Si abriste el archivo directamente, usa un servidor local (ver INSTRUCCIONES.html).<br>Could not load content. Please use a local web server (see INSTRUCCIONES.html).</p>';
      return;
    }
    if (!store.get('welcomed', false)) showWelcome();
    route(); registerSW();
    const checkMedia = async () => { const had = Photos.count() + Photos.audioCount(); const changed = await Photos.refresh(false); if (changed === true && (had || Photos.count() + Photos.audioCount()) && !DL.running) { if (had && !$('.instsheet') && !$('.welcome')) toast(t('photos.found')); const pos = window.scrollY; route(); window.scrollTo(0, pos); } };
    checkMedia(); window.addEventListener('online', checkMedia); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkMedia(); });
    if (!navigator.onLine) toast(t('toast.offline'));
  }
  window.HDLP = { S, Player, route, setLang, Photos, LB, stampSVG, stampTargets, applyBackup, backupData, genQuestions, findNearby, version: VERSION };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();
