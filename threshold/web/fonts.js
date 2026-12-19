'use strict';
/* Threshold: fonts for text on the door.
   The bundled fonts ship as .ttf files in fonts/text, and people can add their
   own. Each font is read twice: by opentype.js, which turns letters into
   outlines (so text exports as real shapes), and by the browser, which shapes
   scripts such as Devanagari that opentype.js cannot. */
(() => {
const T = window.T = window.T || {};
const USER = 'threshold.fonts.v1';
const cache = {}, pending = {}, failed = {}, b64 = {};
const famOf = id => 'thr-' + String(id).replace(/[^a-z0-9-]/gi, '');

function readUser() { try { return JSON.parse(localStorage.getItem(USER) || '[]'); } catch (e) { return []; } }
function writeUser(list) { localStorage.setItem(USER, JSON.stringify(list)); }
function bufToB64(buf) {
  const u = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
function b64ToBuf(str) {
  const bin = atob(str), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}
function hash(buf) {
  const u = new Uint8Array(buf);
  let h = 0x811c9dc5;
  for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36) + u.length.toString(36);
}
function mimeOf(buf) {
  const sig = String.fromCharCode.apply(null, new Uint8Array(buf, 0, 4));
  return sig === 'wOFF' ? 'font/woff' : sig === 'OTTO' ? 'font/otf' : 'font/ttf';
}
function nameOf(font, fallback) {
  const n = font.names || {};
  for (const key of ['fullName', 'fontFamily']) {
    for (const src of [n, n.windows, n.unicode, n.macintosh]) {
      const v = src && src[key];
      if (v) { const t = v.en || Object.values(v)[0]; if (t) return String(t).slice(0, 40); }
    }
  }
  return fallback;
}

/* Every font on offer: bundled first, then the person's own. */
function list() {
  return T.FONTS.map(f => ({ id: f.id, name: f.name, desc: f.desc }))
    .concat(readUser().map(u => ({ id: u.id, name: u.name, desc: 'Your font', user: true })));
}
const known = id => T.FONTS.some(f => f.id === id) || readUser().some(u => u.id === id);

function register(id, buf) {
  if (typeof FontFace === 'undefined' || !document.fonts) return Promise.resolve();
  const ff = new FontFace(famOf(id), buf);
  document.fonts.add(ff);
  return ff.load().catch(() => {});
}
/* Read a font and keep it. Resolves to the font record, or null if it can't be read. */
function load(id) {
  if (cache[id]) return Promise.resolve(cache[id]);
  if (failed[id]) return Promise.resolve(null);
  if (pending[id]) return pending[id];
  const bi = T.FONTS.find(f => f.id === id), ui = bi ? null : readUser().find(u => u.id === id);
  if (!bi && !ui) return Promise.resolve(null);
  const get = bi
    ? fetch('fonts/text/' + bi.file).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
    : Promise.resolve(b64ToBuf(ui.data));
  pending[id] = get.then(buf => {
    const font = opentype.parse(buf.slice(0));
    const rec = { id, font, buf, family: famOf(id), name: bi ? bi.name : ui.name };
    return register(id, buf.slice(0)).then(() => { cache[id] = rec; return rec; });
  }).catch(e => {
    failed[id] = true;
    if (window.console) console.warn('Font ' + id + ' could not be read: ' + (e && e.message));
    return null;
  }).finally(() => { delete pending[id]; });
  return pending[id];
}
const ensure = ids => Promise.all([...new Set(ids)].map(load));

/* @font-face rules with the font files inlined, so a picture made from the SVG
   (which can't reach the page's fonts) still draws browser-shaped text. */
function css(ids) {
  return [...new Set(ids)].filter(id => cache[id]).map(id => {
    const r = cache[id];
    if (!b64[id]) b64[id] = bufToB64(r.buf);
    return `@font-face{font-family:"${r.family}";src:url(data:${mimeOf(r.buf)};base64,${b64[id]})}`;
  }).join('');
}

/* Add a font file the person chose. Resolves to its id. */
async function addUser(file) {
  if (file.size > 3 * 1024 * 1024) throw new Error('That font file is over 3 MB. Pick a smaller one.');
  const buf = await file.arrayBuffer();
  let font;
  try { font = opentype.parse(buf.slice(0)); }
  catch (e) { throw new Error('That file can\u2019t be read as a font. Use a .ttf, .otf or .woff file.'); }
  const id = 'u' + hash(buf), name = nameOf(font, file.name.replace(/\.[^.]+$/, '') || 'My font');
  const listU = readUser().filter(u => u.id !== id);
  listU.push({ id, name, data: bufToB64(buf) });
  try { writeUser(listU); }
  catch (e) { throw new Error('There is no room left to keep that font. Remove one of your fonts first.'); }
  delete failed[id];
  delete cache[id];
  await load(id);
  return id;
}
function removeUser(id) {
  writeUser(readUser().filter(u => u.id !== id));
  delete cache[id];
}

T.Fonts = {
  list, known, load, ensure, css, addUser, removeUser,
  get: id => cache[id] || null,
  failed: id => !!failed[id],
  family: famOf
};
})();
