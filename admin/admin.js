/* Historias de la Pampa – Panel de administración
   Administra los contenidos guardando los cambios directamente en el repositorio de GitHub
   (archivos de /data, /i18n y /assets), mediante la API oficial de GitHub y una llave personal
   de acceso con permisos limitados a este repositorio. No usa servidores ni bases de datos externas. */
(() => {
  'use strict';
  const LANGS = ['es', 'en', 'pt', 'fr'];
  const LN = { es: 'Español', en: 'English', pt: 'Português', fr: 'Français' };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const fmtBytes = (b) => b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const getp = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
  function setp(o, p, v) { const ks = p.split('.'); let x = o; ks.slice(0, -1).forEach((k, i) => { if (x[k] == null || typeof x[k] !== 'object') x[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; x = x[k]; }); const last = ks[ks.length - 1]; if (v === undefined) { if (Array.isArray(x)) x.splice(+last, 1); else delete x[last]; } else x[last] = v; }
  function toast(msg, ms = 4200) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('show'), ms); }
  const DATA_FILES = ['data/places.json', 'data/routes.json', 'data/sources.json', 'data/config.json', 'data/passport.json', 'data/memorias.json', 'data/documents.json', 'data/activities.json', 'data/gallery.json'];
  const I18N_FILES = LANGS.flatMap((l) => [`i18n/ui/${l}.json`, `i18n/content/${l}.json`, `i18n/narration/${l}.json`]);

  // ---------- estado ----------
  const A = {
    cfg: null, user: null, repoInfo: null, tree: new Map(), data: {}, orig: {},
    stage: { writes: new Map(), deletes: new Set() }, dirtyJSON: new Set(),
    roots: {}, rootFiles: {}, view: '', lang: 'es'
  };
  const D = (p) => A.data[p];
  const places = () => D('data/places.json').places;
  const P = (id) => places().find((p) => p.id === id);
  const content = (l) => D(`i18n/content/${l}.json`);
  const narr = (l) => D(`i18n/narration/${l}.json`);
  const ui = (l) => D(`i18n/ui/${l}.json`);
  const pname = (id) => ((content('es').places || {})[id] || {}).name || id;
  const cats = () => D('data/places.json').categories.map((c) => (typeof c === 'string' ? { id: c, color: '#733F30', main: true } : c));
  const catLabel = (id) => ui('es')['cat.' + id] || id;

  // ---------- GitHub ----------
  const API = 'https://api.github.com';
  async function gh(path, opts = {}) {
    const r = await fetch(API + path, {
      method: opts.method || 'GET', cache: 'no-store',
      headers: Object.assign({ Authorization: 'Bearer ' + A.cfg.token, Accept: opts.accept || 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, opts.body ? { 'Content-Type': 'application/json' } : {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    if (!r.ok) { let m = ''; try { m = (await r.json()).message; } catch { } const e = new Error(m || ('HTTP ' + r.status)); e.status = r.status; throw e; }
    if (opts.raw) return r.text();
    return r.status === 204 ? null : r.json();
  }
  const repoPath = () => `/repos/${encodeURIComponent(A.cfg.owner)}/${encodeURIComponent(A.cfg.repo)}`;
  const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');
  async function loadTree() {
    const t = await gh(`${repoPath()}/git/trees/${encodeURIComponent(A.cfg.branch)}?recursive=1`);
    A.tree = new Map((t.tree || []).filter((e) => e.type === 'blob').map((e) => [e.path, { sha: e.sha, size: e.size || 0 }]));
  }
  async function readText(path, ref) { return gh(`${repoPath()}/contents/${encPath(path)}?ref=${encodeURIComponent(ref || A.cfg.branch)}`, { accept: 'application/vnd.github.raw+json', raw: true }); }
  const rawURL = (path) => { const e = A.tree.get(path); return `https://raw.githubusercontent.com/${A.cfg.owner}/${A.cfg.repo}/${A.cfg.branch}/${encPath(path)}${e ? '?v=' + e.sha.slice(0, 8) : ''}`; };
  const SITE = { url: 'https://historiasdelapampa.cl/', domains: ['historiasdelapampa.cl', 'www.historiasdelapampa.cl'], owner: 'millaraytb-lgtm', repo: 'historias-de-la-pampa' };
  const siteURL = () => (A.cfg.owner && A.cfg.repo && A.cfg.owner.toLowerCase() === SITE.owner && A.cfg.repo === SITE.repo ? SITE.url : A.cfg.owner && A.cfg.repo ? `https://${A.cfg.owner.toLowerCase()}.github.io/${A.cfg.repo === A.cfg.owner.toLowerCase() + '.github.io' ? '' : A.cfg.repo + '/'}` : './');

  // Guarda todos los cambios pendientes en UN solo commit (blobs → árbol → commit → rama)
  async function commitAll(message) {
    A.dirtyJSON.forEach((p) => A.stage.writes.set(p, { text: JSON.stringify(A.data[p], null, 2) + '\n' }));
    const writes = [...A.stage.writes.entries()], dels = [...A.stage.deletes].filter((p) => !A.stage.writes.has(p));
    if (!writes.length && !dels.length) return null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const ref = await gh(`${repoPath()}/git/ref/heads/${encodeURIComponent(A.cfg.branch)}`);
      const head = ref.object.sha;
      const commit = await gh(`${repoPath()}/git/commits/${head}`);
      const entries = [];
      for (const [path, w] of writes) {
        let sha = w.sha;
        if (!sha) sha = (await gh(`${repoPath()}/git/blobs`, { method: 'POST', body: w.b64 != null ? { content: w.b64, encoding: 'base64' } : { content: w.text, encoding: 'utf-8' } })).sha;
        w.sha = sha; entries.push({ path, mode: '100644', type: 'blob', sha });
      }
      dels.forEach((path) => { if (A.tree.has(path)) entries.push({ path, mode: '100644', type: 'blob', sha: null }); });
      const tree = await gh(`${repoPath()}/git/trees`, { method: 'POST', body: { base_tree: commit.tree.sha, tree: entries } });
      const nc = await gh(`${repoPath()}/git/commits`, { method: 'POST', body: { message, tree: tree.sha, parents: [head] } });
      try { await gh(`${repoPath()}/git/refs/heads/${encodeURIComponent(A.cfg.branch)}`, { method: 'PATCH', body: { sha: nc.sha, force: false } }); }
      catch (e) { if (attempt === 0 && (e.status === 422 || e.status === 409)) continue; throw e; }
      A.stage.writes.clear(); A.stage.deletes.clear(); A.dirtyJSON.clear();
      A.orig = clone(A.data); Object.keys(CRED).forEach((k) => delete CRED[k]);
      await loadTree();
      return nc.sha;
    }
  }
  const pendingCount = () => { const s = new Set([...A.stage.writes.keys(), ...A.stage.deletes, ...A.dirtyJSON]); return s.size; };
  function markDirty(...paths) { paths.forEach((p) => p && A.dirtyJSON.add(p)); renderSavebar(); }
  function stageWrite(path, w) { A.stage.writes.set(path, w); A.stage.deletes.delete(path); renderSavebar(); }
  function stageDelete(path) { A.stage.writes.delete(path); if (A.tree.has(path)) A.stage.deletes.add(path); renderSavebar(); }
  function discard() { Object.keys(CRED).forEach((k) => delete CRED[k]); A.data = clone(A.orig); A.stage.writes.clear(); A.stage.deletes.clear(); A.dirtyJSON.clear(); renderSavebar(); route(); }
  const exists = (path) => (A.tree.has(path) && !A.stage.deletes.has(path)) || A.stage.writes.has(path);
  const listDir = (prefix) => { const s = new Set(); A.tree.forEach((v, k) => { if (k.startsWith(prefix) && !A.stage.deletes.has(k)) s.add(k); }); A.stage.writes.forEach((v, k) => { if (k.startsWith(prefix)) s.add(k); }); return [...s].sort(); };

  // ---------- archivos e imágenes ----------
  const fileToB64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
  async function prepareImage(file, { maxSide = 2000, quality = 0.82, maxKB = 600 } = {}) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Formato no admitido: usa JPG, PNG o WebP.');
    const bmp = await createImageBitmap(file);
    const big = Math.max(bmp.width, bmp.height);
    if (big <= maxSide && file.size <= maxKB * 1024) return { blob: file, ext: file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg', w: bmp.width, h: bmp.height, changed: false };
    const k = Math.min(1, maxSide / big), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', quality));
    return { blob, ext: 'jpg', w, h, changed: true };
  }
  const pickFiles = (accept, multiple = false) => new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; i.onchange = () => res([...i.files]); i.click(); });

  // ---------- inicio de sesión ----------
  function guessRepo() {
    const h = location.hostname.toLowerCase();
    if (SITE.domains.includes(h)) return { owner: SITE.owner, repo: SITE.repo };
    if (/\.github\.io$/i.test(h)) { const owner = h.replace(/\.github\.io$/i, ''); const seg = location.pathname.split('/').filter(Boolean)[0]; return { owner, repo: seg && !/\.html?$/i.test(seg) ? seg : h }; }
    return { owner: '', repo: '' };
  }
  function loadCfg() {
    try { return JSON.parse(sessionStorage.getItem('hdlp.admin') || localStorage.getItem('hdlp.admin') || 'null'); } catch { return null; }
  }
  function saveCfg(cfg, remember) {
    const s = JSON.stringify(cfg);
    try { sessionStorage.setItem('hdlp.admin', s); if (remember) localStorage.setItem('hdlp.admin', s); else localStorage.removeItem('hdlp.admin'); } catch { }
  }
  function logout() { try { sessionStorage.removeItem('hdlp.admin'); localStorage.removeItem('hdlp.admin'); } catch { } location.hash = ''; location.reload(); }

  function renderLogin(err) {
    const g = guessRepo(), prev = loadCfg() || {};
    $('#app').innerHTML = `<main class="login" id="adm-main">
      <p style="text-align:center"><img src="assets/logos/hdlp-logo-400.webp" alt="Historias de la Pampa" width="220" height="165"></p>
      <h1 style="text-align:center;font-size:2rem">Panel de administración</h1>
      <p class="lead" style="text-align:center;margin:0 auto 18px">Administra lugares, fotografías, audioguías, traducciones, rutas, pasaporte, memorias, actividades y fuentes, sin modificar el código.</p>
      ${err ? `<p class="notice warn" role="alert">${esc(err)}</p>` : ''}
      <form class="card-ed" id="loginForm" autocomplete="off">
        <div class="cols"><label class="f"><span>Usuario u organización de GitHub</span><input type="text" name="owner" required value="${esc(prev.owner || g.owner)}" spellcheck="false"></label>
        <label class="f"><span>Repositorio</span><input type="text" name="repo" required value="${esc(prev.repo || g.repo)}" spellcheck="false"></label></div>
        <label class="f"><span>Rama <small>(normalmente «main»)</small></span><input type="text" name="branch" value="${esc(prev.branch || 'main')}" spellcheck="false"></label>
        <label class="f"><span>Llave de acceso personal (token) de GitHub</span><input type="password" name="token" required autocomplete="off" spellcheck="false" placeholder="github_pat_…"></label>
        <label class="f check"><input type="checkbox" name="remember"> <span>Recordar en este dispositivo <small>(no lo marques en computadores compartidos)</small></span></label>
        <button class="btn" type="submit">Entrar al panel</button>
      </form>
      <details class="card-ed"><summary style="font-weight:600;cursor:pointer">¿Cómo obtengo la llave de acceso? (una sola vez)</summary>
        <ol class="steps"><li>Inicia sesión en GitHub y abre <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Settings → Developer settings → Fine-grained tokens → Generate new token</a>.</li>
        <li>Nombre: «Panel Historias de la Pampa». Expiración: la que prefieras (por ejemplo, 1 año).</li>
        <li><strong>Repository access → Only select repositories</strong> y elige solo el repositorio de la plataforma.</li>
        <li><strong>Permissions → Repository permissions → Contents: Read and write</strong>. No agregues otros permisos.</li>
        <li>Presiona <strong>Generate token</strong>, cópiala y pégala aquí. Guárdala en un lugar seguro: GitHub no la vuelve a mostrar.</li></ol>
        <p class="notice">La llave solo se guarda en este navegador (mientras la pestaña está abierta, o en este dispositivo si marcas «Recordar»). Nunca se sube al repositorio. Si la pierdes o sospechas que alguien la vio, elimínala en GitHub y crea otra.</p></details>
      <p style="text-align:center"><a href="./">← Volver a la aplicación</a></p></main>`;
    $('#loginForm').onsubmit = async (e) => {
      e.preventDefault(); const fd = new FormData(e.target);
      const cfg = { owner: fd.get('owner').trim(), repo: fd.get('repo').trim(), branch: (fd.get('branch') || 'main').trim() || 'main', token: fd.get('token').trim() };
      await start(cfg, fd.get('remember') === 'on');
    };
  }

  async function start(cfg, remember) {
    A.cfg = cfg;
    $('#app').innerHTML = '<p style="padding:40px"><span class="spinner"></span> Conectando con GitHub y cargando los contenidos…</p>';
    try {
      A.repoInfo = await gh(repoPath());
      if (A.repoInfo.permissions && A.repoInfo.permissions.push === false) throw Object.assign(new Error('La llave no tiene permiso de escritura en este repositorio. Revisa «Contents: Read and write».'), { status: 403 });
      try { A.user = await gh('/user'); } catch { A.user = null; }
      await loadTree();
      if (!A.tree.has('data/places.json')) throw new Error(`No se encontró data/places.json en la rama «${cfg.branch}». Revisa el nombre del repositorio y la rama.`);
      const all = [...DATA_FILES, ...I18N_FILES].filter((p) => A.tree.has(p) || !/^(data\/(config|passport|memorias|documents|activities))\.json$/.test(p));
      await Promise.all(all.map(async (p) => {
        try { A.data[p] = JSON.parse(await readText(p)); }
        catch (e) { if (/data\/(config|passport|memorias|documents|activities)\.json/.test(p)) A.data[p] = defaultData(p); else throw new Error(`No fue posible leer ${p}: ${e.message}`); }
      }));
      ['data/config.json', 'data/passport.json', 'data/memorias.json', 'data/documents.json', 'data/activities.json'].forEach((p) => { if (!A.data[p]) A.data[p] = defaultData(p); });
      A.orig = clone(A.data);
      saveCfg(cfg, remember);
      renderShell(); route();
    } catch (e) {
      const msg = e.status === 401 ? 'La llave de acceso no es válida o expiró.' : e.status === 404 ? 'No se encontró el repositorio o la llave no tiene acceso a él.' : e.message;
      try { sessionStorage.removeItem('hdlp.admin'); } catch { }
      renderLogin(msg);
    }
  }
  function defaultData(p) {
    return { 'data/config.json': { version: '2.0.0', cover: { alt: {} }, gps: { radius: 300, radiusGeneral: 2000, maxAccuracy: 150, nearbyKm: 15 }, memorias: { formUrl: '' }, home: { featured: 5 } },
      'data/passport.json': { stamps: {}, points: [] }, 'data/memorias.json': { items: [] }, 'data/documents.json': { items: [] }, 'data/activities.json': { auto: true, questions: [] } }[p] || {};
  }

  // ---------- estructura ----------
  const NAV = [
    ['Contenido', [['resumen', 'Resumen'], ['lugares', 'Lugares patrimoniales'], ['fotos', 'Fotografías y portada'], ['audio', 'Audioguías (MP3)'], ['rutas', 'Rutas turísticas'], ['categorias', 'Categorías']]],
    ['Experiencia', [['pasaporte', 'Pasaporte y GPS'], ['memorias', 'Memorias de la comunidad'], ['documentos', 'Documentos históricos'], ['actividades', 'Actividades educativas']]],
    ['Referencias', [['fuentes', 'Fuentes y créditos'], ['traducciones', 'Traducciones'], ['config', 'Configuración'], ['historial', 'Historial de cambios']]]
  ];
  function renderShell() {
    $('#app').innerHTML = `<div class="adm">
      <header class="adm-top"><img src="assets/logos/hdlp-logo-400.webp" alt="" width="64" height="48"><div class="ttl">Panel de administración<small>${esc(A.cfg.owner)}/${esc(A.cfg.repo)} · rama ${esc(A.cfg.branch)}${A.user ? ' · ' + esc(A.user.login) : ''}</small></div><div class="sp"></div>
        <span id="pendingBadge"></span><a class="btn small ghost" href="${esc(siteURL())}" target="_blank" rel="noopener">Ver sitio</a><button class="btn small ghost" id="logoutBtn" type="button">Salir</button></header>
      <nav class="adm-side" aria-label="Secciones del panel">${NAV.map(([g, items]) => `<div class="grp">${esc(g)}</div>${items.map(([k, l]) => `<a href="#${k}" data-nav="${k}">${esc(l)}</a>`).join('')}`).join('')}</nav>
      <main class="adm-main" id="adm-main" tabindex="-1"><div id="view"></div></main></div>
      <div class="savebar" id="savebar" hidden></div>`;
    $('#logoutBtn').onclick = () => { if (!pendingCount() || confirm('Tienes cambios sin guardar. ¿Salir de todas formas?')) logout(); };
    renderSavebar();
  }
  function renderSavebar() {
    const n = pendingCount(), bar = $('#savebar'); if (!bar) return;
    $('#pendingBadge').innerHTML = n ? `<span class="pending">${n} cambio${n > 1 ? 's' : ''} sin guardar</span>` : '';
    bar.hidden = !n;
    if (!n) { bar.innerHTML = ''; return; }
    if (!$('#saveMsg')) bar.innerHTML = `<strong>${n} archivo${n > 1 ? 's' : ''} modificado${n > 1 ? 's' : ''}</strong><label class="sr-only" for="saveMsg">Descripción del cambio</label><input id="saveMsg" placeholder="Describe el cambio (opcional)"><button class="btn small" id="saveBtn" type="button">Guardar y publicar</button><button class="btn small ghost" id="discardBtn" type="button" style="color:#F5EFE4;border-color:#4E453D">Descartar</button>`;
    else bar.querySelector('strong').textContent = `${n} archivo${n > 1 ? 's' : ''} modificado${n > 1 ? 's' : ''}`;
    $('#saveBtn').onclick = save; $('#discardBtn').onclick = () => { if (confirm('¿Descartar todos los cambios sin guardar?')) discard(); };
  }
  async function save() {
    const b = $('#saveBtn'); b.disabled = true; b.innerHTML = '<span class="spinner"></span> Guardando…';
    const files = [...new Set([...A.stage.writes.keys(), ...A.stage.deletes, ...A.dirtyJSON])];
    const msg = ($('#saveMsg').value.trim() || 'Actualización desde el panel') + '\n\nArchivos: ' + files.join(', ');
    try {
      await commitAll(msg);
      renderSavebar(); toast('Cambios guardados. La página pública se actualizará en 1 a 3 minutos.', 6000); route();
    } catch (e) {
      b.disabled = false; b.textContent = 'Guardar y publicar';
      toast('No fue posible guardar: ' + (e.status === 401 ? 'la llave expiró o no es válida.' : e.status === 403 ? 'la llave no tiene permiso de escritura.' : e.message), 9000);
    }
  }
  window.addEventListener('beforeunload', (e) => { if (A.cfg && pendingCount()) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- enrutador del panel ----------
  const V = {};
  function route() {
    if (!A.data['data/places.json']) return;
    const [k, ...rest] = decodeURIComponent(location.hash.slice(1) || 'resumen').split('/');
    const fn = V[k] || V.resumen;
    A.roots = {}; A.rootFiles = {};
    $$('[data-nav]').forEach((a) => { if (a.dataset.nav === k) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    try { $('#view').innerHTML = fn(...rest) || ''; } catch (e) { console.error(e); $('#view').innerHTML = `<p class="notice warn">Error al mostrar esta sección: ${esc(e.message)}</p>`; }
    const after = fn.after; after && setTimeout(() => after(...rest), 0);
  }
  function rerender() { const y = window.scrollY; route(); window.scrollTo(0, y); }
  window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });

  // ---------- enlace de formularios ----------
  // data-r: raíz (objeto registrado en A.roots); data-p: ruta dentro de la raíz; data-t: tipo (text, num, bool, lines, opt)
  function root(key, obj, file) { A.roots[key] = obj; A.rootFiles[key] = file; return key; }
  function readVal(el) {
    const t = el.dataset.t || 'text';
    if (t === 'bool') return el.checked;
    if (t === 'num') return el.value === '' ? null : Number(el.value);
    if (t === 'lines') return el.value.split('\n').map((s) => s.trim()).filter(Boolean);
    if (t === 'opt') return el.value === '' ? undefined : el.value;
    return el.value;
  }
  document.addEventListener('input', (e) => onBound(e.target));
  document.addEventListener('change', (e) => onBound(e.target, true));
  function onBound(el, change) {
    if (!el.dataset || !el.dataset.p || !el.dataset.r) return;
    if (!change && (el.type === 'checkbox' || el.tagName === 'SELECT')) return;
    const r = A.roots[el.dataset.r]; if (!r) return;
    if (el.dataset.flat) { const v = readVal(el); if (v === undefined) delete r[el.dataset.p]; else r[el.dataset.p] = v; } else setp(r, el.dataset.p, readVal(el));
    const files = (A.rootFiles[el.dataset.r] || '').split(',');
    markDirty(...files);
    if (el.dataset.live) { const fn = LIVE[el.dataset.live]; fn && fn(el); }
  }
  const LIVE = {};
  // controles
  const inp = (r, p, label, val, o = {}) => `<label class="f"><span>${esc(label)}${o.help ? ` <small>${esc(o.help)}</small>` : ''}</span><input type="${o.type || 'text'}" data-r="${r}" data-p="${esc(p)}" data-t="${o.t || (o.type === 'number' ? 'num' : 'text')}" value="${esc(val ?? '')}" ${o.flat ? 'data-flat="1"' : ''} ${o.step ? `step="${o.step}"` : ''} ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.live ? `data-live="${o.live}"` : ''} ${o.ro ? 'readonly' : ''} ${o.req ? 'required' : ''} spellcheck="${o.type === 'url' ? 'false' : 'true'}"></label>`;
  const area = (r, p, label, val, o = {}) => `<label class="f"><span>${esc(label)}${o.help ? ` <small>${esc(o.help)}</small>` : ''}</span><textarea class="${o.tall ? 'tall' : ''}" data-r="${r}" data-p="${esc(p)}" ${o.flat ? 'data-flat="1"' : ''} data-t="${o.t || 'text'}" ${o.live ? `data-live="${o.live}"` : ''}>${esc(Array.isArray(val) ? val.join('\n') : (val ?? ''))}</textarea></label>`;
  const sel = (r, p, label, val, opts, o = {}) => `<label class="f"><span>${esc(label)}${o.help ? ` <small>${esc(o.help)}</small>` : ''}</span><select data-r="${r}" data-p="${esc(p)}" data-t="${o.t || 'text'}" ${o.live ? `data-live="${o.live}"` : ''}>${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(val ?? '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const chk = (r, p, label, val, o = {}) => `<label class="f check"><input type="checkbox" data-r="${r}" data-p="${esc(p)}" data-t="bool" ${val ? 'checked' : ''} ${o.live ? `data-live="${o.live}"` : ''}> <span>${esc(label)}</span></label>`;
  const ltabs = (cur, attr = 'data-lang') => `<div class="ltabs" role="group" aria-label="Idioma">${LANGS.map((l) => `<button type="button" ${attr}="${l}" aria-pressed="${l === cur}">${LN[l]}</button>`).join('')}</div>`;
  // repetidor de listas
  function rep(r, p, arr, render, tpl, addLabel = 'Agregar') {
    arr = arr || [];
    return `${arr.map((it, i) => `<div class="rep"><div class="bar"><button type="button" data-act="up" data-r="${r}" data-ap="${esc(p)}" data-i="${i}" aria-label="Subir">↑</button><button type="button" data-act="down" data-r="${r}" data-ap="${esc(p)}" data-i="${i}" aria-label="Bajar">↓</button><button type="button" class="danger" data-act="del" data-r="${r}" data-ap="${esc(p)}" data-i="${i}">Quitar</button></div>${render(it, `${p}.${i}`, i)}</div>`).join('')}
      <button type="button" class="mini" data-act="add" data-r="${r}" data-ap="${esc(p)}" data-tpl="${esc(JSON.stringify(tpl))}">+ ${esc(addLabel)}</button>`;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || !A.roots[b.dataset.r]) return;
    const r = A.roots[b.dataset.r], p = b.dataset.ap; let arr = getp(r, p);
    if (!Array.isArray(arr)) { arr = []; setp(r, p, arr); }
    const i = +b.dataset.i, act = b.dataset.act;
    if (act === 'add') arr.push(JSON.parse(b.dataset.tpl));
    if (act === 'del') { if (!confirm('¿Quitar este elemento?')) return; arr.splice(i, 1); }
    if (act === 'up' && i > 0) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
    if (act === 'down' && i < arr.length - 1) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
    markDirty(...(A.rootFiles[b.dataset.r] || '').split(','));
    rerender();
  });

  // ---------- Resumen ----------
  function photosOf(id) { const rank = (p) => (/\/principal\.[^/]+$/i.test(p) ? '0' : '1') + p.toLowerCase(); return listDir(`assets/photos/${id}/`).filter((p) => /\.(jpe?g|png|webp)$/i.test(p)).sort((a, b) => rank(a).localeCompare(rank(b), 'es', { numeric: true })); }
  function audiosOf(id) { return LANGS.filter((l) => exists(`assets/audio/${id}/${l}.mp3`)); }
  V.resumen = () => {
    const ps = places();
    const ph = ps.filter((p) => photosOf(p.id).length).length;
    const au = ps.reduce((n, p) => n + audiosOf(p.id).length, 0);
    const tr = LANGS.slice(1).map((l) => [l, ps.filter((p) => ((content(l).places || {})[p.id] || {}).intro).length]);
    const mem = (D('data/memorias.json').items || []).length;
    return `<h1>Resumen</h1><p class="lead">Estado general de la plataforma. Cada cambio que guardes se publica en el sitio en 1 a 3 minutos.</p>
      <div class="stat"><div><strong>${ps.length}</strong><span>lugares patrimoniales</span></div><div><strong>${ph}</strong><span>lugares con fotografías</span></div><div><strong>${au}</strong><span>narraciones MP3 (de ${ps.length * 4} posibles)</span></div>
      <div><strong>${D('data/routes.json').routes.length}</strong><span>rutas</span></div><div><strong>${mem}</strong><span>memorias publicadas</span></div><div><strong>${Object.keys(D('data/sources.json').sources).length}</strong><span>fuentes</span></div></div>
      <h2>Traducciones de las fichas</h2><div class="tblwrap"><table class="tbl"><thead><tr><th>Idioma</th><th>Fichas con introducción</th></tr></thead><tbody>${tr.map(([l, n]) => `<tr><td>${LN[l]}</td><td>${n} de ${ps.length} ${n === ps.length ? '<span class="ok">✓</span>' : ''}</td></tr>`).join('')}</tbody></table></div>
      <h2>Accesos rápidos</h2><div class="rowact"><a class="btn small" href="#lugares/nuevo">+ Nuevo lugar</a><a class="btn small ghost" href="#fotos">Subir fotografías</a><a class="btn small ghost" href="#audio">Subir audios MP3</a><a class="btn small ghost" href="#memorias">Revisar aportes</a><a class="btn small ghost" href="#config">Portada y configuración</a></div>
      <p class="notice" style="margin-top:24px">Seguridad: la llave de acceso queda solo en este navegador. Al terminar, presiona «Salir». Todo cambio queda registrado en el <a href="#historial">historial</a> y se puede revertir.</p>`;
  };

  // ---------- Lugares ----------
  const STATUS = ['', 'present', 'transferred', 'scrapped', 'vestigios', 'desaparecida', 'pendiente'];
  const ACCESS = [['green', '🟢 Acceso público confirmado'], ['yellow', '🟡 Acceso condicionado o con autorización'], ['red', '🔴 Acceso restringido o no permitido'], ['grey', '⚪ Información por verificar']];
  const A11Y = [['verified', 'Accesibilidad verificada'], ['partial', 'Accesibilidad parcial'], ['none', 'Sin accesibilidad'], ['unverified', 'Sin verificar']];
  const FILTERS = [['public', 'Acceso público'], ['wheelchair', 'Silla de ruedas'], ['elderly', 'Adultos mayores'], ['free', 'Gratuito'], ['parking', 'Estacionamiento'], ['accessibleToilet', 'Baño accesible'], ['lowDifficulty', 'Baja dificultad']];
  const VISIT = [['access', 'Acceso'], ['how', 'Cómo llegar'], ['hours', 'Horarios'], ['fees', 'Valores'], ['auth', 'Autorización'], ['roads', 'Caminos'], ['parking', 'Estacionamiento'], ['toilets', 'Baños'], ['wheelchair', 'Silla de ruedas'], ['mobility', 'Movilidad reducida'], ['sensory', 'Accesibilidad sensorial'], ['contact', 'Contacto'], ['duration', 'Duración de la visita'], ['difficulty', 'Dificultad'], ['condition', 'Estado de conservación']];
  V.lugares = (id, sub) => {
    if (id === 'nuevo') return newPlaceForm();
    if (id) return placeEditor(id, sub || 'general');
    const q = (sessionStorage.getItem('adm.q') || '').toLowerCase();
    const ps = places().filter((p) => !q || (pname(p.id) + ' ' + p.id).toLowerCase().includes(q));
    return `<h1>Lugares patrimoniales</h1><p class="lead">${places().length} lugares. Edita sus textos, ubicación, accesibilidad, narraciones y fuentes.</p>
      <div class="rowact" style="margin-bottom:14px"><a class="btn" href="#lugares/nuevo">+ Nuevo lugar</a><label class="sr-only" for="placeQ">Buscar</label><input id="placeQ" class="inl search" type="search" placeholder="Buscar por nombre…" value="${esc(q)}"></div>
      <div class="tblwrap"><table class="tbl"><thead><tr><th>Lugar</th><th>Categoría</th><th>Fotos</th><th>MP3</th><th>Traducción (en/pt/fr)</th><th></th></tr></thead><tbody>
      ${ps.map((p) => { const tr = LANGS.slice(1).map((l) => ((content(l).places || {})[p.id] || {}).intro ? '✓' : '—').join(' '); return `<tr><td><strong>${esc(pname(p.id))}</strong><br><span class="code">${esc(p.id)}</span>${p.featured ? ' <span class="pill-st">destacado</span>' : ''}</td><td>${esc(catLabel(p.cat))}</td><td>${photosOf(p.id).length}</td><td>${audiosOf(p.id).join(', ').toUpperCase() || '—'}</td><td>${tr}</td><td><a class="btn small" href="#lugares/${encodeURIComponent(p.id)}">Editar</a></td></tr>`; }).join('')}</tbody></table></div>`;
  };
  V.lugares.after = () => { const q = $('#placeQ'); if (q) q.oninput = () => { sessionStorage.setItem('adm.q', q.value); clearTimeout(q.h); q.h = setTimeout(() => { rerender(); const n = $('#placeQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); }; };

  function newPlaceForm() {
    return `<p><a href="#lugares">← Lugares</a></p><h1>Nuevo lugar patrimonial</h1>
      <form class="card-ed" id="newPlace"><label class="f"><span>Nombre oficial (español)</span><input type="text" name="name" required></label>
      <label class="f"><span>Identificador <small>(se usa en la dirección web y en las carpetas de fotos; solo minúsculas, números y guiones)</small></span><input type="text" name="pid" required pattern="[a-z0-9]+(-[a-z0-9]+)*"></label>
      <div class="cols"><label class="f"><span>Categoría</span><select name="cat">${cats().map((c) => `<option value="${esc(c.id)}">${esc(catLabel(c.id))}</option>`).join('')}</select></label>
      <label class="f"><span>Lugar contenedor <small>(opcional)</small></span><select name="parent"><option value="">— ninguno —</option>${places().map((p) => `<option value="${esc(p.id)}">${esc(pname(p.id))}</option>`).join('')}</select></label></div>
      <p class="notice">Completa luego la ficha con información verificada y sus fuentes. Mientras no tenga textos, la aplicación mostrará la ficha como «en preparación».</p>
      <button class="btn" type="submit">Crear lugar</button></form>`;
  }
  V.lugares.after2 = null;
  document.addEventListener('input', (e) => { const f = e.target.form; if (!f || f.getAttribute('id') !== 'newPlace') return; if (e.target.name === 'name') { const idf = f.elements.pid; if (!idf.dataset.touched) idf.value = slug(e.target.value); } if (e.target.name === 'pid') e.target.dataset.touched = '1'; });
  document.addEventListener('submit', (e) => {
    if (e.target.getAttribute('id') !== 'newPlace') return; e.preventDefault();
    const fd = new FormData(e.target); const id = slug(fd.get('pid')); const nm = fd.get('name').trim();
    if (!id || !nm) return; if (P(id)) { toast('Ya existe un lugar con ese identificador.'); return; }
    const parent = fd.get('parent') || undefined;
    const p = { id, cat: fd.get('cat'), group: parent ? (P(parent) || {}).group : slug(nm), illus: (cats().find((c) => c.id === fd.get('cat')) || {}).illus || 'town', featured: false, coords: null, gmaps: false, access: 'grey', a11y: 'unverified', filters: {}, timeline: true, sources: [], stub: true };
    if (parent) p.parent = parent;
    places().push(p);
    (content('es').places = content('es').places || {})[id] = { name: nm, intro: '', sections: [], curiosities: [], timeline: [], visit: {}, safety: [] };
    stageWrite(`assets/photos/${id}/creditos.txt`, { text: CREDITS_HEADER });
    markDirty('data/places.json', 'i18n/content/es.json');
    location.hash = '#lugares/' + encodeURIComponent(id);
  });

  function placeEditor(id, sub) {
    const p = P(id); if (!p) return `<p class="notice warn">No existe el lugar «${esc(id)}».</p>`;
    const tabs = [['general', 'Datos generales'], ['textos', 'Textos e historia'], ['visita', 'Visita y accesibilidad'], ['ubicacion', 'Ubicación'], ['narracion', 'Narración'], ['fuentes', 'Fuentes'], ['eliminar', 'Eliminar']];
    const head = `<p><a href="#lugares">← Lugares</a></p><h1>${esc(pname(id))}</h1><p class="muted"><span class="code">${esc(id)}</span> · <a href="${esc(siteURL())}#/lugar/${encodeURIComponent(id)}" target="_blank" rel="noopener">Ver en el sitio ↗</a></p>
      <nav class="ltabs" aria-label="Secciones de la ficha">${tabs.map(([k, l]) => `<a class="btn small ${k === sub ? '' : 'ghost'}" href="#lugares/${encodeURIComponent(id)}/${k}" ${k === sub ? 'aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</nav>`;
    const r = root('pl', p, 'data/places.json');
    if (sub === 'general') {
      return head + `<div class="card-ed"><div class="cols">
        ${sel(r, 'cat', 'Categoría', p.cat, cats().map((c) => [c.id, catLabel(c.id)]))}
        ${inp(r, 'group', 'Grupo (para ordenar en la categoría)', p.group)}
        ${sel(r, 'parent', 'Lugar contenedor', p.parent || '', [['', '— ninguno —'], ...places().filter((x) => x.id !== id).map((x) => [x.id, pname(x.id)])], { t: 'opt' })}
        ${sel(r, 'status', 'Estado', p.status || '', STATUS.map((s) => [s, s ? (ui('es')['status.' + s] || s) : '— sin indicar —']), { t: 'opt' })}
        ${sel(r, 'condition', 'Conservación', p.condition || '', [['', '— sin indicar —'], ...['poor', 'ruin', 'damaged', 'abandoned', 'restored-partial'].map((c) => [c, ui('es')['condition.' + c] || c])], { t: 'opt' })}
        ${sel(r, 'commune', 'Pertenencia a la comuna', p.commune || '', [['', '— sin indicar —'], ['confirmada', 'Confirmada'], ['probable', 'Probable'], ['pendiente', 'Pendiente']], { t: 'opt' })}
        ${sel(r, 'illus', 'Ilustración de respaldo', p.illus || 'town', ['rail', 'nitrate', 'nitrate-dia', 'mine', 'town', 'memory', 'water'].map((x) => [x, x]))}
        </div>${chk(r, 'featured', 'Destacado en la portada («Lugares imperdibles»)', p.featured)}${chk(r, 'stub', 'Ficha en preparación (muestra un aviso)', p.stub)}</div>
        <div class="card-ed"><h2>Protección patrimonial</h2><div class="cols">
        ${sel(r, 'heritage.type', 'Declaratoria', (p.heritage || {}).type || '', [['', '— ninguna —'], ['MH', 'Monumento Histórico'], ['MN', 'Monumento Nacional'], ['MA', 'Monumento Arqueológico']], { t: 'opt' })}
        ${inp(r, 'heritage.decree', 'Decreto', (p.heritage || {}).decree, { ph: 'D.S. N.º …' })}${inp(r, 'heritage.date', 'Fecha del decreto', (p.heritage || {}).date, { type: 'date' })}</div>
        ${chk(r, 'heritage.pending', 'Declaratoria por confirmar', (p.heritage || {}).pending)}</div>
        ${p.tech || p.loco ? `<div class="card-ed"><h2>Datos técnicos (material rodante)</h2><div class="cols">${[['number', 'Número'], ['class', 'Clase'], ['wheel', 'Rodado'], ['maker', 'Fabricante'], ['country', 'País (código)'], ['year', 'Año'], ['power', 'Tracción'], ['fuel', 'Combustible'], ['gauge', 'Trocha'], ['dimensions', 'Dimensiones']].map(([k, l]) => inp(r, 'tech.' + k, l, (p.tech || {})[k])).join('')}</div></div>` : ''}`;
    }
    if (sub === 'textos' || sub === 'visita' || sub === 'narracion') {
      const l = A.lang; const cfile = `i18n/content/${l}.json`;
      const cdoc = content(l); cdoc.places = cdoc.places || {};
      const c = cdoc.places[id] || (cdoc.places[id] = {});
      const cr = root('c', c, cfile);
      const es = (content('es').places || {})[id] || {};
      const ref = (k) => (l !== 'es' && es[k] ? `<small class="muted">Español: ${esc(Array.isArray(es[k]) ? es[k].join(' · ') : String(es[k]).slice(0, 160))}</small>` : '');
      if (sub === 'textos') return head + ltabs(l) + `<div class="card-ed">
        ${inp(cr, 'name', 'Nombre', c.name)}${ref('name')}
        ${area(cr, 'alt', 'Otros nombres (uno por línea)', c.alt, { t: 'lines' })}
        ${area(cr, 'intro', 'Introducción', c.intro)}${ref('intro')}</div>
        <div class="card-ed"><h2>Historia (secciones)</h2>${rep(cr, 'sections', c.sections, (s, pp) => inp(cr, pp + '.t', 'Título', s.t) + area(cr, pp + '.b', 'Texto', s.b, { tall: true }), { t: '', b: '' }, 'Agregar sección')}</div>
        <div class="card-ed"><h2>Línea de tiempo</h2>${rep(cr, 'timeline', c.timeline, (e2, pp) => `<div class="cols">${inp(cr, pp + '.d', 'Fecha', e2.d, { ph: '1924' })}${inp(cr, pp + '.t', 'Hito', e2.t)}</div>`, { d: '', t: '' }, 'Agregar hito')}</div>
        <div class="card-ed"><h2>Datos curiosos</h2>${area(cr, 'curiosities', 'Un dato por línea', c.curiosities, { t: 'lines' })}</div>
        <div class="card-ed"><h2>Recomendaciones de seguridad</h2>${area(cr, 'safety', 'Una recomendación por línea', c.safety, { t: 'lines' })}</div>`;
      if (sub === 'visita') return head + ltabs(l) + `<div class="card-ed"><h2>Clasificación (todos los idiomas)</h2><div class="cols">${sel(r, 'access', 'Acceso', p.access, ACCESS)}${sel(r, 'a11y', 'Accesibilidad', p.a11y, A11Y)}</div>
        <p style="font-weight:600;margin:8px 0 0">Filtros de búsqueda</p><div class="cols">${FILTERS.map(([k, lb]) => chk(r, 'filters.' + k, lb, (p.filters || {})[k])).join('')}</div></div>
        <div class="card-ed"><h2>Información de visita (${LN[l]})</h2><p class="muted">Deja en blanco lo que no esté verificado: la aplicación mostrará «información por verificar».</p><div class="cols">${VISIT.map(([k, lb]) => inp(cr, 'visit.' + k, lb, (c.visit || {})[k], { t: 'opt' })).join('')}</div></div>
        <div class="card-ed"><h2>Accesibilidad y servicios (${LN[l]})</h2>${area(cr, 'a11y', 'Descripción de accesibilidad', c.a11y, { t: 'opt' })}<div class="cols">${inp(cr, 'services.onsite', 'Servicios en el lugar', (c.services || {}).onsite, { t: 'opt' })}${inp(cr, 'services.nearby', 'Servicios cercanos', (c.services || {}).nearby, { t: 'opt' })}</div></div>`;
      const nd = narr(l); const nr = root('n', nd, `i18n/narration/${l}.json`);
      if (!Array.isArray(nd[id])) nd[id] = [];
      return head + ltabs(l) + `<div class="card-ed"><h2>Guion de la audioguía (${LN[l]})</h2><p class="muted">Texto de la audioguía narrada y de su transcripción. Cada párrafo se resalta mientras se escucha. Al guardar un cambio, la audioguía de este idioma se vuelve a generar sola con la voz aprobada (tarda unos minutos; ver «Actions» en GitHub). Sin referencias bibliográficas: las fuentes van en la ficha. Si subiste una grabación propia, este texto es su transcripción y la grabación no se reemplaza.</p>
        ${rep(nr, id, nd[id], (txt, pp) => `<label class="f"><span>Párrafo</span><textarea data-r="${nr}" data-p="${esc(pp)}">${esc(txt)}</textarea></label>`, '', 'Agregar párrafo')}
        <p class="muted">Audio MP3 en ${LN[l]}: ${exists(`assets/audio/${id}/${l}.mp3`) ? '<span class="ok">disponible</span>' : 'no cargado'} · <a href="#audio">Administrar audios</a></p></div>`;
    }
    if (sub === 'ubicacion') {
      const c = p.coords || {};
      return head + `<div class="card-ed"><p class="muted">Haz clic en el mapa para ubicar el lugar o escribe las coordenadas (grados decimales; en Chile, latitud y longitud son negativas). Usa solo coordenadas verificadas.</p>
        ${chk(r, '__nocoords', 'Sin coordenadas verificadas', !p.coords, { live: 'nocoords' })}
        <div class="cols">${inp(r, 'coords.lat', 'Latitud', c.lat, { type: 'number', step: 'any', t: 'num', live: 'coords' })}${inp(r, 'coords.lng', 'Longitud', c.lng, { type: 'number', step: 'any', t: 'num', live: 'coords' })}
        ${sel(r, 'coords.precision', 'Precisión', c.precision || 'aproximada', [['verificada', 'Verificada'], ['aproximada', 'Aproximada'], ['general', 'Zona general']])}</div>
        ${chk(r, 'gmaps', 'Mostrar botón «Abrir en Google Maps»', p.gmaps)}
        <div class="mapbox" id="pickMap" role="application" aria-label="Mapa para elegir la ubicación"></div><p class="muted" id="mapNote"></p></div>`;
    }
    if (sub === 'fuentes') {
      const src = D('data/sources.json').sources;
      return head + `<div class="card-ed"><p class="muted">Marca las fuentes que respaldan esta ficha. Para agregar una fuente nueva ve a <a href="#fuentes">Fuentes y créditos</a>.</p>
        <div style="display:grid;gap:4px">${Object.entries(src).map(([k, s]) => `<label class="f check" style="margin:2px 0"><input type="checkbox" data-srcpick="${esc(k)}" ${(p.sources || []).includes(k) ? 'checked' : ''}> <span>${esc(s.title)} <small>— ${esc(s.author)}, ${esc(s.year)}</small></span></label>`).join('')}</div></div>`;
    }
    if (sub === 'eliminar') {
      const kids = places().filter((x) => x.parent === id);
      return head + `<div class="card-ed"><h2>Eliminar este lugar</h2>${kids.length ? `<p class="notice warn">No se puede eliminar: contiene ${kids.length} lugar(es): ${kids.map((k) => esc(pname(k.id))).join(', ')}. Cámbialos de lugar contenedor primero.</p>` : `
        <p>Se eliminarán su ficha en los 4 idiomas, sus narraciones, sus fotografías y audios, y se quitará de las rutas y del pasaporte. Los cambios se pueden revertir desde el historial.</p>
        <label class="f"><span>Escribe <span class="code">${esc(id)}</span> para confirmar</span><input type="text" id="delConfirm" autocomplete="off"></label><button class="btn danger" type="button" id="delPlace" data-id="${esc(id)}">Eliminar definitivamente</button>`}</div>`;
    }
    return head;
  }
  V.lugares.after = ((prev) => (id, sub) => { prev(); if (id && sub === 'ubicacion') initPickMap(id); })(V.lugares.after);
  LIVE.nocoords = (el) => { const p = A.roots.pl; delete p.__nocoords; if (el.checked) p.coords = null; else p.coords = p.coords || { lat: null, lng: null, precision: 'aproximada' }; rerender(); };
  LIVE.coords = () => { const p = A.roots.pl; if (p.coords && p.coords.lat != null && p.coords.lng != null && window._pm) { window._pmMarker.setLatLng([p.coords.lat, p.coords.lng]); } };
  function initPickMap(id) {
    const el = $('#pickMap'); if (!el) return;
    if (!window.L || !navigator.onLine) { el.outerHTML = '<p class="notice">El mapa necesita conexión a internet. Puedes escribir las coordenadas manualmente.</p>'; return; }
    const p = P(id); const c = p.coords && p.coords.lat != null ? [p.coords.lat, p.coords.lng] : [-23.1, -69.45];
    const m = L.map(el).setView(c, p.coords ? 12 : 9); window._pm = m;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(m);
    window._pmMarker = L.marker(c, { draggable: true }).addTo(m);
    const setLL = (ll) => { p.coords = Object.assign(p.coords || { precision: 'aproximada' }, { lat: +ll.lat.toFixed(5), lng: +ll.lng.toFixed(5) }); markDirty('data/places.json'); $('[data-p="coords.lat"]').value = p.coords.lat; $('[data-p="coords.lng"]').value = p.coords.lng; window._pmMarker.setLatLng(ll); };
    m.on('click', (e) => setLL(e.latlng)); window._pmMarker.on('dragend', () => setLL(window._pmMarker.getLatLng()));
  }
  document.addEventListener('change', (e) => {
    const k = e.target.dataset && e.target.dataset.srcpick; if (!k) return;
    const p = A.roots.pl; p.sources = p.sources || [];
    if (e.target.checked) { if (!p.sources.includes(k)) p.sources.push(k); } else p.sources = p.sources.filter((x) => x !== k);
    markDirty('data/places.json');
  });
  document.addEventListener('click', (e) => {
    const lb = e.target.closest('[data-lang]'); if (lb && lb.closest('.ltabs')) { A.lang = lb.dataset.lang; rerender(); return; }
    const d = e.target.closest('#delPlace'); if (!d) return;
    const id = d.dataset.id; if ($('#delConfirm').value.trim() !== id) { toast('Escribe el identificador exacto para confirmar.'); return; }
    deletePlace(id); location.hash = '#lugares'; toast('Lugar eliminado. Presiona «Guardar y publicar» para confirmar.');
  });
  function deletePlace(id) {
    const pl = D('data/places.json'); pl.places = pl.places.filter((p) => p.id !== id);
    LANGS.forEach((l) => { if (content(l).places) delete content(l).places[id]; if (narr(l)) delete narr(l)[id]; markDirty(`i18n/content/${l}.json`, `i18n/narration/${l}.json`); });
    D('data/routes.json').routes.forEach((r) => { r.places = r.places.filter((x) => x !== id); });
    const pp = D('data/passport.json'); delete (pp.stamps || {})[id]; pp.points = (pp.points || []).filter((x) => x.place !== id);
    (D('data/memorias.json').items || []).forEach((m) => { if (m.place === id) { m.placeText = pname(id); delete m.place; } });
    listDir(`assets/photos/${id}/`).concat(listDir(`assets/audio/${id}/`)).forEach(stageDelete);
    markDirty('data/places.json', 'data/routes.json', 'data/passport.json', 'data/memorias.json');
  }

  // ---------- Fotografías y portada ----------
  const CREDITS_HEADER = `# Créditos de las fotografías de este lugar (administrado desde el panel)
# Formato: archivo | autor | fuente | licencia | época | descripción
# «propia» = Fotografía: Millaray Torres Barraza | Phaxsi Warmi. «*» = todas las fotos de la carpeta.
`;
  function parseCredits(txt) {
    const rows = {}, head = [];
    (txt || '').split(/\r?\n/).forEach((line) => {
      const l = line.trim(); if (!l) return; if (l.startsWith('#')) { head.push(line); return; }
      const [file, author = '', source = '', license = '', era = '', desc = ''] = l.split('|').map((x) => x.trim());
      if (file) rows[file.toLowerCase()] = { file, author, source, license, era: /hist/i.test(era) ? 'histórica' : (/actual|current/i.test(era) ? 'actual' : ''), desc };
    });
    return { rows, head: head.length ? head.join('\n') + '\n' : CREDITS_HEADER };
  }
  function serializeCredits(c) { return c.head + Object.values(c.rows).map((r) => [r.file, r.author, r.source, r.license, r.era, r.desc].map((x) => String(x || '').replace(/\|/g, '/')).join(' | ')).join('\n') + '\n'; }
  const CRED = {}; // caché de créditos por carpeta
  async function credits(id) {
    const path = `assets/photos/${id}/creditos.txt`;
    if (CRED[id]) return CRED[id];
    let txt = '';
    const w = A.stage.writes.get(path);
    if (w && w.text != null) txt = w.text; else if (A.tree.has(path)) { try { txt = await readText(path); } catch { } }
    return (CRED[id] = parseCredits(txt));
  }
  function stageCredits(id) { stageWrite(`assets/photos/${id}/creditos.txt`, { text: serializeCredits(CRED[id]) }); }
  const isImg = (p) => /\.(jpe?g|png|webp)$/i.test(p);
  const previewSrc = (path) => { const w = A.stage.writes.get(path); if (w && w.preview) return w.preview; return rawURL(path); };

  V.fotos = (id) => {
    if (!id) {
      return `<h1>Fotografías y portada</h1><p class="lead">Sube fotografías reales para cada lugar. Se optimizan automáticamente (máximo 2000 px y alrededor de 500 KB) antes de publicarse. La primera foto («principal») se usa en tarjetas, ficha, mapa, rutas y reproductor.</p>
        <div class="card-ed"><h2>Portada de la página de inicio</h2><p class="muted">Fotografía panorámica horizontal (ideal 2400 × 1350 px). Si no hay portada, se usa la foto de un lugar destacado o la ilustración.</p><a class="btn" href="#fotos/_portada">Administrar portada</a> ${photosOf('_portada').length ? '<span class="ok">✓ portada publicada</span>' : '<span class="na">sin portada</span>'}</div>
        <div class="tblwrap"><table class="tbl"><thead><tr><th>Lugar</th><th>Fotografías</th><th></th></tr></thead><tbody>${places().map((p) => `<tr><td>${esc(pname(p.id))}<br><span class="code">assets/photos/${esc(p.id)}/</span></td><td>${photosOf(p.id).length}</td><td><a class="btn small" href="#fotos/${encodeURIComponent(p.id)}">Administrar</a></td></tr>`).join('')}</tbody></table></div>`;
    }
    const isCover = id === '_portada';
    if (!isCover && !P(id)) return '<p class="notice warn">Lugar no encontrado.</p>';
    const files = photosOf(id);
    const cfg = D('data/config.json'); cfg.cover = cfg.cover || {}; cfg.cover.alt = cfg.cover.alt || {};
    const r = root('cfg', cfg, 'data/config.json');
    return `<p><a href="#fotos">← Fotografías</a></p><h1>${isCover ? 'Portada de inicio' : esc(pname(id))}</h1><p class="muted">Carpeta: <span class="code">assets/photos/${esc(id)}/</span></p>
      <div class="drop" id="drop"><p style="margin:0 0 10px"><strong>Arrastra aquí tus fotografías</strong> o elígelas desde tu dispositivo (JPG, PNG o WebP).</p>
        <label class="btn" style="cursor:pointer">Elegir fotografías<input type="file" id="photoInput" accept="image/jpeg,image/png,image/webp" ${isCover ? '' : 'multiple'} hidden></label>
        <div class="cols" style="max-width:640px;margin:12px auto 0;text-align:left">
          <label class="f"><span>Autor</span><select id="upAuthor"><option value="propia">Fotografía propia (Millaray Torres Barraza | Phaxsi Warmi)</option><option value="otro">Otra persona o institución</option></select></label>
          <label class="f"><span>Época</span><select id="upEra"><option value="actual">Actual</option><option value="histórica">Histórica</option></select></label></div>
        <p class="muted" style="margin:6px 0 0;font-size:.86rem">Usa solo fotografías reales del lugar, propias o con autorización. No uses imágenes generadas por inteligencia artificial.</p></div>
      <p id="upMsg" aria-live="polite"></p>
      <h2>Fotografías (${files.length})</h2>
      ${files.length ? `<div class="thumbs" id="thumbs"></div>` : `<p class="muted">Aún no hay fotografías en esta carpeta.</p>`}
      ${isCover ? `<div class="card-ed"><h2>Texto alternativo de la portada</h2><p class="muted">Describe la imagen para personas que usan lectores de pantalla.</p>${LANGS.map((l) => inp(r, 'cover.alt.' + l, LN[l], cfg.cover.alt[l])).join('')}</div>` : ''}`;
  };
  V.fotos.after = async (id) => {
    if (!id) return;
    const files = photosOf(id); const cr = await credits(id);
    const box = $('#thumbs');
    if (box) box.innerHTML = files.map((path, i) => {
      const f = path.split('/').pop(), c = cr.rows[f.toLowerCase()] || {};
      return `<figure data-file="${esc(f)}"><img src="${esc(previewSrc(path))}" alt="" loading="lazy"><figcaption>
        <strong>${esc(f)}</strong>${i === 0 ? ' <span class="pill-st">principal</span>' : ''}
        <label class="f" style="margin:0"><span>Autor <small>(«propia» = tuya)</small></span><input class="inl" data-cr="author" value="${esc(c.author || '')}"></label>
        <label class="f" style="margin:0"><span>Fuente o archivo</span><input class="inl" data-cr="source" value="${esc(c.source || '')}"></label>
        <label class="f" style="margin:0"><span>Licencia o permiso</span><input class="inl" data-cr="license" value="${esc(c.license || '')}"></label>
        <label class="f" style="margin:0"><span>Época</span><select class="inl" data-cr="era"><option value="">—</option><option ${c.era === 'actual' ? 'selected' : ''}>actual</option><option ${c.era === 'histórica' ? 'selected' : ''}>histórica</option></select></label>
        <label class="f" style="margin:0"><span>Descripción (texto alternativo)</span><textarea class="inl" data-cr="desc" style="min-height:60px">${esc(c.desc || '')}</textarea></label>
        <div class="rowact">${i > 0 && id !== '_portada' ? `<button class="mini" type="button" data-mkmain="${esc(f)}">Usar como principal</button>` : ''}<label class="mini" style="cursor:pointer;display:inline-flex;align-items:center">Reemplazar<input type="file" data-replace="${esc(f)}" accept="image/jpeg,image/png,image/webp" hidden></label><button class="mini danger" type="button" data-delphoto="${esc(f)}">Eliminar</button></div></figcaption></figure>`;
    }).join('');
    const drop = $('#drop');
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); uploadPhotos(id, [...e.dataTransfer.files]); };
    $('#photoInput').onchange = (e) => uploadPhotos(id, [...e.target.files]);
  };
  async function uploadPhotos(id, files) {
    const msg = $('#upMsg'); const cr = await credits(id);
    const author = $('#upAuthor').value === 'propia' ? 'propia' : '', era = $('#upEra').value;
    let existing = photosOf(id).map((p) => p.split('/').pop().toLowerCase());
    for (const f of files) {
      try {
        msg.innerHTML = `<span class="spinner"></span> Optimizando ${esc(f.name)}…`;
        const img = await prepareImage(f);
        let name;
        if (id === '_portada') { existing.forEach((n) => stageDelete(`assets/photos/${id}/${n}`)); delete cr.rows; cr.rows = {}; name = 'portada.' + img.ext; existing = []; }
        else if (!existing.some((n) => /^principal\./.test(n))) name = 'principal.' + img.ext;
        else { let k = 1; while (existing.some((n) => n.startsWith(`foto-${String(k).padStart(2, '0')}.`))) k++; name = `foto-${String(k).padStart(2, '0')}.${img.ext}`; }
        const path = `assets/photos/${id}/${name}`;
        stageWrite(path, { b64: await fileToB64(img.blob), preview: URL.createObjectURL(img.blob), size: img.blob.size });
        existing.push(name);
        cr.rows[name] = { file: name, author, source: '', license: '', era, desc: '' };
        msg.textContent = `${f.name} → ${name} (${img.w}×${img.h}, ${fmtBytes(img.blob.size)}${img.changed ? ', optimizada' : ''}).`;
      } catch (e) { msg.textContent = `${f.name}: ${e.message}`; }
    }
    stageCredits(id); rerender();
  }
  document.addEventListener('change', async (e) => {
    const el = e.target; const fig = el.closest && el.closest('figure[data-file]');
    if (el.dataset && el.dataset.replace) {
      const id = decodeURIComponent(location.hash.split('/')[1] || ''); const f = el.files[0]; if (!f) return;
      const img = await prepareImage(f); const old = el.dataset.replace; const base = old.replace(/\.[^.]+$/, '');
      const name = base + '.' + img.ext; if (name !== old) stageDelete(`assets/photos/${id}/${old}`);
      stageWrite(`assets/photos/${id}/${name}`, { b64: await fileToB64(img.blob), preview: URL.createObjectURL(img.blob), size: img.blob.size });
      const cr = await credits(id); if (name !== old && cr.rows[old.toLowerCase()]) { cr.rows[name] = Object.assign(cr.rows[old.toLowerCase()], { file: name }); delete cr.rows[old.toLowerCase()]; stageCredits(id); }
      toast('Fotografía reemplazada (pendiente de guardar).'); rerender(); return;
    }
    if (fig && el.dataset && el.dataset.cr) onCred(el);
  });
  document.addEventListener('input', (e) => { const el = e.target; if (el.dataset && el.dataset.cr && el.tagName !== 'SELECT') onCred(el); });
  async function onCred(el) {
    const id = decodeURIComponent(location.hash.split('/')[1] || ''); const fig = el.closest('figure[data-file]'); const f = fig.dataset.file;
    const cr = await credits(id); const row = cr.rows[f.toLowerCase()] || (cr.rows[f.toLowerCase()] = { file: f });
    row[el.dataset.cr] = el.value; stageCredits(id);
  }
  document.addEventListener('click', async (e) => {
    const id = decodeURIComponent(location.hash.split('/')[1] || '');
    const del = e.target.closest('[data-delphoto]');
    if (del) { if (!confirm('¿Eliminar esta fotografía?')) return; const f = del.dataset.delphoto; stageDelete(`assets/photos/${id}/${f}`); const cr = await credits(id); delete cr.rows[f.toLowerCase()]; stageCredits(id); rerender(); return; }
    const mm = e.target.closest('[data-mkmain]');
    if (mm) { // intercambia nombres: la foto elegida pasa a ser «principal»
      const f = mm.dataset.mkmain, files = photosOf(id).map((p) => p.split('/').pop()); const main = files.find((n) => /^principal\./i.test(n));
      const src = `assets/photos/${id}/${f}`; const ext = f.split('.').pop();
      const blobOf = (p) => A.stage.writes.get(p) || (A.tree.get(p) ? { sha: A.tree.get(p).sha } : null);
      const a = blobOf(src); const b = main ? blobOf(`assets/photos/${id}/${main}`) : null;
      stageDelete(src); if (main) stageDelete(`assets/photos/${id}/${main}`);
      stageWrite(`assets/photos/${id}/principal.${ext}`, Object.assign({}, a));
      if (main && b) stageWrite(`assets/photos/${id}/${f.replace(/\.[^.]+$/, '')}.${main.split('.').pop()}`, Object.assign({}, b));
      const cr = await credits(id); const ra = cr.rows[f.toLowerCase()], rb = main ? cr.rows[main.toLowerCase()] : null;
      delete cr.rows[f.toLowerCase()]; if (main) delete cr.rows[main.toLowerCase()];
      if (ra) cr.rows[`principal.${ext}`] = Object.assign(ra, { file: `principal.${ext}` });
      if (rb) { const n = `${f.replace(/\.[^.]+$/, '')}.${main.split('.').pop()}`; cr.rows[n.toLowerCase()] = Object.assign(rb, { file: n }); }
      stageCredits(id); rerender(); toast('Fotografía principal cambiada (pendiente de guardar).');
    }
  });

  // ---------- Audioguías MP3 ----------
  const isSynth = (path) => exists(path.replace(/\.mp3$/, '.json')) && !A.stage.writes.has(path);
  V.audio = () => `<h1>Audioguías narradas (MP3)</h1><p class="lead">Cada lugar tiene una audioguía por idioma. Las marcadas <strong>«sintética»</strong> se generan automáticamente con las voces aprobadas cada vez que cambias el texto de la narración (sección «Lugares» → narración). Si subes una grabación propia, la aplicación la usa en lugar de la voz sintética y el generador ya no la reemplaza.</p>
    <p class="notice">Para volver a la voz sintética después de una grabación propia: usa «Quitar» y luego, en GitHub, <strong>Actions → Audioguías → Run workflow</strong> con el identificador del lugar (ver MANUAL-ADMINISTRACION).</p>
    <p class="notice">Formato: MP3, mono o estéreo, 64–128 kbps. Tamaño recomendado: menos de 8 MB por archivo (máximo 25 MB). Ruta: <span class="code">assets/audio/&lt;lugar&gt;/&lt;idioma&gt;.mp3</span>.</p><p id="auMsg" aria-live="polite"></p>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>Lugar</th>${LANGS.map((l) => `<th>${l.toUpperCase()}</th>`).join('')}</tr></thead><tbody>
    ${places().map((p) => `<tr><td>${esc(pname(p.id))}</td>${LANGS.map((l) => { const path = `assets/audio/${p.id}/${l}.mp3`; const has = exists(path); const w = A.stage.writes.get(path); return `<td style="min-width:150px">${has ? `<span class="ok">✓</span> ${isSynth(path) ? '<span class="muted">sintética</span> ' : (w ? '' : '<span class="muted">grabada</span> ')}${w ? fmtBytes(w.size || 0) + ' (sin guardar)' : fmtBytes((A.tree.get(path) || {}).size || 0)}<div class="rowact" style="margin-top:4px"><button class="mini" type="button" data-play="${esc(path)}" aria-label="Escuchar ${esc(pname(p.id))} ${l}">▶</button><label class="mini" style="cursor:pointer;display:inline-flex;align-items:center">Reemplazar<input type="file" accept="audio/mpeg,.mp3" data-mp3="${esc(path)}" hidden></label><button class="mini danger" type="button" data-delmp3="${esc(path)}">Quitar</button></div>` : `<label class="mini" style="cursor:pointer;display:inline-flex;align-items:center">Subir MP3<input type="file" accept="audio/mpeg,.mp3" data-mp3="${esc(path)}" hidden></label>`}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
    <audio id="auPrev" controls hidden style="width:100%;margin-top:12px"></audio>`;
  document.addEventListener('change', async (e) => {
    const el = e.target; if (!el.dataset || !el.dataset.mp3) return; const f = el.files[0]; if (!f) return;
    const msg = $('#auMsg');
    if (!/\.mp3$/i.test(f.name) && f.type !== 'audio/mpeg') { msg.textContent = 'El archivo debe ser MP3.'; return; }
    if (f.size > 25 * 1048576) { msg.textContent = 'El archivo supera 25 MB. Exporta el audio con menor tasa de bits (64–128 kbps).'; return; }
    msg.innerHTML = '<span class="spinner"></span> Preparando…';
    stageWrite(el.dataset.mp3, { b64: await fileToB64(f), preview: URL.createObjectURL(f), size: f.size });
    const tj = el.dataset.mp3.replace(/\.mp3$/, '.json'); if (exists(tj)) stageDelete(tj); // los tiempos eran de la voz sintética
    msg.textContent = `${f.name} listo para publicar (${fmtBytes(f.size)}).`; rerender();
  });
  document.addEventListener('click', (e) => {
    const pl = e.target.closest('[data-play]'); if (pl) { const a = $('#auPrev'); const w = A.stage.writes.get(pl.dataset.play); a.hidden = false; a.src = w && w.preview ? w.preview : rawURL(pl.dataset.play); a.play().catch(() => { }); return; }
    const d = e.target.closest('[data-delmp3]'); if (d && confirm('¿Quitar este audio? Mientras no haya otro, se usará la voz del dispositivo.')) { stageDelete(d.dataset.delmp3); const tj = d.dataset.delmp3.replace(/\.mp3$/, '.json'); if (exists(tj)) stageDelete(tj); rerender(); }
  });

  // ---------- Rutas ----------
  V.rutas = (id) => {
    const R = D('data/routes.json');
    if (!id) return `<h1>Rutas turísticas</h1><p class="lead">${R.routes.length} rutas. Define su recorrido, modalidad, dificultad y textos en los cuatro idiomas.</p>
      <form class="rowact" id="newRoute" style="margin-bottom:14px"><label class="sr-only" for="nrName">Nombre</label><input id="nrName" class="inl search" placeholder="Nombre de la nueva ruta" required><button class="btn" type="submit">+ Nueva ruta</button></form>
      <div class="tblwrap"><table class="tbl"><thead><tr><th>Ruta</th><th>Lugares</th><th>Modalidad</th><th></th></tr></thead><tbody>${R.routes.map((r) => `<tr><td><strong>${esc(((content('es').routes || {})[r.id] || {}).name || r.id)}</strong><br><span class="code">${esc(r.id)}</span></td><td>${r.places.length}</td><td>${esc(r.mode)}</td><td><a class="btn small" href="#rutas/${encodeURIComponent(r.id)}">Editar</a></td></tr>`).join('')}</tbody></table></div>`;
    const r = R.routes.find((x) => x.id === id); if (!r) return '<p class="notice warn">Ruta no encontrada.</p>';
    const rr = root('rt', r, 'data/routes.json');
    const l = A.lang; const cd = content(l); cd.routes = cd.routes || {}; const c = cd.routes[id] || (cd.routes[id] = {});
    const cr = root('rc', c, `i18n/content/${l}.json`);
    return `<p><a href="#rutas">← Rutas</a></p><h1>${esc(((content('es').routes || {})[id] || {}).name || id)}</h1>
      <div class="card-ed"><div class="cols">${sel(rr, 'mode', 'Modalidad', r.mode, [['walk', 'A pie'], ['car', 'En vehículo'], ['virtual', 'Virtual']])}${sel(rr, 'difficulty', 'Dificultad', r.difficulty, [['low', 'Baja'], ['medium', 'Media'], ['high', 'Alta']])}${sel(rr, 'access', 'Acceso', r.access, ACCESS)}</div>${chk(rr, 'virtual', 'Recorrido virtual (lugares sin acceso)', r.virtual)}</div>
      <div class="card-ed"><h2>Lugares de la ruta (en orden)</h2>${rep(rr, 'places', r.places, (pid, pp) => sel(rr, pp, 'Lugar', pid, places().map((p) => [p.id, pname(p.id)])), places()[0].id, 'Agregar lugar')}</div>
      <div class="card-ed"><h2>Textos</h2>${ltabs(l)}${inp(cr, 'name', 'Nombre', c.name)}${area(cr, 'desc', 'Descripción', c.desc)}${inp(cr, 'time', 'Tiempo estimado', c.time)}${area(cr, 'safety', 'Seguridad', c.safety)}</div>
      <div class="card-ed"><h2>Eliminar ruta</h2><button class="btn danger" type="button" id="delRoute" data-id="${esc(id)}">Eliminar esta ruta</button></div>`;
  };
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'newRoute') return; e.preventDefault();
    const nm = $('#nrName').value.trim(); const id = slug('ruta-' + nm.replace(/^ruta\s+/i, '')); const R = D('data/routes.json');
    if (R.routes.some((r) => r.id === id)) { toast('Ya existe una ruta con ese nombre.'); return; }
    R.routes.push({ id, places: [], mode: 'walk', difficulty: 'low', access: 'grey', virtual: false });
    (content('es').routes = content('es').routes || {})[id] = { name: nm, desc: '', time: '', safety: '' };
    markDirty('data/routes.json', 'i18n/content/es.json'); location.hash = '#rutas/' + id;
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#delRoute'); if (!b || !confirm('¿Eliminar esta ruta?')) return;
    const R = D('data/routes.json'); R.routes = R.routes.filter((r) => r.id !== b.dataset.id);
    LANGS.forEach((l) => { if (content(l).routes) { delete content(l).routes[b.dataset.id]; markDirty(`i18n/content/${l}.json`); } });
    markDirty('data/routes.json'); location.hash = '#rutas';
  });

  // ---------- Categorías ----------
  V.categorias = () => {
    const pl = D('data/places.json'); pl.categories = cats();
    const r = root('cat', pl, 'data/places.json');
    const u = {}; LANGS.forEach((l) => { u[l] = root('u' + l, ui(l), `i18n/ui/${l}.json`); });
    return `<h1>Categorías</h1><p class="lead">Las categorías principales aparecen en Explorar, el mapa y el pasaporte. «Memoria» es una categoría secundaria que se muestra dentro de su lugar contenedor.</p>
      ${pl.categories.map((c, i) => `<div class="card-ed"><h2>${esc(catLabel(c.id))} <span class="code">${esc(c.id)}</span></h2><div class="cols">
        <label class="f"><span>Color</span><input type="color" data-r="${r}" data-p="categories.${i}.color" value="${esc(c.color || '#733F30')}" style="min-height:44px;width:100%"></label>
        ${sel(r, `categories.${i}.illus`, 'Ilustración', c.illus || 'town', ['rail', 'nitrate', 'mine', 'town', 'memory', 'water'].map((x) => [x, x]))}</div>
        ${chk(r, `categories.${i}.main`, 'Categoría principal', c.main !== false)}
        <div class="cols">${LANGS.map((l) => inp(u[l], 'cat.' + c.id, 'Nombre · ' + LN[l], ui(l)['cat.' + c.id], { flat: true })).join('')}</div>
        <div class="cols">${LANGS.map((l) => area(u[l], 'cat.' + c.id + '.desc', 'Descripción · ' + LN[l], ui(l)['cat.' + c.id + '.desc'], { flat: true })).join('')}</div>
        ${places().some((p) => p.cat === c.id) ? `<p class="muted">${places().filter((p) => p.cat === c.id).length} lugares usan esta categoría.</p>` : `<button class="mini danger" type="button" data-delcat="${i}">Eliminar categoría</button>`}</div>`).join('')}
      <form class="rowact" id="newCat"><label class="sr-only" for="ncName">Nombre</label><input id="ncName" class="inl search" placeholder="Nombre de la nueva categoría" required><button class="btn" type="submit">+ Nueva categoría</button></form>`;
  };
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'newCat') return; e.preventDefault();
    const nm = $('#ncName').value.trim(); const id = slug(nm); const pl = D('data/places.json'); pl.categories = cats();
    if (!id || pl.categories.some((c) => c.id === id)) { toast('Ese nombre ya existe.'); return; }
    pl.categories.push({ id, color: '#733F30', illus: 'town', main: true });
    LANGS.forEach((l) => { ui(l)['cat.' + id] = nm; ui(l)['cat.' + id + '.desc'] = ''; markDirty(`i18n/ui/${l}.json`); });
    markDirty('data/places.json'); rerender();
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-delcat]'); if (!b || !confirm('¿Eliminar esta categoría?')) return;
    const pl = D('data/places.json'); pl.categories = cats(); pl.categories.splice(+b.dataset.delcat, 1); markDirty('data/places.json'); rerender();
  });

  // ---------- Pasaporte ----------
  function stampPreview(p, ov) {
    const ce = (content('es').places || {})[p.id] || {};
    const yr = ov.year != null && ov.year !== '' ? String(ov.year) : ((ce.timeline || []).map((e) => String(e.d)).find((d) => /^\d{4}$/.test(d.trim())) || '');
    const label = (ov.label && (ov.label.es || ov.label)) || pname(p.id).replace(/^(Oficina Salitrera|Edificio de la|Localidad de|Ex )/i, '').trim();
    const effCat = p.cat === 'memoria' && p.parent && P(p.parent) ? P(p.parent).cat : p.cat;
    return window.HDLPStamps ? window.HDLPStamps.svg(p, ov, { effCat, label, year: yr, serial: 'N.º ' + String(places().indexOf(p) + 1).padStart(2, '0'), uid: 'adm' }) : '';
  }
  V.pasaporte = (id) => {
    const pp = D('data/passport.json'); pp.stamps = pp.stamps || {}; pp.points = pp.points || [];
    const cfg = D('data/config.json'); cfg.gps = cfg.gps || {};
    const g = root('gps', cfg, 'data/config.json'); const r = root('pp', pp, 'data/passport.json');
    if (id) {
      const p = P(id); if (!p) return '<p class="notice warn">Lugar no encontrado.</p>';
      const ov = pp.stamps[id] || (pp.stamps[id] = {});
      return `<p><a href="#pasaporte">← Pasaporte</a></p><h1>Sello de ${esc(pname(id))}</h1>
        <div class="card-ed" style="display:grid;gap:20px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));align-items:start"><div id="stampPrev" style="width:200px">${stampPreview(p, ov)}</div><div>
        ${sel(r, `stamps.${id}.shape`, 'Forma', ov.shape || '', [['', 'Automática (según categoría)'], ...window.HDLPStamps.SHAPES.map((s) => [s, { circle: 'Círculo', hex: 'Hexágono', oct: 'Octágono', rect: 'Rectángulo', oval: 'Óvalo' }[s]])], { t: 'opt', live: 'stamp' })}
        ${sel(r, `stamps.${id}.glyph`, 'Ícono', ov.glyph || '', [['', 'Automático'], ...window.HDLPStamps.GLYPHS.map((s) => [s, s])], { t: 'opt', live: 'stamp' })}
        ${sel(r, `stamps.${id}.color`, 'Tinta', ov.color || '', [['', 'Automática'], ...window.HDLPStamps.INKS.map((c) => [c, c])], { t: 'opt', live: 'stamp' })}
        ${inp(r, `stamps.${id}.label`, 'Texto del sello', typeof ov.label === 'string' ? ov.label : '', { t: 'opt', live: 'stamp', help: 'vacío = nombre del lugar' })}
        ${inp(r, `stamps.${id}.year`, 'Año del sello', ov.year, { t: 'opt', live: 'stamp', help: 'vacío = primer año de la línea de tiempo' })}
        ${inp(r, `stamps.${id}.radius`, 'Radio de validación propio (metros)', ov.radius, { type: 'number', t: 'num', help: `vacío = ${cfg.gps.radius || 300} m` })}
        ${chk(r, `stamps.${id}.onsite`, 'Permitir validar en las coordenadas del lugar', ov.onsite !== false)}</div></div>
        <p class="notice">${p.access === 'red' ? 'Lugar de acceso restringido: su sello solo se obtiene en un punto de validación seguro (agrégalo abajo).' : 'El sello se obtiene en las coordenadas del lugar (o de su lugar contenedor) y en los puntos de validación definidos.'}</p>
        <div class="card-ed"><h2>Puntos de validación de este lugar</h2><p class="muted">Útiles para lugares restringidos o de difícil acceso: por ejemplo, un mirador, la oficina de turismo o un punto seguro en el camino.</p>
        ${pp.points.map((pt, i) => pt.place === id ? `<div class="rep"><div class="cols">${inp(r, `points.${i}.name.es`, 'Nombre del punto', (pt.name || {}).es)}${inp(r, `points.${i}.lat`, 'Latitud', pt.lat, { type: 'number', step: 'any', t: 'num' })}${inp(r, `points.${i}.lng`, 'Longitud', pt.lng, { type: 'number', step: 'any', t: 'num' })}${inp(r, `points.${i}.radius`, 'Radio (m)', pt.radius, { type: 'number', t: 'num' })}</div><button class="mini danger" type="button" data-delpt="${i}">Quitar punto</button></div>` : '').join('')}
        <button class="mini" type="button" data-addpt="${esc(id)}">+ Agregar punto de validación</button></div>`;
    }
    return `<h1>Pasaporte y GPS</h1><p class="lead">Los visitantes obtienen un sello al validar su visita con GPS (sin seguimiento: la ubicación se consulta solo cuando presionan el botón y no se guarda).</p>
      <div class="card-ed"><h2>Validación por GPS</h2><div class="cols">${inp(g, 'gps.radius', 'Radio de validación (m)', cfg.gps.radius ?? 300, { type: 'number', t: 'num' })}${inp(g, 'gps.radiusGeneral', 'Radio para coordenadas de zona general (m)', cfg.gps.radiusGeneral ?? 2000, { type: 'number', t: 'num' })}${inp(g, 'gps.maxAccuracy', 'Precisión mínima exigida (m)', cfg.gps.maxAccuracy ?? 150, { type: 'number', t: 'num' })}${inp(g, 'gps.nearbyKm', 'Distancia para «Cerca de ti» (km)', cfg.gps.nearbyKm ?? 15, { type: 'number', t: 'num' })}</div></div>
      <h2>Sellos por lugar</h2><div class="thumbs">${places().map((p) => { const ov = pp.stamps[p.id] || {}; const pts = pp.points.filter((x) => x.place === p.id).length; const ok = (p.access !== 'red' && (p.coords || (p.parent && P(p.parent) && P(p.parent).coords))) || pts; return `<figure><a href="#pasaporte/${encodeURIComponent(p.id)}" style="display:block;padding:12px;text-align:center;color:inherit;text-decoration:none"><span style="display:inline-block;width:110px">${stampPreview(p, ov)}</span><figcaption style="padding:6px 0 0"><strong>${esc(pname(p.id))}</strong><span class="${ok ? 'ok' : 'no'}" style="font-size:.8rem">${ok ? '✓ validable' : '✗ sin punto de validación'}${pts ? ` · ${pts} punto(s)` : ''}</span></figcaption></a></figure>`; }).join('')}</div>`;
  };
  LIVE.stamp = () => { const id = decodeURIComponent(location.hash.split('/')[1] || ''); const p = P(id); const ov = D('data/passport.json').stamps[id]; Object.keys(ov).forEach((k) => (ov[k] === '' || ov[k] == null) && delete ov[k]); $('#stampPrev').innerHTML = stampPreview(p, ov); };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-addpt]'); const pp = D('data/passport.json');
    if (a) { const p = P(a.dataset.addpt); pp.points.push({ id: slug(a.dataset.addpt + '-' + (pp.points.length + 1)), place: a.dataset.addpt, name: { es: '' }, lat: p && p.coords ? p.coords.lat : null, lng: p && p.coords ? p.coords.lng : null, radius: 300 }); markDirty('data/passport.json'); rerender(); return; }
    const d = e.target.closest('[data-delpt]'); if (d && confirm('¿Quitar este punto?')) { pp.points.splice(+d.dataset.delpt, 1); markDirty('data/passport.json'); rerender(); }
  });

  // ---------- Memorias ----------
  const MEMTYPES = [['foto', 'Fotografía'], ['testimonio', 'Testimonio'], ['recuerdo', 'Recuerdo escrito']];
  V.memorias = (id) => {
    const M = D('data/memorias.json'); M.items = M.items || [];
    const cfg = D('data/config.json'); cfg.memorias = cfg.memorias || {};
    const rc = root('mcfg', cfg, 'data/config.json'); const r = root('mem', M, 'data/memorias.json');
    if (id) {
      const i = M.items.findIndex((m) => m.id === id); if (i < 0) return '<p class="notice warn">Aporte no encontrado.</p>';
      const m = M.items[i]; const pp = `items.${i}`;
      return `<p><a href="#memorias">← Memorias</a></p><h1>${esc(m.title || 'Aporte')}</h1><div class="card-ed"><div class="cols">
        ${sel(r, pp + '.type', 'Tipo', m.type, MEMTYPES)}${sel(r, pp + '.status', 'Estado', m.status || 'published', [['published', 'Publicado'], ['hidden', 'Oculto']])}${sel(r, pp + '.era', 'Época', m.era || '', [['', '—'], ['historical', 'Histórica'], ['current', 'Actual']], { t: 'opt' })}</div>
        ${inp(r, pp + '.title', 'Título', m.title)}${area(r, pp + '.text', 'Descripción o testimonio', m.text, { tall: true })}
        <div class="cols">${inp(r, pp + '.author', 'Autor o autora', m.author)}${inp(r, pp + '.year', 'Año (aunque sea aproximado)', m.year)}
        ${sel(r, pp + '.place', 'Lugar', m.place || '', [['', '— otro lugar —'], ...places().map((p) => [p.id, pname(p.id)])], { t: 'opt' })}${inp(r, pp + '.placeText', 'Otro lugar (texto)', m.placeText, { t: 'opt' })}
        ${inp(r, pp + '.license', 'Licencia o permiso de uso', m.license)}${inp(r, pp + '.recorded', 'Fecha del registro', m.recorded, { type: 'date', t: 'opt' })}</div>
        ${chk(r, pp + '.consent', 'Cuento con la autorización expresa de la persona para publicar este aporte', m.consent)}
        ${m.file ? `<p><img src="${esc(previewSrc(m.file))}" alt="" style="max-width:320px;border-radius:10px"></p>` : ''}
        <div class="rowact"><label class="mini" style="cursor:pointer;display:inline-flex;align-items:center">${m.file ? 'Reemplazar imagen' : 'Adjuntar imagen'}<input type="file" data-memfile="${i}" accept="image/jpeg,image/png,image/webp" hidden></label>
        <label class="mini" style="cursor:pointer;display:inline-flex;align-items:center">${m.audio ? 'Reemplazar audio' : 'Adjuntar audio MP3'}<input type="file" data-memaudio="${i}" accept="audio/mpeg,.mp3" hidden></label>
        <button class="mini danger" type="button" data-delmem="${i}">Eliminar aporte</button></div></div>`;
    }
    const pending = JSON.parse(localStorage.getItem('hdlp.admin.inbox') || '[]');
    const dismissed = new Set(JSON.parse(localStorage.getItem('hdlp.admin.dismissed') || '[]'));
    const inbox = pending.filter((x) => !dismissed.has(x.key));
    return `<h1>Memorias de la comunidad</h1><p class="lead">Publica fotografías, testimonios y recuerdos solo después de revisarlos y con autorización. Nada se publica automáticamente.</p>
      <div class="card-ed"><h2>Formulario para recibir aportes</h2>${inp(rc, 'memorias.formUrl', 'Dirección del formulario de Google Forms', cfg.memorias.formUrl, { type: 'url', ph: 'https://docs.google.com/forms/…' })}
        <details><summary style="cursor:pointer;font-weight:600">Cómo crear el formulario (gratis)</summary><ol class="steps"><li>Entra a <a href="https://forms.google.com" target="_blank" rel="noopener">forms.google.com</a> con tu cuenta y crea un formulario en blanco.</li>
        <li>Agrega estas preguntas: <em>Nombre o seudónimo</em>, <em>Correo o teléfono de contacto</em> (opcional, privado), <em>Tipo de aporte</em> (Fotografía / Testimonio / Recuerdo), <em>Año</em>, <em>Lugar</em>, <em>Título</em>, <em>Descripción o testimonio</em>, <em>Archivo</em> (pregunta «Subir archivo», opcional) y <em>Autorización</em> (casilla: «Autorizo la publicación en Historias de la Pampa y declaro tener derecho a compartir este material»).</li>
        <li>En «Respuestas», vincula una hoja de cálculo. Las respuestas solo las ves tú.</li><li>Presiona «Enviar» → enlace, copia la dirección y pégala arriba.</li></ol></details></div>
      <div class="card-ed"><h2>Revisar aportes recibidos</h2><p class="muted">En tu hoja de respuestas usa <strong>Archivo → Descargar → Valores separados por comas (.csv)</strong> y cárgala aquí. Los datos quedan solo en este navegador; nada se publica hasta que apruebes cada aporte.</p>
        <label class="btn small ghost" style="cursor:pointer">Cargar respuestas (.csv)<input type="file" id="csvIn" accept=".csv,text/csv" hidden></label>
        ${inbox.length ? `<div class="tblwrap" style="margin-top:12px"><table class="tbl"><thead><tr><th>Recibido</th><th>Autor</th><th>Aporte</th><th>Autorización</th><th></th></tr></thead><tbody>${inbox.map((x) => `<tr><td>${esc(x.when || '')}</td><td>${esc(x.author || '—')}</td><td><strong>${esc(x.title || x.type || '')}</strong><br><small>${esc((x.text || '').slice(0, 140))}</small>${x.fileLink ? `<br><a href="${esc(x.fileLink)}" target="_blank" rel="noopener">Ver archivo en Drive ↗</a>` : ''}</td><td>${x.consent ? '<span class="ok">Sí</span>' : '<span class="no">No</span>'}</td><td><div class="rowact"><button class="mini" type="button" data-approve="${esc(x.key)}">Aprobar…</button><button class="mini danger" type="button" data-dismiss="${esc(x.key)}">Descartar</button></div></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted" style="margin-top:10px">No hay aportes pendientes en este navegador.</p>'}</div>
      <h2>Publicados (${M.items.length})</h2><div class="rowact" style="margin-bottom:10px"><button class="btn small" type="button" data-newmem>+ Agregar aporte manualmente</button></div>
      ${M.items.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Aporte</th><th>Tipo</th><th>Autor</th><th>Estado</th><th></th></tr></thead><tbody>${M.items.map((m) => `<tr><td>${esc(m.title || (m.text || '').slice(0, 60))}</td><td>${esc((MEMTYPES.find((x) => x[0] === m.type) || [0, m.type])[1])}</td><td>${esc(m.author || '')}</td><td>${m.status === 'hidden' ? 'Oculto' : (m.consent ? 'Publicado' : '<span class="no">Falta autorización</span>')}</td><td><a class="btn small" href="#memorias/${encodeURIComponent(m.id)}">Editar</a></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Aún no hay aportes publicados.</p>'}`;
  };
  function parseCSV(txt) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < txt.length; i++) { const ch = txt[i];
      if (q) { if (ch === '"') { if (txt[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch; }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim()));
  }
  document.addEventListener('change', async (e) => {
    if (e.target.id === 'csvIn') {
      const f = e.target.files[0]; if (!f) return; const rows = parseCSV(await f.text()); if (rows.length < 2) { toast('El archivo no tiene respuestas.'); return; }
      const h = rows[0].map((x) => x.toLowerCase());
      const col = (...re) => h.findIndex((x) => re.some((r) => r.test(x)));
      const ix = { when: col(/marca temporal|timestamp|fecha/), author: col(/nombre|seud|autor/), type: col(/tipo/), year: col(/año|ano|year/), place: col(/lugar/), title: col(/t[ií]tulo/), text: col(/descrip|testimonio|recuerdo|relato/), file: col(/archivo|foto|imagen|subir/), consent: col(/autoriz|consent|permiso/) };
      const items = rows.slice(1).map((r) => { const g = (k) => (ix[k] >= 0 ? (r[ix[k]] || '').trim() : ''); const it = { when: g('when'), author: g('author'), type: g('type'), year: g('year'), place: g('place'), title: g('title'), text: g('text'), fileLink: (g('file').match(/https?:\/\/\S+/) || [''])[0], consent: /s[ií]|yes|autorizo|true|✓/i.test(g('consent')) }; it.key = String(it.when + '|' + it.author + '|' + it.title).slice(0, 200); return it; });
      localStorage.setItem('hdlp.admin.inbox', JSON.stringify(items)); toast(`${items.length} respuestas cargadas para revisión.`); rerender(); return;
    }
    const mf = e.target.dataset && (e.target.dataset.memfile || e.target.dataset.memaudio);
    if (mf != null && e.target.files[0]) {
      const M = D('data/memorias.json'); const i = +mf; const m = M.items[i]; const f = e.target.files[0];
      if (e.target.dataset.memfile != null) { const img = await prepareImage(f); const path = `assets/memorias/${m.id}.${img.ext}`; if (m.file && m.file !== path) stageDelete(m.file); stageWrite(path, { b64: await fileToB64(img.blob), preview: URL.createObjectURL(img.blob), size: img.blob.size }); m.file = path; }
      else { if (f.size > 25 * 1048576) { toast('El audio supera 25 MB.'); return; } const path = `assets/memorias/${m.id}.mp3`; stageWrite(path, { b64: await fileToB64(f), preview: URL.createObjectURL(f), size: f.size }); m.audio = path; }
      markDirty('data/memorias.json'); rerender();
    }
  });
  document.addEventListener('click', (e) => {
    const M = D('data/memorias.json');
    const nm = e.target.closest('[data-newmem]');
    const ap = e.target.closest('[data-approve]');
    if (nm || ap) {
      let src = {}; if (ap) src = (JSON.parse(localStorage.getItem('hdlp.admin.inbox') || '[]').find((x) => x.key === ap.dataset.approve)) || {};
      const type = /foto|imagen|photo/i.test(src.type || '') ? 'foto' : /testimon/i.test(src.type || '') ? 'testimonio' : (src.type ? 'recuerdo' : 'foto');
      const pl = places().find((p) => src.place && pname(p.id).toLowerCase().includes(src.place.toLowerCase()));
      const id = slug((src.title || src.author || 'aporte') + '-' + Date.now().toString(36));
      M.items.push({ id, type, title: src.title || '', text: src.text || '', author: src.author || '', year: src.year || '', place: pl ? pl.id : undefined, placeText: pl ? undefined : (src.place || undefined), license: src.consent ? 'Autorizado por su autor/a para Historias de la Pampa' : '', consent: !!src.consent, status: 'published', published: new Date().toISOString().slice(0, 10) });
      if (ap) { const d = new Set(JSON.parse(localStorage.getItem('hdlp.admin.dismissed') || '[]')); d.add(ap.dataset.approve); localStorage.setItem('hdlp.admin.dismissed', JSON.stringify([...d])); }
      markDirty('data/memorias.json'); location.hash = '#memorias/' + id;
      if (ap) toast(src.fileLink ? 'Descarga el archivo desde Drive y adjúntalo aquí antes de guardar.' : 'Revisa los datos antes de guardar.', 7000);
      return;
    }
    const ds = e.target.closest('[data-dismiss]'); if (ds) { const d = new Set(JSON.parse(localStorage.getItem('hdlp.admin.dismissed') || '[]')); d.add(ds.dataset.dismiss); localStorage.setItem('hdlp.admin.dismissed', JSON.stringify([...d])); rerender(); return; }
    const dm = e.target.closest('[data-delmem]'); if (dm && confirm('¿Eliminar este aporte y sus archivos?')) { const m = M.items[+dm.dataset.delmem]; if (m.file) stageDelete(m.file); if (m.audio) stageDelete(m.audio); M.items.splice(+dm.dataset.delmem, 1); markDirty('data/memorias.json'); location.hash = '#memorias'; }
  });

  // ---------- Documentos históricos ----------
  V.documentos = () => {
    const Dd = D('data/documents.json'); Dd.items = Dd.items || [];
    const r = root('doc', Dd, 'data/documents.json');
    return `<h1>Documentos históricos</h1><p class="lead">Documentos digitalizados (PDF o imágenes) o enlaces a archivos externos. Aparecen en Memorias → Documentos.</p>
      ${rep(r, 'items', Dd.items, (d, pp) => `<div class="cols">${inp(r, pp + '.title.es', 'Título (español)', (d.title || {}).es)}${inp(r, pp + '.title.en', 'Título (inglés)', (d.title || {}).en)}${inp(r, pp + '.title.pt', 'Título (portugués)', (d.title || {}).pt)}${inp(r, pp + '.title.fr', 'Título (francés)', (d.title || {}).fr)}
        ${inp(r, pp + '.year', 'Año', d.year)}${inp(r, pp + '.author', 'Autor o institución', d.author)}${inp(r, pp + '.source', 'Archivo o procedencia', d.source)}${inp(r, pp + '.license', 'Licencia o permiso', d.license)}${inp(r, pp + '.url', 'Enlace externo (opcional)', d.url, { type: 'url', t: 'opt' })}</div>
        ${area(r, pp + '.desc.es', 'Descripción (español)', (d.desc || {}).es)}<p class="muted">Archivo: ${d.file ? `<a href="${esc(previewSrc(d.file))}" target="_blank" rel="noopener">${esc(d.file)}</a>` : 'ninguno'} <label class="mini" style="cursor:pointer;display:inline-flex;align-items:center">${d.file ? 'Reemplazar' : 'Subir PDF o imagen'}<input type="file" data-docfile="${esc(pp)}" accept="application/pdf,image/jpeg,image/png,image/webp" hidden></label></p>`, { title: { es: '' }, year: '', author: '', source: '', license: '', desc: { es: '' } }, 'Agregar documento')}`;
  };
  document.addEventListener('change', async (e) => {
    const pp = e.target.dataset && e.target.dataset.docfile; if (!pp) return; const f = e.target.files[0]; if (!f) return;
    if (f.size > 25 * 1048576) { toast('El archivo supera 25 MB.'); return; }
    const d = getp(A.roots.doc, pp); const id = slug((d.title && d.title.es) || 'documento') + '-' + Date.now().toString(36);
    let blob = f, ext = (f.name.split('.').pop() || 'pdf').toLowerCase();
    if (/^image\//.test(f.type)) { const img = await prepareImage(f, { maxSide: 2600, maxKB: 1200 }); blob = img.blob; ext = img.ext; }
    const path = `assets/docs/${id}.${ext}`; if (d.file) stageDelete(d.file);
    stageWrite(path, { b64: await fileToB64(blob), preview: URL.createObjectURL(blob), size: blob.size }); d.file = path; markDirty('data/documents.json'); rerender();
  });

  // ---------- Actividades educativas ----------
  V.actividades = () => {
    const Ac = D('data/activities.json'); Ac.questions = Ac.questions || [];
    const r = root('act', Ac, 'data/activities.json');
    return `<h1>Actividades educativas</h1><p class="lead">La aplicación genera automáticamente preguntas de trivia y pares de memoria con los datos verificados de las fichas (categorías, rutas, líneas de tiempo y decretos), en los cuatro idiomas. Aquí puedes agregar preguntas propias.</p>
      <div class="card-ed">${chk(r, 'auto', 'Generar preguntas automáticamente desde las fichas', Ac.auto !== false)}</div>
      <h2>Preguntas propias (${Ac.questions.length})</h2>
      ${rep(r, 'questions', Ac.questions, (q, pp) => `<div class="cols">${sel(r, pp + '.level', 'Nivel', q.level || 'medio', [['facil', 'Fácil'], ['medio', 'Medio'], ['dificil', 'Difícil']])}${sel(r, pp + '.place', 'Lugar relacionado', q.place || '', [['', '—'], ...places().map((p) => [p.id, pname(p.id)])], { t: 'opt' })}${inp(r, pp + '.answer', 'Respuesta correcta (n.º de opción, desde 0)', q.answer ?? 0, { type: 'number', t: 'num' })}</div>
        ${LANGS.map((l) => `<details ${l === 'es' ? 'open' : ''}><summary style="cursor:pointer;font-weight:600">${LN[l]}</summary>${inp(r, `${pp}.q.${l}`, 'Pregunta', (q.q || {})[l])}<div class="cols">${[0, 1, 2, 3].map((k) => inp(r, `${pp}.options.${k}.${l}`, 'Opción ' + k, ((q.options || [])[k] || {})[l])).join('')}</div>${inp(r, `${pp}.explain.${l}`, 'Explicación (opcional)', (q.explain || {})[l])}</details>`).join('')}`, { level: 'medio', q: { es: '' }, options: [{ es: '' }, { es: '' }, { es: '' }, { es: '' }], answer: 0 }, 'Agregar pregunta')}
      <p class="notice">Usa solo información verificada y cita la ficha relacionada. Las opciones vacías no se muestran.</p>`;
  };

  // ---------- Fuentes y créditos ----------
  V.fuentes = () => {
    const Sd = D('data/sources.json'); const r = root('src', Sd, 'data/sources.json');
    const keys = Object.keys(Sd.sources);
    return `<h1>Fuentes y créditos</h1><p class="lead">${keys.length} fuentes. Se muestran en cada ficha y en la sección Fuentes históricas.</p>
      <div class="card-ed">${inp(r, 'consulted', 'Fecha de última consulta', Sd.consulted, { type: 'date' })}</div>
      <form class="rowact" id="newSrc" style="margin-bottom:10px"><label class="sr-only" for="nsTitle">Título</label><input id="nsTitle" class="inl search" placeholder="Título de la nueva fuente" required><button class="btn" type="submit">+ Agregar fuente</button></form>
      ${keys.map((k) => { const s = Sd.sources[k]; const used = places().filter((p) => (p.sources || []).includes(k)).length; return `<details class="card-ed"><summary style="cursor:pointer"><strong>${esc(s.title)}</strong> <small class="muted">— ${esc(s.author)} · usada en ${used} ficha(s)</small></summary>
        <div class="cols">${inp(r, `sources.${k}.title`, 'Título', s.title)}${inp(r, `sources.${k}.author`, 'Autor o institución', s.author)}${inp(r, `sources.${k}.year`, 'Año', s.year)}${inp(r, `sources.${k}.url`, 'Enlace', s.url, { type: 'url' })}</div>
        ${area(r, `sources.${k}.supports`, 'Qué información respalda', s.supports)}<button class="mini danger" type="button" data-delsrc="${esc(k)}">Eliminar fuente</button></details>`; }).join('')}
      <div class="card-ed"><h2>Créditos del proyecto</h2><p class="muted">Textos de «Acerca del proyecto» (por idioma) se editan en <a href="#traducciones">Traducciones</a> (claves <span class="code">about.*</span>). Los créditos de cada fotografía se editan en <a href="#fotos">Fotografías</a>.</p></div>`;
  };
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'newSrc') return; e.preventDefault();
    const t = $('#nsTitle').value.trim(); const Sd = D('data/sources.json'); let k = slug(t).slice(0, 30) || 'fuente'; while (Sd.sources[k]) k += '-2';
    Sd.sources[k] = { title: t, author: '', year: '', url: '', supports: '' }; markDirty('data/sources.json'); rerender();
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-delsrc]'); if (!b) return; const k = b.dataset.delsrc;
    const used = places().filter((p) => (p.sources || []).includes(k));
    if (!confirm(used.length ? `Esta fuente se usa en ${used.length} ficha(s). Se quitará de ellas. ¿Eliminar?` : '¿Eliminar esta fuente?')) return;
    used.forEach((p) => { p.sources = p.sources.filter((x) => x !== k); }); delete D('data/sources.json').sources[k];
    markDirty('data/sources.json', 'data/places.json'); rerender();
  });

  // ---------- Traducciones ----------
  V.traducciones = () => {
    const q = (sessionStorage.getItem('adm.tq') || '').toLowerCase(); const only = sessionStorage.getItem('adm.tmiss') === '1';
    const keys = Object.keys(ui('es')).filter((k) => typeof ui('es')[k] === 'string');
    const shown = keys.filter((k) => (!q || (k + ' ' + LANGS.map((l) => ui(l)[k] || '').join(' ')).toLowerCase().includes(q)) && (!only || LANGS.some((l) => !ui(l)[k]))).slice(0, 80);
    const u = {}; LANGS.forEach((l) => { u[l] = root('t' + l, ui(l), `i18n/ui/${l}.json`); });
    const missing = LANGS.slice(1).map((l) => [l, places().filter((p) => !((content(l).places || {})[p.id] || {}).intro).map((p) => p.id)]);
    return `<h1>Traducciones</h1><p class="lead">Textos de la interfaz en los cuatro idiomas. Los textos de cada ficha se traducen en <a href="#lugares">Lugares</a> (pestañas por idioma).</p>
      <div class="card-ed"><h2>Fichas sin traducir</h2>${missing.map(([l, ids]) => `<p><strong>${LN[l]}:</strong> ${ids.length ? ids.map((id) => `<a href="#lugares/${encodeURIComponent(id)}/textos" data-golang="${l}">${esc(pname(id))}</a>`).join(', ') : '<span class="ok">todas traducidas ✓</span>'}</p>`).join('')}</div>
      <div class="rowact" style="margin:14px 0"><label class="sr-only" for="tq">Buscar</label><input id="tq" class="inl search" type="search" placeholder="Buscar texto o clave…" value="${esc(q)}"><label class="f check" style="margin:0"><input type="checkbox" id="tmiss" ${only ? 'checked' : ''}> <span>Solo faltantes</span></label></div>
      <p class="muted">Mostrando ${shown.length} de ${keys.length} textos.</p>
      ${shown.map((k) => `<div class="card-ed"><span class="code">${esc(k)}</span><div class="cols">${LANGS.map((l) => `<label class="f"><span>${LN[l]}</span><textarea style="min-height:64px" data-r="${u[l]}" data-p="${esc(k)}" data-flat="1">${esc(ui(l)[k] || '')}</textarea></label>`).join('')}</div></div>`).join('')}`;
  };
  V.traducciones.after = () => {
    const q = $('#tq'); q.oninput = () => { sessionStorage.setItem('adm.tq', q.value); clearTimeout(q.h); q.h = setTimeout(() => { rerender(); const n = $('#tq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 350); };
    $('#tmiss').onchange = (e) => { sessionStorage.setItem('adm.tmiss', e.target.checked ? '1' : '0'); rerender(); };
  };
  document.addEventListener('click', (e) => { const a = e.target.closest('[data-golang]'); if (a) A.lang = a.dataset.golang; });

  // ---------- Configuración ----------
  V.config = () => {
    const cfg = D('data/config.json'); cfg.home = cfg.home || {}; const r = root('cf', cfg, 'data/config.json');
    return `<h1>Configuración</h1>
      <div class="card-ed"><h2>Portada</h2><p>La fotografía de portada se administra en <a href="#fotos/_portada">Fotografías → Portada</a>.</p>${inp(r, 'home.featured', 'Cantidad de lugares en «Lugares imperdibles»', cfg.home.featured ?? 5, { type: 'number', t: 'num' })}<p class="muted">Los lugares se marcan como destacados en cada ficha (Datos generales).</p></div>
      <div class="card-ed"><h2>Pasaporte y GPS</h2><p><a href="#pasaporte">Configurar radios de validación, sellos y puntos seguros →</a></p></div>
      <div class="card-ed"><h2>Memorias</h2><p><a href="#memorias">Formulario de aportes y revisión →</a></p></div>
      <div class="card-ed"><h2>Seguridad de la llave</h2><ul><li>Usa una llave «fine-grained» limitada a este repositorio con el permiso <em>Contents: Read and write</em>.</li><li>Ponle fecha de expiración y renuévala cuando venza.</li><li>Si crees que alguien la vio, elimínala en GitHub (Settings → Developer settings → Fine-grained tokens) y crea otra.</li><li>Presiona «Salir» al terminar, sobre todo en equipos compartidos.</li></ul></div>`;
  };

  // ---------- Historial ----------
  V.historial = () => `<h1>Historial de cambios</h1><p class="lead">Últimos cambios publicados. Puedes revertir un cambio: se crea un nuevo cambio que devuelve los archivos a su estado anterior.</p><div id="hist"><p><span class="spinner"></span> Cargando…</p></div>`;
  V.historial.after = async () => {
    try {
      const list = await gh(`${repoPath()}/commits?sha=${encodeURIComponent(A.cfg.branch)}&per_page=15`);
      $('#hist').innerHTML = `<div class="tblwrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Descripción</th><th>Autor</th><th></th></tr></thead><tbody>${list.map((c, i) => `<tr><td>${esc(new Date(c.commit.author.date).toLocaleString('es-CL'))}</td><td>${esc(c.commit.message.split('\n')[0])}</td><td>${esc(c.commit.author.name)}</td><td><div class="rowact"><a class="mini" href="${esc(c.html_url)}" target="_blank" rel="noopener">Ver ↗</a>${i < 14 && c.parents && c.parents.length === 1 ? `<button class="mini" type="button" data-revert="${esc(c.sha)}">Revertir</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>`;
    } catch (e) { $('#hist').innerHTML = `<p class="notice warn">No fue posible cargar el historial: ${esc(e.message)}</p>`; }
  };
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-revert]'); if (!b) return;
    if (pendingCount()) { toast('Guarda o descarta tus cambios pendientes antes de revertir.'); return; }
    if (!confirm('¿Revertir este cambio? Se publicará un nuevo cambio que deshace sus modificaciones.')) return;
    b.disabled = true;
    try {
      const c = await gh(`${repoPath()}/commits/${b.dataset.revert}`); const parent = c.parents[0].sha;
      for (const f of c.files || []) {
        if (f.status === 'added') stageDelete(f.filename);
        else { const prevName = f.previous_filename || f.filename; const info = await gh(`${repoPath()}/contents/${encPath(prevName)}?ref=${parent}`); stageWrite(prevName, { sha: info.sha }); if (f.previous_filename) stageDelete(f.filename); }
      }
      await commitAll(`Revertir: ${c.commit.message.split('\n')[0]}`);
      for (const p of [...DATA_FILES, ...I18N_FILES]) if (A.tree.has(p)) { try { A.data[p] = JSON.parse(await readText(p)); } catch { } }
      A.orig = clone(A.data); toast('Cambio revertido. El sitio se actualizará en unos minutos.'); route();
    } catch (err) { b.disabled = false; toast('No fue posible revertir: ' + err.message, 8000); }
  });

  // ---------- inicio ----------
  const saved = loadCfg();
  if (saved && saved.token) start(saved, !!localStorage.getItem('hdlp.admin')); else renderLogin();
})();
