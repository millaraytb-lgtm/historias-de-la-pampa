/* Historias de la Pampa – generador de sellos del Pasaporte de la Pampa.
   Diseños originales del proyecto, creados a partir de los datos de cada lugar.
   Compartido por la aplicación (app.js) y el panel de administración (admin.html). */
(function (g) {
  'use strict';
  var INKS = ['#733F30', '#5E1A24', '#5B2A6E', '#25211D', '#9A5432', '#2F5E63', '#6B4A1F'];
  var SHAPES = ['circle', 'hex', 'oct', 'rect', 'oval'];
  var SHAPE_BY_CAT = { ferroviario: 'hex', salitrero: 'circle', minero: 'oct', localidad: 'rect', memoria: 'oval' };
  var GLYPHS = {
    loco: '<path d="M-22 8h40M-18 8V-6h14v-8h8v8h14V8M-14 8a5 5 0 1 0 0 .1M6 8a5 5 0 1 0 0 .1M18 -6v-8h4"/>',
    station: '<path d="M-22 12h44M-18 12V-4l18-12 18 12v16M-8 12V2h16v10M-14 -4h28"/>',
    turntable: '<circle r="16"/><circle r="4"/><path d="M-16 0h32M-11 -11l22 22"/>',
    tower: '<path d="M-10 -16h20v12h-20zM-8 -4l-6 18M8 -4l6 18M-11 6h22M0 -4v18"/>',
    gear: '<circle r="7"/><path d="M0 -16v6M0 10v6M-16 0h6M10 0h6M-11 -11l4 4M7 7l4 4M11 -11l-4 4M-7 7l-4 4"/>',
    wagon: '<path d="M-22 6h44M-20 6V-10h40V6M-12 6a4 4 0 1 0 0 .1M12 6a4 4 0 1 0 0 .1M-14 -4h28"/>',
    factory: '<path d="M-22 14V-2l10 6V-2l10 6V-14h6v28zM-22 14h44M10 -14v-6"/>',
    houses: '<path d="M-22 12V0l10-8 10 8v12M2 12V-2l10-8 10 8v14M-22 12h44"/>',
    cross: '<path d="M0 -18v34M-9 -8h18M-14 16h28"/>',
    obelisk: '<path d="M-5 14l2-28h6l2 28zM-12 14h24M-3 -14l3-5 3 5"/>',
    headframe: '<path d="M-14 14l10-30h8l10 30M-9 0h18M-6 -8h12M0 -16v-4M-18 14h36"/>',
    mountain: '<path d="M-22 12l12-18 8 10 6-8 18 16zM-4 -14l8 8M2 -16l-8 10"/>',
    pick: '<path d="M-10 -14c10 0 18 6 22 14-8-4-18-4-26 0M-2 -10 L-14 14"/>'
  };
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function glyphFor(p, effCat) {
    var id = p.id;
    if (p.loco || p.tech) return 'loco';
    if (/tornamesa/.test(id)) return 'turntable';
    if (/torre/.test(id)) return 'tower';
    if (/maestranza|casa-de-maquinas/.test(id)) return 'gear';
    if (/coches|carro/.test(id)) return 'wagon';
    if (/cementerio/.test(id)) return 'cross';
    if (/mausoleo/.test(id)) return 'obelisk';
    if (/pique/.test(id)) return 'headframe';
    if (/caracoles/.test(id)) return 'mountain';
    if (effCat === 'salitrero') return 'factory';
    if (effCat === 'localidad') return 'houses';
    if (effCat === 'minero') return 'pick';
    return 'station';
  }
  // p: lugar; ov: personalización del panel; ctx: { effCat, label, year, serial, off, size, aria }
  function svg(p, ov, ctx) {
    ov = ov || {}; ctx = ctx || {};
    var off = !!ctx.off, h = hash(p.id);
    var shape = ov.shape || SHAPE_BY_CAT[p.cat === 'memoria' ? 'memoria' : ctx.effCat] || 'circle';
    var ink = off ? '#A89C8E' : (ov.color || INKS[h % INKS.length]);
    var glyph = GLYPHS[ov.glyph || glyphFor(p, ctx.effCat)] || GLYPHS.station;
    var label = String(ctx.label || p.id).toUpperCase().slice(0, 28);
    var year = ctx.year || '', serial = ctx.serial || '';
    var rot = off ? 0 : (h % 17) - 8;
    var dash = off ? 'stroke-dasharray="4 4"' : '';
    var outline = {
      circle: '<circle cx="60" cy="60" r="54" ' + dash + '/><circle cx="60" cy="60" r="49" stroke-width="1" ' + dash + '/>',
      hex: '<path d="M60 5 108 32v56L60 115 12 88V32z" ' + dash + '/><path d="M60 11 103 35v50L60 109 17 85V35z" stroke-width="1" ' + dash + '/>',
      oct: '<path d="M38 6h44l32 32v44l-32 32H38L6 82V38z" ' + dash + '/><path d="M40 11h40l29 29v40l-29 29H40L11 80V40z" stroke-width="1" ' + dash + '/>',
      rect: '<rect x="7" y="13" width="106" height="94" rx="10" ' + dash + '/><rect x="12" y="18" width="96" height="84" rx="7" stroke-width="1" stroke-dasharray="2 3"/>',
      oval: '<ellipse cx="60" cy="60" rx="56" ry="46" ' + dash + '/><ellipse cx="60" cy="60" rx="51" ry="41" stroke-width="1" ' + dash + '/>'
    }[shape] || '';
    var uid = 'a' + h.toString(36) + (off ? 'o' : '') + (ctx.uid || '');
    var fs = label.length > 20 ? 7.2 : label.length > 14 ? 8.2 : 9.4;
    var bottom = year ? year + ' · ' + serial : serial;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-label="' + esc(ctx.aria || label) + '"' + (ctx.size ? ' width="' + ctx.size + '" height="' + ctx.size + '"' : '') + '>' +
      '<defs><path id="' + uid + 't" d="M22 62a38 38 0 0 1 76 0"/><path id="' + uid + 'b" d="M26 66a34 34 0 0 0 68 0"/></defs>' +
      '<g transform="rotate(' + rot + ' 60 60)" fill="none" stroke="' + ink + '" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" opacity="' + (off ? 1 : 0.93) + '">' +
      '<g fill="' + (off ? 'transparent' : '#FBF6EC') + '" fill-opacity=".92">' + outline + '</g>' +
      '<g transform="translate(60 58) scale(.62)" stroke-width="3.4">' + glyph + '</g>' +
      '<text font-family="Inter, Arial, sans-serif" font-size="' + fs + '" font-weight="700" letter-spacing="1.1" fill="' + ink + '" stroke="none" text-anchor="middle"><textPath href="#' + uid + 't" startOffset="50%">' + esc(label) + '</textPath></text>' +
      '<text font-family="Inter, Arial, sans-serif" font-size="7.5" font-weight="600" letter-spacing="1" fill="' + ink + '" stroke="none" text-anchor="middle"><textPath href="#' + uid + 'b" startOffset="50%">' + esc(bottom) + '</textPath></text>' +
      '</g></svg>';
  }
  g.HDLPStamps = { svg: svg, INKS: INKS, SHAPES: SHAPES, GLYPHS: Object.keys(GLYPHS), SHAPE_BY_CAT: SHAPE_BY_CAT, glyphFor: glyphFor };
})(window);
