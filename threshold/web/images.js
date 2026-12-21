'use strict';
/* Threshold: pictures people add.
   Each picture is scaled down to at most 1600 pixels on its longest side and
   kept in the browser's IndexedDB, which has room for pictures (localStorage
   does not). A picture is held twice in memory: as a data address, which an
   export carries inside its file, and as a short blob address for the screen. */
(() => {
const T = window.T = window.T || {};
T.IMGS = {};
const DB = 'threshold', STORE = 'images', MAXSIDE = 1600;
let db = null;

function openDB() {
  return new Promise(res => {
    if (!window.indexedDB) return res(null);
    let rq;
    try { rq = indexedDB.open(DB, 1); } catch (e) { return res(null); }
    rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains(STORE)) rq.result.createObjectStore(STORE, { keyPath: 'id' }); };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = rq.onblocked = () => res(null);
  });
}
function run(mode, fn) {
  if (!db) return Promise.resolve(false);
  return new Promise(res => {
    try {
      const t = db.transaction(STORE, mode), out = fn(t.objectStore(STORE));
      t.oncomplete = () => res(out && 'result' in out ? out.result : true);
      t.onerror = t.onabort = () => res(false);
    } catch (e) { res(false); }
  });
}
const toUrl = data => {
  try {
    const i = data.indexOf(','), mime = data.slice(5, i).split(';')[0], bin = atob(data.slice(i + 1)), u = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
    return URL.createObjectURL(new Blob([u], { type: mime }));
  } catch (e) { return null; }
};
/* what is kept: everything but the blob address, which lasts one visit */
const stored = im => { const o = Object.assign({}, im); delete o.url; delete o.temp; return o; };
function keep(rec) {
  const old = T.IMGS[rec.id];
  rec.url = old && old.data === rec.data && old.url ? old.url : toUrl(rec.data);
  if (old && old.url && old.url !== rec.url) URL.revokeObjectURL(old.url);
  T.IMGS[rec.id] = rec;
  return rec;
}

const ready = openDB().then(d => {
  db = d;
  return run('readonly', s => s.getAll());
}).then(all => { (Array.isArray(all) ? all : []).forEach(r => { if (r && r.id && r.data) keep(r); }); })
  .catch(() => {});

function loadImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => res({ img, url });
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('unreadable')); };
    img.src = url;
  });
}
/* any see-through pixels? then it is a cut-out, best shown as it is */
function hasClear(img) {
  try {
    const cv = document.createElement('canvas'), n = 48;
    cv.width = cv.height = n;
    const cx = cv.getContext('2d');
    cx.drawImage(img, 0, 0, n, n);
    const d = cx.getImageData(0, 0, n, n).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 200) return true;
  } catch (e) { /* unreadable pixels: treat as a photo */ }
  return false;
}
function encode(cv, clear) {
  let data = cv.toDataURL('image/webp', 0.86);
  if (!data.startsWith('data:image/webp')) data = clear ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.88);
  return data;
}

/* Read a picture file, shrink it and keep it. Resolves to the picture, or
   rejects with a message to show. */
async function add(file) {
  if (!file) throw new Error('No picture was chosen.');
  if (file.type && !file.type.startsWith('image/')) throw new Error('That file is not a picture. Choose a JPEG, PNG or WebP.');
  let got;
  try { got = await loadImage(file); } catch (e) {
    throw new Error('That picture could not be opened here. Try saving it as a JPEG or PNG first.');
  }
  const { img, url } = got;
  try {
    const w0 = img.naturalWidth, h0 = img.naturalHeight;
    if (!w0 || !h0) throw new Error('That picture is empty.');
    const k = Math.min(1, MAXSIDE / Math.max(w0, h0)), w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    cv.getContext('2d').drawImage(img, 0, 0, w, h);
    const clear = hasClear(img);
    const name = (file.name || 'Picture').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 40) || 'Picture';
    const rec = {
      id: 'img' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name, note: '', shape: clear ? 'plain' : 'circle', w, h, data: encode(cv, clear), added: Date.now()
    };
    const ok = await run('readwrite', s => { s.put(rec); });
    keep(rec);
    if (!ok) rec.temp = true;
    return rec;
  } finally { URL.revokeObjectURL(url); }
}
function update(id, patch) {
  const im = T.IMGS[id];
  if (!im) return Promise.resolve(false);
  ['name', 'note', 'shape'].forEach(k => { if (k in patch) im[k] = patch[k]; });
  return run('readwrite', s => { s.put(stored(im)); });
}
function remove(id) {
  const im = T.IMGS[id];
  if (im && im.url) URL.revokeObjectURL(im.url);
  delete T.IMGS[id];
  return run('readwrite', s => { s.delete(id); });
}
const list = () => Object.values(T.IMGS).sort((a, b) => (a.added || 0) - (b.added || 0));

T.Images = { ready, add, update, remove, list, get saves() { return !!db; } };
})();
