'use strict';
/* Threshold: the app. State, controls, undo, saved designs and export. */
{
const T = window.T;
const $ = id => document.getElementById(id);
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEY = 'threshold.design.v1', SAVED = 'threshold.saved.v1', TAB = 'threshold.tab.v1';
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } }
};
const MAX = 7;
const isPil = k => k === 'pillarL' || k === 'pillarR';
const isLeaf = k => k === 'leafL' || k === 'leafR';
const known = id => !!(T.SYM[id] || (T.MY && T.MY[id]) || (T.IMGS && T.IMGS[id]));
const optIds = list => list.map(o => o[0]);

/* Designs from earlier versions: one symbol per place as a string (1.0 and 1.1),
   or the tarot edition's tops and feet of the pillars. Each place is now a list. */
function migrate(o) {
  if ('ground' in o && !('below' in o)) o.below = o.ground;
  delete o.ground;
  if (['plTop', 'plFoot', 'prTop', 'prFoot'].some(k => k in o)) {
    const a = v => (Array.isArray(v) ? v : []);
    o.pillarL = [a(o.plTop)[0] || 'auto', ...a(o.plFoot)];
    o.pillarR = [a(o.prTop)[0] || 'auto', ...a(o.prFoot)];
    ['plTop', 'plFoot', 'prTop', 'prFoot'].forEach(k => delete o[k]);
  }
  return o;
}
function normalize(s) {
  T.SLOT_KEYS.forEach(k => {
    let v = s[k];
    if (typeof v === 'string') v = v === 'none' ? [] : [v];
    const out = [], tints = [], old = (s.tints && Array.isArray(s.tints[k])) ? s.tints[k] : [];
    (Array.isArray(v) ? v : []).forEach((id, i) => {
      if (out.length >= MAX) return;
      if (id === 'auto' ? isPil(k) && !out.length : known(id)) { out.push(id); tints.push(typeof old[i] === 'string' ? old[i] : null); }
    });
    s[k] = out;
    s.tints = s.tints && typeof s.tints === 'object' && !Array.isArray(s.tints) ? s.tints : {};
    s.tints[k] = tints;
  });
  if (typeof s.wheel === 'string') s.wheel = s.wheel === 'none' ? [] : [s.wheel];
  s.wheel = (Array.isArray(s.wheel) ? s.wheel : []).filter((w, i, a) => optIds(T.RINGS).includes(w) && a.indexOf(w) === i).slice(0, 3);
  s.colors = Object.assign({ rays: null, ring: null, band: null }, s.colors || {});
  s.custom = s.custom && typeof s.custom === 'object' ? s.custom : {};
  if (s.pillarStyle !== 'bj') s.pillarStyle = 'sunmoon';
  if (!optIds(T.RAY_STYLES).includes(s.rayStyle)) s.rayStyle = 'auto';
  if (!optIds(T.BANDS).includes(s.band)) s.band = 'none';
  const pic = id => (typeof id === 'string' && T.IMGS && T.IMGS[id] ? id : null);
  s.beyondImg = pic(s.beyondImg);
  s.skyImg = pic(s.skyImg);
  if (s.beyond === 'image' && !s.beyondImg) s.beyond = 'stars';
  s.skyImgAlpha = Math.min(1, Math.max(0.1, +s.skyImgAlpha || 0.85));
  s.v = 3;
  return s;
}
const fresh = (over = {}) => {
  const o = migrate(clone(over || {}));
  const s = Object.assign(clone(T.DEFAULT), o);
  s.guides = Object.assign(clone(T.DEFAULT.guides), o.guides || {});
  return normalize(s);
};
const pct = v => Math.round(v * 100) + '%';
const Android = window.ThresholdAndroid || null;

/* ---------- controls ---------- */
const C = {
  form: [
    { k: 'arch', t: 'chips', label: 'Arch', opts: T.ARCHES, icon: T.archIcon },
    { k: 'ratio', t: 'seg', label: 'Proportion, height to width', opts: [['golden', 'Golden \u03c6'], ['root2', '\u221a2'], ['root3', '\u221a3'], ['double', '2 : 1'], ['root5', '\u221a5']] },
    { k: 'size', t: 'range', label: 'Size', min: 0.6, max: 1.3, step: 0.01, fmt: pct },
    { k: 'frames', t: 'range', label: 'Frames round the door', min: 0, max: 6, step: 1 },
    { k: 'band', t: 'seg', label: 'Frame ornament', opts: T.BANDS },
    { k: 'lintel', t: 'seg', label: 'Lintel over the door', opts: [['none', 'Nothing'], ['keystone', 'Keystone'], ['navagraha', 'Nine grahas'], ['suits', 'Four tarot suits']] },
    { k: 'pillars', t: 'toggle', label: 'Pillars either side' },
    { k: 'pillarStyle', t: 'seg', label: 'Pillars', opts: [['sunmoon', 'Sun and moon'], ['bj', 'Boaz and Jachin (B and J)']] },
    { k: 'serpents', t: 'seg', label: 'Serpents', opts: [['none', 'None'], ['kundalini', 'Kundalini up the doors'], ['pillars', 'Coiled round the pillars']] },
    { k: 'leaves', t: 'seg', label: 'Doors', opts: [['none', 'Open archway'], ['plain', 'Plain'], ['panels', 'Panelled'], ['studs', 'Studded']] },
    { k: 'open', t: 'range', label: 'Doors open', min: 0, max: 1, step: 0.01, fmt: pct },
    { k: 'beyond', t: 'seg', label: 'Beyond the door', opts: [['stars', 'Night sky'], ['river', 'Long river'], ['light', 'Light'], ['void', 'Void'], ['infinite', 'Door in a door'], ['veil', 'Veil of pomegranates'], ['image', 'Your picture']] },
    { k: 'beyondImg', t: 'pics', label: 'The picture beyond the door', note: 'Open the doors to see more of it.' },
    { k: 'steps', t: 'range', label: 'Steps up to the door', min: 0, max: 6, step: 1 },
    { k: 'floor', t: 'toggle', label: 'Checkered floor' }
  ],
  symbols: [
    { t: 'symbols' },
    { t: 'h', text: 'Stars and rays' },
    { k: 'points', t: 'range', label: 'Star points', min: 5, max: 12, step: 1 },
    { k: 'rays', t: 'range', label: 'Rays behind the door', min: 0, max: 48, step: 2 },
    { k: 'rayStyle', t: 'seg', label: 'Kind of rays', opts: T.RAY_STYLES },
    { k: 'colors.rays', t: 'tint', label: 'Colour of the rays' },
    { t: 'h', text: 'Colour of every symbol' },
    { t: 'note', text: 'Sets the colour of all the symbols at once. To colour one on its own, tap it in the list above.' },
    { k: 'symTint', t: 'tint', label: 'Symbols' },
    { t: 'btn', id: 'readit', label: 'The door is complete: read it', main: true }
  ],
  text: [
    { t: 'text' }
  ],
  sky: [
    { k: 'stars', t: 'range', label: 'Stars', min: 0, max: 1, step: 0.01, fmt: pct },
    { k: 'constellations', t: 'toggle', label: 'Constellation lines' },
    { k: 'milky', t: 'toggle', label: 'Milky Way, the river of the sky' },
    { k: 'luminaries', t: 'toggle', label: 'Sun and moon in the sky' },
    { k: 'phases', t: 'toggle', label: 'Arc of moon phases' },
    { k: 'wheel', t: 'multi', label: 'Rings round the door', opts: T.RINGS, max: 3, note: 'Pick up to three. The first you pick is the outer ring.' },
    { k: 'colors.ring', t: 'tint', label: 'Colour of the rings' },
    { k: 'sunLeft', t: 'toggle', label: 'Sun on the left, moon on the right' },
    { t: 'btn', id: 'reseed', label: 'Scatter new stars' },
    { k: 'skyImg', t: 'pics', label: 'A picture for the sky', none: true, note: 'Laid over the sky behind the stars. Line art leaves it out.' },
    { k: 'skyImgAlpha', t: 'range', label: 'Picture strength', min: 0.1, max: 1, step: 0.01, fmt: pct }
  ],
  guides: [
    { k: 'guides.axis', t: 'toggle', label: 'Centre axis and springline' },
    { k: 'guides.golden', t: 'toggle', label: 'Golden rectangle and spiral' },
    { k: 'guides.vesica', t: 'toggle', label: 'Vesica construction of the arch' },
    { k: 'guides.lattice', t: 'toggle', label: 'Circle lattice (flower of life grid)' },
    { k: 'guides.thirds', t: 'toggle', label: 'Thirds and diagonals' },
    { k: 'guideAlpha', t: 'range', label: 'Guide strength', min: 0.2, max: 1, step: 0.01, fmt: pct },
    { t: 'note', text: 'Guides are drawn in the export too. Turn them on, save a PNG and trace over it, or turn them off for the finished piece.' }
  ],
  color: [
    { k: 'palette', t: 'pal', label: 'Palette' },
    { k: 'art', t: 'toggle', label: 'Line art only (no fills)' },
    { k: 'weight', t: 'range', label: 'Line weight', min: 0.5, max: 2.5, step: 0.05, fmt: v => v.toFixed(2) + '\u00d7' },
    { k: 'aspect', t: 'seg', label: 'Canvas', opts: [['portrait', 'Print 5 : 7'], ['tall', 'Phone 9 : 16'], ['square', 'Square']] },
    { t: 'h', text: 'Colours of the parts' },
    { t: 'note', text: 'Auto follows the palette. Swipe a row sideways for more colours; the last swatch opens a picker for any colour at all.' },
    { k: 'symTint', t: 'tint', label: 'Symbols' },
    { k: 'colors.rays', t: 'tint', label: 'Rays' },
    { k: 'colors.ring', t: 'tint', label: 'Rings round the door' },
    { k: 'colors.band', t: 'tint', label: 'Frame ornament' },
    { t: 'h', text: 'Make the palette your own' },
    { t: 'note', text: 'Change any colour of the palette above.' },
    ...T.CUSTOM.map(([id, l]) => ({ k: 'custom.' + id, t: 'tint', label: l, base: id })),
    { t: 'btn', id: 'resetcol', label: 'Back to the palette\u2019s own colours' }
  ]
};

/* A row of colour swatches: Auto, the named colours, then a picker for any colour. */
function tintRow(cur, base) {
  const hex = /^#/.test(cur || '') ? cur : '';
  return `<div class="swrow"><button type="button" class="swb auto" data-sw="" aria-pressed="${!cur}"><i style="background:${base || 'transparent'}"></i>Auto</button>` +
    T.TINTS.map(([id, h, name]) => `<button type="button" class="swb" data-sw="${id}" style="--c:${h}" aria-pressed="${cur === id}" aria-label="${esc(name)}" title="${esc(name)}"></button>`).join('') +
    `<label class="swb pick${hex ? ' on' : ''}" title="Any colour"${hex ? ` style="--c:${hex}"` : ''}><input type="color" value="${hex || '#c8a040'}" aria-label="Any colour"></label></div>`;
}
const tintName = v => (!v ? 'Auto' : /^#/.test(v) ? v.toUpperCase() : (T.TINTS.find(t => t[0] === v) || [v, v, v])[2]);

function controlHTML(c) {
  const id = c.k ? 'c-' + c.k.replace('.', '-') : '';
  switch (c.t) {
    case 'chips':
      return `<fieldset class="chips" data-k="${c.k}"><legend>${esc(c.label)}</legend><div class="grid">${c.opts.map(([v, l]) =>
        `<button type="button" class="chip" data-v="${v}" aria-pressed="false">${c.icon(v)}<span>${esc(l)}</span></button>`).join('')}</div></fieldset>`;
    case 'seg':
      return `<fieldset class="seg" data-k="${c.k}"><legend>${esc(c.label)}</legend><div class="row">${c.opts.map(([v, l]) =>
        `<button type="button" data-v="${v}" aria-pressed="false">${esc(l)}</button>`).join('')}</div></fieldset>`;
    case 'multi':
      return `<fieldset class="seg" data-multi="${c.k}" data-max="${c.max}"><legend>${esc(c.label)}</legend>${c.note ? `<p class="note">${esc(c.note)}</p>` : ''}<div class="row"><button type="button" data-mv="" aria-pressed="false">None</button>${c.opts.map(([v, l]) =>
        `<button type="button" data-mv="${v}" aria-pressed="false">${esc(l)}</button>`).join('')}</div></fieldset>`;
    case 'tint':
      return `<fieldset class="tints" data-tk="${c.k}"${c.base ? ` data-base="${c.base}"` : ''}><legend>${esc(c.label)}: <span class="tname">Auto</span></legend>${tintRow('', '')}</fieldset>`;
    case 'range':
      return `<div class="rng"><label for="${id}">${esc(c.label)}</label><output id="${id}-o" for="${id}"></output><input type="range" id="${id}" data-k="${c.k}" min="${c.min}" max="${c.max}" step="${c.step}"></div>`;
    case 'toggle':
      return `<label class="tog" for="${id}"><input type="checkbox" id="${id}" data-k="${c.k}"><span>${esc(c.label)}</span></label>`;
    case 'pal':
      return `<fieldset class="pals" data-k="${c.k}"><legend>${esc(c.label)}</legend><div class="grid2">${T.PALETTES.map(p =>
        `<button type="button" class="pal" data-v="${p.id}" aria-pressed="false"><span class="sw">${[p.skyLuna, p.stone, p.line, p.sol, p.luna].map(col => `<i style="background:${col}"></i>`).join('')}</span><span>${esc(p.name)}</span></button>`).join('')}</div></fieldset>`;
    case 'btn':
      return `<button type="button" class="btn${c.main ? ' main' : ''}" id="${c.id}">${esc(c.label)}</button>`;
    case 'h':
      return `<h2>${esc(c.text)}</h2>`;
    case 'note':
      return `<p class="note">${esc(c.text)}</p>`;
    case 'pics':
      return `<fieldset class="pics" data-pk="${c.k}"${c.none ? ' data-none="1"' : ''}><legend>${esc(c.label)}</legend>${c.note ? `<p class="note">${esc(c.note)}</p>` : ''}<div class="picrow"></div></fieldset>`;
    case 'symbols':
      return '<div id="symui"></div>';
    case 'text':
      return '<div id="textui"></div>';
    default: return '';
  }
}
const getK = k => k.split('.').reduce((o, p) => (o == null ? o : o[p]), st);
const setK = (k, v) => {
  const ps = k.split('.'), last = ps.pop();
  ps.reduce((o, p) => o[p], st)[last] = v;
};
const fmtOf = k => { for (const tab of Object.values(C)) for (const c of tab) if (c.k === k) return c.fmt || (v => String(v)); return v => String(v); };

/* ---------- state and history ---------- */
let st = fresh();
let past = [], future = [];
function snap() {
  past.push(clone(st));
  if (past.length > 80) past.shift();
  future = [];
  syncUndo();
}
function undo() { if (!past.length) return; future.push(clone(st)); st = normalize(past.pop()); syncUI(); draw(); }
function redo() { if (!future.length) return; past.push(clone(st)); st = normalize(future.pop()); syncUI(); draw(); }
function syncUndo() { $('undo').disabled = !past.length; $('redo').disabled = !future.length; }

function makeName(s) {
  const r = T.rng(s.seed * 7 + 3), N = T.NAMES, pick = a => a[Math.floor(r() * a.length)];
  const adj = s.polarity < 0.35 ? N.sol : s.polarity > 0.65 ? N.luna : N.union;
  const first = (s.crown || []).find(id => T.SYM[id]);
  const kind = pick(N.kind), noun = (first && T.SYM[first].w) || N.beyond[s.beyond];
  return `The ${s.arch === 'moongate' ? 'Moon Gate' : kind} of the ${pick(adj)} ${noun}`;
}

/* ---------- drawing ---------- */
const stage = $('stage'), art = $('art');
let raf = 0, lastHits = [];
function fit() {
  const svg = art.firstElementChild;
  if (!svg) return;
  const [w, h] = T.size(st), r = stage.getBoundingClientRect(), pad = 12;
  const k = Math.min((r.width - pad * 2) / w, (r.height - pad * 2) / h);
  svg.style.width = Math.max(40, w * k) + 'px';
  svg.style.height = Math.max(40, h * k) + 'px';
}
function draw() {
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    if (!st.nameLocked) st.name = makeName(st);
    /* fonts load on first use, then the door is drawn again with them */
    const missing = T.textNeeds(st).load.filter(id => !T.Fonts.get(id) && !T.Fonts.failed(id));
    if (missing.length) T.Fonts.ensure(missing).then(() => { draw(); if (activeTab === 'text') renderTexts(); });
    lastHits = [];
    art.innerHTML = T.render(st, { hits: lastHits });
    fit();
    if (document.activeElement !== $('name')) { $('name').value = st.name; fitName(); }
    if (activeTab === 'meaning') renderMeaning();
    if (sheet.open && !shPicking) renderSheet();
    store.set(KEY, st);
    syncUndo();
  });
}
const ro = new ResizeObserver(() => { fit(); fitName(); });
ro.observe(stage);

/* Shrink the title until a long name fits its two lines. */
function fitName() {
  const el = $('name');
  el.style.fontSize = '';
  let px = parseFloat(getComputedStyle(el).fontSize);
  while (el.scrollHeight > el.clientHeight + 1 && px > 13) { px -= 0.5; el.style.fontSize = px + 'px'; }
}
function syncUI() {
  document.querySelectorAll('#panel [data-k]').forEach(el => {
    const k = el.dataset.k, v = getK(k);
    if (el.tagName === 'FIELDSET') el.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
    else if (el.type === 'checkbox') el.checked = !!v;
    else if (el.type === 'range') { el.value = v; const o = $(el.id + '-o'); if (o) o.textContent = fmtOf(k)(+v); }
  });
  document.querySelectorAll('#panel [data-multi]').forEach(fs => {
    const list = getK(fs.dataset.multi) || [];
    fs.querySelectorAll('[data-mv]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mv ? list.includes(b.dataset.mv) : !list.length)));
  });
  syncTints();
  $('polarity').value = Math.round(st.polarity * 100);
  syncPolarity();
  const P = T.PALETTES.find(p => p.id === st.palette);
  $('c-art').disabled = !!(P && P.art);
  renderPics();
  renderPlace();
  renderTexts();
}
/* rows of your pictures, to put one beyond the door or in the sky */
const PLUS_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
function renderPics() {
  const list = T.Images.list();
  document.querySelectorAll('#panel [data-pk]').forEach(fs => {
    const k = fs.dataset.pk, cur = getK(k) || '';
    fs.hidden = k === 'beyondImg' && st.beyond !== 'image';
    fs.querySelector('.picrow').innerHTML =
      (fs.dataset.none ? `<button type="button" class="pic none" data-pic="" aria-pressed="${!cur}">None</button>` : '') +
      list.map(im => `<button type="button" class="pic" data-pic="${im.id}" aria-pressed="${cur === im.id}" aria-label="${esc(im.name)}" title="${esc(im.name)}"><img src="${im.url || im.data}" alt=""></button>`).join('') +
      `<button type="button" class="pic up" data-pup="${k}" aria-label="Add a picture">${PLUS_SVG}<span>Add</span></button>`;
  });
  const a = $('c-skyImgAlpha');
  if (a) a.closest('.rng').hidden = !st.skyImg;
}
/* the swatch rows in the panel */
function syncTints() {
  const P = T.PALETTES.find(p => p.id === st.palette) || T.PALETTES[0];
  document.querySelectorAll('#panel [data-tk]').forEach(fs => {
    const v = getK(fs.dataset.tk) || '', hex = /^#/.test(v) ? v : '';
    fs.querySelectorAll('[data-sw]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sw === v)));
    const pick = fs.querySelector('.pick');
    pick.classList.toggle('on', !!hex);
    pick.style.setProperty('--c', hex || '');
    if (hex) pick.querySelector('input').value = hex;
    fs.querySelector('.tname').textContent = tintName(v);
    if (fs.dataset.base) fs.querySelector('.auto i').style.background = fs.dataset.base === 'sky' ? P.skyLuna : P[fs.dataset.base];
  });
}
function syncPolarity() {
  const v = Math.round(st.polarity * 100);
  $('polout').textContent = v >= 45 && v <= 55 ? 'Union' : v < 45 ? `Solar ${100 - v}%` : `Lunar ${v}%`;
}

/* ---------- panel events ---------- */
const panel = $('panel');
let rangeArmed = false;
panel.addEventListener('click', e => {
  const pc = e.target.closest('button[data-pic]');
  if (pc) {
    const k = pc.closest('[data-pk]').dataset.pk, v = pc.dataset.pic || null;
    if ((getK(k) || null) === v) return;
    snap(); setK(k, v);
    if (k === 'beyondImg' && v) st.beyond = 'image';
    syncUI(); draw();
    return;
  }
  const pu = e.target.closest('button[data-pup]');
  if (pu) { uploadFor({ kind: pu.dataset.pup === 'beyondImg' ? 'beyond' : 'sky' }); return; }
  const b = e.target.closest('button[data-v]');
  if (b && b.closest('[data-k]')) {
    const k = b.closest('[data-k]').dataset.k;
    if (String(getK(k)) === b.dataset.v) return;
    if (k === 'beyond' && b.dataset.v === 'image' && !st.beyondImg) {
      const last = T.Images.list().pop();
      if (!last) { uploadFor({ kind: 'beyond' }); return; }
      snap(); st.beyond = 'image'; st.beyondImg = last.id; syncUI(); draw();
      return;
    }
    snap();
    setK(k, b.dataset.v);
    if (k === 'palette') { const P = T.PALETTES.find(p => p.id === b.dataset.v); if (P && P.art) st.art = true; }
    syncUI(); draw();
    return;
  }
  const m = e.target.closest('button[data-mv]');
  if (m) {
    const fs = m.closest('[data-multi]'), k = fs.dataset.multi, list = (getK(k) || []).slice(), v = m.dataset.mv;
    if (!v) { if (!list.length) return; snap(); setK(k, []); }
    else if (list.includes(v)) { snap(); setK(k, list.filter(x => x !== v)); }
    else if (list.length >= +fs.dataset.max) { toast(`${words(+fs.dataset.max)} at most: take one off first.`.replace(/^./, c => c.toUpperCase())); return; }
    else { snap(); setK(k, list.concat(v)); }
    syncUI(); draw();
    return;
  }
  const sw = e.target.closest('button[data-sw]');
  if (sw && sw.closest('[data-tk]')) {
    const k = sw.closest('[data-tk]').dataset.tk, v = sw.dataset.sw || null;
    if ((getK(k) || null) === v) return;
    snap(); setK(k, v); syncUI(); draw();
    return;
  }
  if (e.target.closest('#resetcol')) {
    if (!Object.keys(st.custom).some(k => st.custom[k])) { toast('These are already the palette\u2019s own colours'); return; }
    snap(); st.custom = {}; syncUI(); draw();
  }
});
panel.addEventListener('input', e => {
  const el = e.target;
  if (el.type === 'color' && el.closest('[data-tk]')) {
    if (!rangeArmed) { snap(); rangeArmed = true; }
    setK(el.closest('[data-tk]').dataset.tk, el.value);
    syncTints(); draw();
    return;
  }
  if (el.type !== 'range' || !el.dataset.k) return;
  if (!rangeArmed) { snap(); rangeArmed = true; }
  setK(el.dataset.k, +el.value);
  const o = $(el.id + '-o');
  if (o) o.textContent = fmtOf(el.dataset.k)(+el.value);
  draw();
});
panel.addEventListener('change', e => {
  const el = e.target;
  if (el.type === 'range' || el.type === 'color') { rangeArmed = false; return; }
  if (el.type === 'checkbox' && el.dataset.k) { snap(); setK(el.dataset.k, el.checked); syncUI(); draw(); }
});
$('polarity').addEventListener('input', e => {
  if (!rangeArmed) { snap(); rangeArmed = true; }
  st.polarity = +e.target.value / 100;
  syncPolarity(); draw();
});
$('polarity').addEventListener('change', () => { rangeArmed = false; });

$('name').addEventListener('input', e => {
  const v = e.target.value.replace(/\s*\n\s*/g, ' ');
  st.name = v.trim() ? v : makeName(st);
  st.nameLocked = !!v.trim();
  store.set(KEY, st);
  fitName();
});
$('name').addEventListener('blur', e => { if (!e.target.value.trim()) e.target.value = st.name; });
$('name').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });

$('undo').addEventListener('click', undo);
$('redo').addEventListener('click', redo);
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.target.matches('input[type=text], input[type=search], textarea') || (T.Editor && T.Editor.isOpen())) return;
  e.preventDefault();
  if (e.shiftKey) redo(); else undo();
});

/* Shuffle: a new door from the same palette and canvas. */
$('shuffle').addEventListener('click', () => {
  snap();
  const r = T.rng((Date.now() ^ (Math.random() * 1e9)) >>> 0), pick = a => a[Math.floor(r() * a.length)];
  const ids = Object.keys(T.SYM).filter(k => !T.NO_SHUFFLE.includes(k));
  const pickN = (n, from = ids) => { const out = []; while (out.length < Math.min(n, from.length)) { const id = pick(from); if (!out.includes(id)) out.push(id); } return out; };
  const some = (p, max) => (r() < p ? pickN(1 + Math.floor(r() * max)) : []);
  const pair = r() < 0.4 ? pick(T.PAIRS) : null, flip = r() < 0.5;
  const pil = () => (r() < 0.75 ? ['auto'] : []).concat(some(0.35, 3));
  Object.assign(st, {
    seed: Math.floor(r() * 1e6), polarity: Math.round(r() * 100) / 100, arch: pick(T.ARCHES)[0],
    ratio: pick(Object.keys(T.RATIOS)), frames: 1 + Math.floor(r() * 5), band: pick(T.BANDS)[0],
    lintel: pick(['none', 'keystone', 'keystone', 'navagraha', 'suits']), pillars: r() < 0.7, pillarStyle: r() < 0.25 ? 'bj' : 'sunmoon',
    serpents: pick(['none', 'none', 'kundalini', 'pillars']), leaves: pick(['none', 'plain', 'panels', 'studs']),
    open: Math.round(r() * 80) / 100, beyond: pick(['stars', 'river', 'light', 'void', 'infinite', 'veil']),
    crown: pickN(r() < 0.55 ? 1 : 2 + Math.floor(r() * 4)), heart: some(0.6, 2),
    leafL: pair ? [pair[flip ? 1 : 0]] : some(0.2, 2), leafR: pair ? [pair[flip ? 0 : 1]] : some(0.2, 2),
    pillarL: pil(), below: some(0.3, 3), tints: {}, points: 5 + Math.floor(r() * 8),
    rays: pick([0, 12, 16, 24, 32, 40]), rayStyle: pick(T.RAY_STYLES)[0], steps: Math.floor(r() * 5), floor: r() < 0.5,
    milky: r() < 0.35, phases: r() < 0.45, wheel: r() < 0.5 ? [] : pickN(1 + Math.floor(r() * 2), optIds(T.RINGS)),
    luminaries: r() < 0.7, constellations: r() < 0.6, nameLocked: false
  });
  st.pillarR = r() < 0.5 ? st.pillarL.slice() : pil();
  st = normalize(st);
  syncUI(); draw();
});

/* ---------- tabs ---------- */
let activeTab = 'form';
function showTab(t) {
  activeTab = t;
  document.querySelectorAll('#tabs [role=tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  document.querySelectorAll('#panel [role=tabpanel]').forEach(p => { p.hidden = p.id !== 'p-' + t; });
  panel.scrollTop = 0;
  if (t === 'meaning') renderMeaning();
  if (t === 'save') renderGalleries();
  if (t === 'symbols') renderPlace();
  if (t === 'text') { renderTexts(); T.Fonts.ensure(T.Fonts.list().map(f => f.id)).then(renderTexts); }
  store.set(TAB, t);
}
$('tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });

/* ---------- symbols on the door ---------- */
let place = 'crown';
const solarSide = k => (k === 'pillarL') === !!st.sunLeft;
const autoId = k => (st.pillarStyle === 'bj' ? 'auto' : solarSide(k) ? 'sun' : 'moon');
const autoName = k => (st.pillarStyle === 'bj' ? 'Lily-work capital' : solarSide(k) ? 'The sun on top' : 'The moon on top');
const myD = m => ({
  n: m.name || 'My symbol', el: [], pole: null, my: true, kw: 'a sign of your own',
  short: m.note || 'A symbol you drew yourself.',
  long: m.note || 'A symbol you drew yourself. Edit it and write what it means to you, and that shows here.'
});
const imgD = m => ({
  n: m.name || 'My picture', el: [], pole: null, my: true, pic: true, kw: 'a picture of your own',
  short: m.note || 'A picture you added.',
  long: m.note || 'A picture you added. Write what it means to you, and that shows here and in the reading.'
});
const symD = id => T.SYM[id] || (T.MY && T.MY[id] ? myD(T.MY[id]) : T.IMGS && T.IMGS[id] ? imgD(T.IMGS[id]) : null);
const symName = (id, k) => (id === 'auto' ? autoName(k) : (symD(id) || { n: id }).n);
const symShort = (id, k) => (id === 'auto' ? (st.pillarStyle === 'bj' ? 'Lilies crown the pillar, as on the bronze pillars of the temple.' : T.AUTO.short) : (symD(id) || { short: '' }).short);
const symIcon = (id, k, tint) => T.symIcon(id === 'auto' ? autoId(k) : id, st.points, tint);
const shows = k => (isPil(k) ? st.pillars : isLeaf(k) ? st.leaves !== 'none' : true);

/* each place keeps a list of symbols and a matching list of colours */
function tintsOf(k) {
  st.tints = st.tints || {};
  const a = st.tints[k] = Array.isArray(st.tints[k]) ? st.tints[k] : [];
  while (a.length < st[k].length) a.push(null);
  a.length = st[k].length;
  return a;
}
const tintAt = (k, i) => tintsOf(k)[i] || null;
const shownTint = (k, i) => tintAt(k, i) || st.symTint || null;
function addSym(k, id) {
  if (st[k].length >= MAX || (id === 'auto' && st[k][0] === 'auto')) return false;
  tintsOf(k);
  if (id === 'auto') { st[k].unshift(id); st.tints[k].unshift(null); } else { st[k].push(id); st.tints[k].push(null); }
  return true;
}
function rmSym(k, i) { tintsOf(k); st[k].splice(i, 1); st.tints[k].splice(i, 1); }
function mvSym(k, i, j) { tintsOf(k); [st[k], st.tints[k]].forEach(a => a.splice(j, 0, a.splice(i, 1)[0])); }
const canUp = (k, i) => i > 0 && st[k][i] !== 'auto' && !(st[k][0] === 'auto' && i === 1);
const canDown = (k, i) => i < st[k].length - 1 && st[k][i] !== 'auto';

const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];
/* a few words on where a symbol sits, for the list */
function spotLabel(k, i) {
  const n = st[k].length;
  if (k === 'crown') { const sl = T.CROWN_S[n - 1][i]; return n === 1 ? 'Alone, at the centre' : sl === 0 ? 'At the centre, set largest' : `${sl < 0 ? 'Left' : 'Right'} of centre`; }
  if (isPil(k)) return i === 0 ? 'On top of the pillar' : (n === 2 || i === n - 1) ? 'At the foot' : `On the shaft, ${ORD[i - 1]} from the top`;
  if (k === 'heart' && st.serpents === 'kundalini') { const ch = T.CHAKRAS[T.HEART_J[n - 1][i]]; return `On the ${ch.n} chakra, ${ch.sk}`; }
  if (k === 'below') return n === 1 ? 'Inlaid before the threshold' : `${cap(ORD[i])} from the left`;
  return n === 1 ? (k === 'heart' ? 'On the seam' : 'Alone on this door') : `${cap(ORD[i])} from the top`;
}
function warnFor(k) {
  if (isPil(k) && !st.pillars) return 'The pillars are off. Turn on \u201cPillars either side\u201d on the Door tab to see these.';
  if (isLeaf(k) && st.leaves === 'none') return 'This door is an open archway. Pick doors on the Door tab to carry these.';
  if (k === 'heart' && st.serpents === 'kundalini' && st.heart.length) return 'With the kundalini serpents on, these sit on the chakras, from the root up.';
  return '';
}
const X_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const INFO_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>';
function buildSymUI() {
  $('symui').innerHTML =
    '<p class="note">Seven places on the door, up to seven symbols in each. Tap a symbol in the list to colour it, move it or read what it means. On the picture, hold your finger on any symbol to see its meaning.</p>' +
    `<fieldset class="places" id="places"><legend>Where on the door</legend>${T.SLOT_KEYS.map(k =>
      `<button type="button" data-place="${k}" style="grid-area:${k}" aria-pressed="false"><b>${esc(T.SLOTS[k].short)}</b><small id="pc-${k}"></small></button>`).join('')}</fieldset>` +
    '<div id="placecard"></div>';
}
function renderPlace() {
  if (!$('placecard')) return;
  T.SLOT_KEYS.forEach(k => {
    const n = st[k].length, b = document.querySelector(`#places [data-place=${k}]`);
    $('pc-' + k).textContent = n ? `${n} of ${MAX}` : 'empty';
    b.setAttribute('aria-pressed', String(k === place));
    b.classList.toggle('off', !shows(k));
  });
  const S = T.SLOTS[place], list = st[place], warn = warnFor(place);
  $('placecard').innerHTML =
    `<div class="phead"><h3>${esc(S.n)}</h3><span>${list.length} of ${MAX}</span></div><p class="note">${esc(S.role)}</p>` +
    (warn ? `<p class="warn">${esc(warn)}</p>` : '') +
    '<div class="plist">' + list.map((id, i) => {
      const t = shownTint(place, i), own = tintAt(place, i);
      return `<div class="srow2"><button type="button" class="pmain" data-open="${i}" aria-label="${esc(symName(id, place))}: colour, move or read its meaning">${symIcon(id, place, t)}` +
        `<span class="pt"><b>${esc(symName(id, place))}</b><i>${esc(spotLabel(place, i))}${own ? ' \u00b7 ' + esc(tintName(own)) : ''}</i><span>${esc(symShort(id, place))}</span></span></button>` +
        `<button type="button" class="x" data-rm="${i}" aria-label="Take ${esc(symName(id, place))} off the door">${X_SVG}</button></div>`;
    }).join('') + '</div>' +
    `<div class="row prow2"><button type="button" class="btn main" id="addsym"${list.length >= MAX ? ' disabled' : ''}>${list.length ? 'Add another symbol' : 'Add a symbol'}</button>` +
    `<button type="button" class="btn dashed" id="drawnew">Draw your own</button><button type="button" class="btn dashed" id="addpic"${list.length >= MAX ? ' disabled' : ''}>Add a picture</button></div>` +
    (list.length >= MAX ? `<p class="note">${esc(S.n)} holds seven, the most there is room for. Take one off to add another.</p>` : '');
}
function openEditor(id) {
  closeSheet(); closePicker();
  const k = place;
  T.Editor.open({
    id, st, toast,
    saved: nid => {
      pkMine = '';
      let msg = 'Saved your changes';
      if (!id) {
        snap();
        msg = addSym(k, nid) ? `Saved. It is on the door now (${T.SLOTS[k].n.toLowerCase()}), and under My symbols when you add a symbol.`
          : `Saved under My symbols. ${T.SLOTS[k].n} is full, so it was not added there.`;
      }
      syncUI(); draw();
      toast(msg);
    }
  });
}
$('p-symbols').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.place) { place = b.dataset.place; renderPlace(); return; }
  if (b.id === 'addsym') { openPicker(place); return; }
  if (b.id === 'drawnew') { openEditor(null); return; }
  if (b.id === 'addpic') { uploadFor({ kind: 'place', k: place }); return; }
  if (b.id === 'readit') { showTab('meaning'); return; }
  if (b.dataset.open != null) { openSheet({ k: place, i: +b.dataset.open, from: 'list' }); return; }
  if (b.dataset.rm != null) {
    const i = +b.dataset.rm, name = symName(st[place][i], place);
    snap(); rmSym(place, i); renderPlace(); draw(); toast(`Took ${name} off the door`);
  }
});

/* Hold a finger on something to open its meaning: calls fn(el) after a still press. */
function onHold(root, sel, fn) {
  let t = 0, x0 = 0, y0 = 0, fired = false;
  root.addEventListener('pointerdown', e => {
    const el = e.target.closest(sel);
    clearTimeout(t);
    if (!el || e.button > 0) return;
    fired = false; x0 = e.clientX; y0 = e.clientY;
    t = setTimeout(() => { fired = true; if (navigator.vibrate) navigator.vibrate(12); fn(el); }, 520);
  });
  const stop = () => clearTimeout(t);
  root.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 10) stop(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => root.addEventListener(ev, stop));
  root.addEventListener('scroll', stop, true);
  /* the click that ends a hold does nothing else */
  root.addEventListener('click', e => { if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  root.addEventListener('contextmenu', e => { if (e.target.closest(sel)) e.preventDefault(); });
}

/* ---------- the symbol picker ---------- */
const pk = $('picker');
let pkSlot = 'crown', pkMine = '';
function symMeta(d) {
  if (d.pic) return 'Your own picture';
  if (d.my) return 'Your own symbol';
  const els = d.el.map(e => T.ELEMENTS[e].n).join(' and ');
  if (d.num != null) return [T.ROMAN[d.num], d.heb, d.astro].join(' \u00b7 ');
  if (d.card && T.SYM[d.card]) return `${els} \u00b7 ${T.SYM[d.card].n} in the tarot`;
  return els;
}
const prow = (id, d, meta, q) => `<div class="prow" data-id="${id}" data-q="${esc(q.toLowerCase())}"><button type="button" class="pmain" aria-pressed="false">${T.symIcon(id === 'auto' ? autoId(pkSlot) : id, st.points)}` +
  `<span class="pt"><b>${esc(d.n)}</b>${meta ? `<i>${esc(meta)}</i>` : ''}<span>${esc(d.short)}</span></span></button>` +
  `<button type="button" class="info" aria-label="What ${esc(d.n)} means" title="What it means">${INFO_SVG}</button></div>`;
function buildPicker() {
  if (!$('pk-main').childElementCount) {
    $('pk-main').innerHTML = T.SYM_GROUPS.map(([g, label]) => `<section><h3>${esc(label)}</h3>` + Object.keys(T.SYM).filter(id => T.SYM[id].g === g).map(id => {
      const d = T.SYM[id];
      return prow(id, d, symMeta(d), [d.n, d.w, d.short, d.kw, d.tags, d.heb, d.astro, d.up, label, ...d.el].filter(Boolean).join(' '));
    }).join('') + '</section>').join('');
  }
  /* the sun or moon on top of a pillar, and your own symbols, change between visits */
  $('pk-special').innerHTML = isPil(pkSlot) ? `<section><h3>On top of the pillar</h3>${prow('auto', { n: autoName(pkSlot), short: symShort('auto', pkSlot) }, 'Always first, on top', 'sun moon top finial lily auto')}</section>` : '';
  const mine = T.mySymbols(), pics = T.Images.list();
  const sig = mine.map(m => m.id + m.name).join() + '|' + pics.map(m => m.id + m.name + m.shape + (m.note || '').length).join() + st.points;
  if (sig !== pkMine) {
    pkMine = sig;
    $('pk-my').innerHTML = '<section><h3>My symbols</h3>' + mine.map(m => prow(m.id, myD(m), 'Your own symbol', [m.name, m.note, 'my own custom'].join(' '))).join('') +
      '<button type="button" class="prow drawrow" id="pk-draw"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="30" fill="none" stroke="#e8b04a" stroke-width="3" stroke-dasharray="5 6"/><path d="M50 34v32M34 50h32" stroke="#e8b04a" stroke-width="5" stroke-linecap="round"/></svg>' +
      '<span class="pt"><b>Draw a new symbol</b><span>With compass, straightedge and sacred-geometry guides.</span></span></button></section>' +
      '<section><h3>My pictures</h3>' + pics.map(m => prow(m.id, imgD(m), 'Your own picture', [m.name, m.note, 'my own picture photo image upload'].join(' '))).join('') +
      '<button type="button" class="prow drawrow" id="pk-pic"><svg viewBox="0 0 100 100" aria-hidden="true"><rect x="22" y="26" width="56" height="48" rx="6" fill="none" stroke="#e8b04a" stroke-width="3" stroke-dasharray="5 6"/><path d="M50 38v24M38 50h24" stroke="#e8b04a" stroke-width="5" stroke-linecap="round"/></svg>' +
      '<span class="pt"><b>Add a picture</b><span>A photo, drawing or scan of your own, to place like a symbol.</span></span></button></section>';
  }
}
function syncPicker(msg) {
  const S = T.SLOTS[pkSlot], list = st[pkSlot];
  $('pk-title').textContent = S.n;
  $('pk-count').textContent = msg || `${list.length} of ${MAX} placed. Tap a symbol to add it, tap it again to take it off. Hold one, or tap \u24d8, to read what it means.`;
  document.querySelectorAll('#pk-list .prow[data-id]').forEach(r => {
    const on = list.includes(r.dataset.id);
    r.classList.toggle('on', on);
    r.querySelector('.pmain').setAttribute('aria-pressed', String(on));
  });
  $('pk-list').classList.toggle('full', list.length >= MAX);
}
function filterPicker() {
  const raw = $('pk-q').value.trim(), q = raw.toLowerCase();
  document.querySelectorAll('#pk-list .prow').forEach(b => { b.hidden = !!q && !(b.dataset.q || '').includes(q); });
  document.querySelectorAll('#pk-list section').forEach(sec => { sec.hidden = !sec.querySelector('.prow:not([hidden])'); });
  const n = document.querySelectorAll('#pk-list .prow[data-id]:not([hidden])').length;
  syncPicker(q ? (n ? `${n} ${n === 1 ? 'symbol matches' : 'symbols match'} \u201c${raw}\u201d.` : `No symbol matches \u201c${raw}\u201d. Try a planet, element, sign, card or meaning.`) : '');
}
function openPicker(k) {
  pkSlot = k;
  buildPicker();
  $('pk-q').value = '';
  filterPicker();
  if (!pk.open) { if (pk.showModal) pk.showModal(); else pk.setAttribute('open', ''); }
  $('pk-list').scrollTop = 0;
}
function closePicker() { if (!pk.open) return; if (pk.close) pk.close(); else pk.removeAttribute('open'); }
function toggleIn(k, id) {
  const i = st[k].indexOf(id);
  if (i >= 0) { snap(); rmSym(k, i); return 'off'; }
  if (st[k].length >= MAX) return 'full';
  snap(); addSym(k, id); return 'on';
}
$('pk-list').addEventListener('click', e => {
  if (e.target.closest('#pk-draw')) { openEditor(null); return; }
  if (e.target.closest('#pk-pic')) {
    if (st[pkSlot].length >= MAX) { syncPicker(`${T.SLOTS[pkSlot].n} holds ${MAX} at most: take one off first.`); return; }
    uploadFor({ kind: 'picker', k: pkSlot });
    return;
  }
  const row = e.target.closest('.prow[data-id]');
  if (!row) return;
  const id = row.dataset.id;
  if (e.target.closest('.info')) { openSheet({ id, k: pkSlot, from: 'picker' }); return; }
  const r = toggleIn(pkSlot, id);
  if (r === 'full') { syncPicker(`${T.SLOTS[pkSlot].n} holds ${MAX} at most: take one off first.`); return; }
  syncPicker(); renderPlace(); draw();
});
onHold($('pk-list'), '.prow[data-id] .pmain', el => openSheet({ id: el.closest('.prow').dataset.id, k: pkSlot, from: 'picker' }));
$('pk-q').addEventListener('input', filterPicker);
$('pk-done').addEventListener('click', closePicker);
$('pk-close').addEventListener('click', closePicker);
pk.addEventListener('click', e => { if (e.target === pk) closePicker(); });

/* ---------- the meaning of one symbol, in a sheet over the door ---------- */
const sheet = $('sheet');
let sh = null, shArmed = false, shPicking = false;
function openSheet(ctx) {
  sh = ctx; shArmed = false;
  renderSheet();
  if (!sh) return;
  if (!sheet.open) { if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', ''); }
  $('sh-body').scrollTop = 0;
  $('sh-body').focus({ preventScroll: true });
}
function closeSheet() { if (!sheet.open) return; if (sheet.close) sheet.close(); else sheet.removeAttribute('open'); }
sheet.addEventListener('close', () => { sh = null; });
function renderSheet() {
  if (!sh) return;
  const placed = sh.from !== 'picker';
  if (placed) {
    const id = (st[sh.k] || [])[sh.i];
    if (!id) { closeSheet(); return; }
    sh.id = id;
  }
  const { id, k, i } = sh, d = id === 'auto' ? null : symD(id);
  if (id !== 'auto' && !d) { closeSheet(); return; }
  const tint = placed ? shownTint(k, i) : st.symTint, prev = id === 'auto' ? autoId(k) : id;
  let h = `<div class="shtop"><div class="shprev">${T.symbolSVG(prev, st, tint)}</div><div>`;
  if (d) h += `<p class="meta">${esc(symMeta(d))}${d.pole ? ' \u00b7 ' + leans(d.pole) : ''}</p><p class="short">${esc(d.short)}</p>`;
  else h += `<p class="short">${esc(symShort('auto', k))}</p>`;
  if (placed) { const n = st[k].length; h += `<p class="here">${esc(T.SLOTS[k].n)}, ${esc(spotLabel(k, i).toLowerCase())}${n > 1 ? ` (${i + 1} of ${n})` : ''}.</p>`; }
  h += '</div></div>';
  /* on the door: its colour and its place first, the full meaning below */
  const im = d && d.pic ? T.IMGS[id] : null;
  if (placed) {
    const n = st[k].length, own = tintAt(k, i) || '';
    if (!shows(k)) h += `<p class="warn">${esc(warnFor(k))}</p>`;
    if (!im || im.shape !== 'plain') h += `<fieldset class="tints" data-sk="1"><legend>${im ? 'Colour of its frame' : 'Its colour'}: <span class="tname">${esc(own ? tintName(own) : st.symTint ? 'Auto, like every symbol (' + tintName(st.symTint) + ')' : 'Auto, from the palette')}</span></legend>${tintRow(own, T.tintHex(st.symTint || '') || '')}</fieldset>`;
    h += '<div class="row shacts">' +
      (n > 1 && !(im && im.shape === 'plain') ? `<button type="button" class="btn sm" data-sact="all">Use this colour for all ${n} here</button>` : '') +
      `<button type="button" class="btn sm" data-sact="up"${canUp(k, i) ? '' : ' disabled'}>Move earlier</button>` +
      `<button type="button" class="btn sm" data-sact="down"${canDown(k, i) ? '' : ' disabled'}>Move later</button>` +
      '<button type="button" class="btn sm" data-sact="rm">Take it off the door</button></div>' + `<h3 class="shh">${im ? 'Name it and say what it means' : 'What it means'}</h3>`;
  } else {
    const on = st[k].includes(id), full = st[k].length >= MAX;
    h += `<div class="row shacts"><button type="button" class="btn main" data-sact="toggle"${!on && full ? ' disabled' : ''}>${on ? 'Take it off ' : 'Add it to '}${esc(T.SLOTS[k].n.replace(/^[A-Z]/, c => c.toLowerCase()))}</button></div>` +
      (!on && full ? `<p class="note">${esc(T.SLOTS[k].n)} holds seven already.</p>` : '');
  }
  if (im) {
    h += `<label class="fld"><span>Its name</span><input type="text" class="tin" data-pf="name" maxlength="40" value="${esc(im.name)}"></label>` +
      `<label class="fld"><span>What it means to you</span><textarea class="tin" data-pf="note" rows="4" maxlength="800" placeholder="Write what this picture means to you. It shows when you hold it, and in the reading.">${esc(im.note || '')}</textarea></label>` +
      `<fieldset class="seg"><legend>Its shape</legend><div class="row"><button type="button" data-pshape="circle" aria-pressed="${im.shape !== 'plain'}">Round medallion</button><button type="button" data-pshape="plain" aria-pressed="${im.shape === 'plain'}">As it is</button></div></fieldset>` +
      `<p class="note">As it is suits a cut-out with a see-through background. Pictures stay in this app on this device: uninstalling it deletes them.</p>` +
      `<div class="row shacts"><button type="button" class="btn sm" data-sact="del">${shArmed ? 'Tap again to delete it everywhere' : 'Delete this picture'}</button></div>`;
  } else if (d) {
    h += `<p>${esc(symLong(id))}</p>`;
    if (d.img) h += `<p><b>On the card:</b> ${esc(d.img)}</p><p><b>Upright:</b> ${esc(d.up)}. <b>Reversed:</b> ${esc(d.rev)}.</p>`;
    if (d.card && T.SYM[d.card]) { const c = T.SYM[d.card]; h += `<p><b>In the tarot:</b> ${esc(c.n)}${c.num != null ? ' (' + T.ROMAN[c.num] + ')' : ''}, ${esc(c.kw)}.</p>`; }
    if (d.ask) h += `<p class="ask"><b>To ask yourself:</b> ${esc(d.ask)}</p>`;
  } else h += `<p>${esc(T.NOTES.pillars[st.pillarStyle])}</p>`;
  if (d && d.my && !d.pic) h += `<div class="row shacts"><button type="button" class="btn sm" data-sact="edit">Edit the drawing</button><button type="button" class="btn sm" data-sact="del">${shArmed ? 'Tap again to delete it everywhere' : 'Delete this symbol'}</button></div>`;
  $('sh-title').textContent = id === 'auto' ? autoName(k) : d.n;
  sheet.classList.toggle('picsheet', !!im);
  $('sh-body').innerHTML = h;
}
$('sh-body').addEventListener('click', e => {
  if (!sh) return;
  const { k, i, id } = sh;
  const sw = e.target.closest('button[data-sw]');
  if (sw) {
    const v = sw.dataset.sw || null;
    if (tintAt(k, i) === v) return;
    snap(); tintsOf(k)[i] = v; renderPlace(); draw(); renderSheet();
    return;
  }
  const ps = e.target.closest('button[data-pshape]');
  if (ps) {
    const im = T.IMGS[id];
    if (!im || im.shape === ps.dataset.pshape) return;
    T.Images.update(id, { shape: ps.dataset.pshape });
    pkMine = ''; renderPlace(); draw(); renderSheet();
    if (pk.open) { buildPicker(); filterPicker(); }
    return;
  }
  const b = e.target.closest('button[data-sact]');
  if (!b) return;
  const pic = !!T.IMGS[id];
  switch (b.dataset.sact) {
    case 'all': { const v = tintAt(k, i); snap(); st.tints[k] = st[k].map(() => v); toast(v ? `All ${st[k].length} are ${tintName(v).toLowerCase()} now` : `All ${st[k].length} follow the palette now`); break; }
    case 'up': snap(); mvSym(k, i, i - 1); sh.i = i - 1; break;
    case 'down': snap(); mvSym(k, i, i + 1); sh.i = i + 1; break;
    case 'rm': snap(); rmSym(k, i); renderPlace(); draw(); closeSheet(); toast(`Took ${symName(id, k)} off the door`); return;
    case 'toggle': { const r = toggleIn(k, id); if (r === 'full') return; syncPicker(); break; }
    case 'edit': openEditor(id); return;
    case 'del':
      if (!shArmed) { shArmed = true; renderSheet(); return; }
      snap();
      T.SLOT_KEYS.forEach(p => { for (let j = st[p].length - 1; j >= 0; j--) if (st[p][j] === id) rmSym(p, j); });
      if (pic) {
        if (st.beyondImg === id) { st.beyondImg = null; if (st.beyond === 'image') st.beyond = 'stars'; }
        if (st.skyImg === id) st.skyImg = null;
        T.Images.remove(id);
      } else T.removeSymbol(id);
      pkMine = '';
      closeSheet();
      if (pk.open) { buildPicker(); filterPicker(); }
      syncUI(); draw();
      toast(pic ? 'Deleted the picture' : 'Deleted the symbol');
      return;
    default: return;
  }
  renderPlace(); draw(); renderSheet();
});
let pfT = 0;
$('sh-body').addEventListener('input', e => {
  const pf = e.target.dataset && e.target.dataset.pf;
  if (pf && sh && T.IMGS[sh.id]) {
    const id = sh.id, im = T.IMGS[id];
    im[pf] = e.target.value;
    if (pf === 'name') $('sh-title').textContent = im.name || 'My picture';
    clearTimeout(pfT);
    pfT = setTimeout(() => { T.Images.update(id, { name: im.name, note: im.note }); pkMine = ''; renderPlace(); }, 350);
    return;
  }
  if (e.target.type !== 'color' || !sh) return;
  if (!rangeArmed) { snap(); rangeArmed = true; }
  shPicking = true;
  tintsOf(sh.k)[sh.i] = e.target.value;
  const p = e.target.closest('.pick');
  p.classList.add('on'); p.style.setProperty('--c', e.target.value);
  renderPlace(); draw();
});
$('sh-body').addEventListener('change', e => { if (e.target.type === 'color') { rangeArmed = false; shPicking = false; renderSheet(); } });
$('sh-close').addEventListener('click', closeSheet);
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });

/* hold a symbol on the picture itself */
function hitAt(cx, cy) {
  const svg = art.firstElementChild;
  if (!svg || !lastHits.length) return null;
  const r = svg.getBoundingClientRect(), [W, H] = T.size(st);
  const x = (cx - r.left) / r.width * W, y = (cy - r.top) / r.height * H;
  let best = null, bd = 1.25;
  lastHits.forEach(h => {
    const d = Math.hypot((x - h.x) / h.r, (y - h.y) / (h.r * h.sq));
    if (d <= bd) { bd = d; best = h; }
  });
  return best && st[best.k] && st[best.k][best.i] ? best : null;
}
const openHit = h => { place = h.k; renderPlace(); openSheet({ k: h.k, i: h.i, from: 'art' }); };

/* ---------- meaning ---------- */
/* a symbol's name inside a sentence: “the sun”, “Leo” (not “Leo, the lion”, which reads badly in a list) */
const inl = id => { const d = symD(id); return (d.inl || d.n.replace(/^The /, 'the ')).split(', ')[0]; };
const uniq = a => [...new Set(a)];
const andList = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const words = n => T.WORDS[n] || String(n);
const withKw = ids => andList(uniq(ids).map(id => `${inl(id)} (${symD(id).kw})`));
const fmtN = v => String(Math.round(v * 10) / 10);
const POLE = { sol: 'solar', luna: 'lunar', union: 'both poles' };
const leans = p => (p === 'union' ? 'holds both poles' : 'leans ' + POLE[p]);
const SPREAD = { crown: 'Above, what calls you', doors: 'On the doors, what you carry through', pillars: 'On the pillars, the forces either side', below: 'Underfoot, what you stand on' };
const posOf = k => (k === 'crown' || k === 'below' ? k : isPil(k) ? 'pillars' : 'doors');
const lab = (list, k) => (list.find(x => x[0] === k) || [k, k])[1];

/* every symbol that shows on the door as it is now */
function placed() {
  const out = [];
  T.SLOT_KEYS.forEach(k => {
    if (!shows(k)) return;
    st[k].forEach((id, i) => { const d = id === 'auto' ? null : symD(id); if (d) out.push({ k, i, id, d }); });
  });
  return out;
}
const pillarName = left => (st.pillarStyle === 'bj' ? (left === !!st.sunLeft ? 'Jachin, the white pillar' : 'Boaz, the black pillar')
  : (left === !!st.sunLeft ? 'the sun pillar' : 'the moon pillar'));
function hereText(p) {
  const { k, i } = p, n = st[k].length;
  if (k === 'crown') {
    if (n === 1) return 'Alone above the door, it rules the whole passage.';
    const sl = T.CROWN_S[n - 1][i], edge = Math.max(...T.CROWN_S[n - 1].map(Math.abs));
    return sl === 0 ? 'At the centre of the crown: the principal symbol over the door.' : `In the crown, ${sl < 0 ? 'left' : 'right'} of centre${n > 2 && Math.abs(sl) === edge ? ', at the outer edge' : ''}.`;
  }
  if (k === 'heart') {
    if (st.serpents === 'kundalini') {
      const ch = T.CHAKRAS[T.HEART_J[n - 1][i]];
      return `On the ${ch.n} chakra, ${ch.sk}, the seat of ${ch.q}, where the serpents cross on their way up the doors.`;
    }
    if (n === 1) return 'On the seam where the doors meet: it splits in two as they open, so you pass through the middle of it.';
    return `The ${ORD[i]} of ${words(n)} down the seam where the doors meet, each splitting in two as the doors open.`;
  }
  if (isLeaf(k)) {
    const side = k === 'leafL' ? 'left' : 'right';
    return n === 1 ? `On the ${side} door: it swings away with it as the door opens.` : `The ${ORD[i]} of ${words(n)} on the ${side} door, swinging away with it as it opens.`;
  }
  if (k === 'below') return n === 1 ? 'Inlaid in the floor before the threshold: everyone who goes in steps over it.' : `The ${ORD[i]} of ${words(n)} inlaid in a row before the threshold: everyone who goes in steps over them.`;
  const left = k === 'pillarL', side = left ? 'left' : 'right';
  if (i === 0) return `Crowning the ${side} pillar, ${pillarName(left)}.`;
  if (n === 2 || i === n - 1) return `Set into the foot of the ${side} pillar, ${pillarName(left)}.`;
  return `On the shaft of the ${side} pillar, ${pillarName(left)}, ${ORD[i - 1]} from the top.`;
}

/* The reading, as blocks that render both to the page and to plain text. */
function readingBlocks() {
  const B = [], N = T.NOTES, E = T.ELEMENTS, P = placed(), add = (t, x, o) => B.push(Object.assign({ t, x }, o || {}));
  const v = Math.round(st.polarity * 100), pk = v < 45 ? 'sol' : v > 55 ? 'luna' : 'union';
  const majors = P.filter(p => p.d.g === 'major'), kun = st.serpents === 'kundalini';
  const finials = st.pillars && st.pillarStyle === 'sunmoon'
    ? uniq(['pillarL', 'pillarR'].filter(k => st[k][0] === 'auto').map(k => (solarSide(k) ? 'sun' : 'moon'))) : [];

  /* the door as a whole */
  const pol = pk === 'sol' ? `a solar door (solar ${100 - v}%)` : pk === 'luna' ? `a lunar door (lunar ${v}%)` : 'a door of union, balanced between sun and moon';
  let lead = `${st.name} is ${pol}: ${N.archKw[st.arch]}.`;
  lead += P.length ? ` It carries ${words(P.length)} symbol${P.length > 1 ? 's' : ''}${majors.length ? `, ${majors.length === P.length ? (P.length > 1 ? 'all' : 'it') + ' from the Major Arcana' : `${words(majors.length)} of them from the Major Arcana`}` : ''}.`
    : ' It carries no symbols yet. Add them above the door, on it, below it and on the pillars in the Symbols tab, and this reading grows with them.';
  add('lead', lead);

  /* the passage, from the ground up */
  const ground = st.below.length ? `Underfoot, inlaid in the threshold, ${st.below.length > 1 ? 'lie' : 'lies'} ${withKw(st.below)}: the ground you cross from.`
    : st.steps ? `${cap(words(st.steps))} step${st.steps > 1 ? 's lead' : ' leads'} up to the threshold: a door you rise to.`
      : 'The threshold is level with the ground: this door asks no climb.';
  let pil = 'No pillars flank it: the opposites are left for you to find.';
  if (st.pillars) {
    const marks = uniq(['pillarL', 'pillarR'].flatMap(k => st[k].filter(id => id !== 'auto')));
    pil = (st.pillarStyle === 'bj' ? 'You pass between Jachin and Boaz, mercy and severity, along the middle way' : 'You pass between the sun pillar and the moon pillar, the active and the receptive') +
      (marks.length ? `, with ${andList(marks.map(inl))} set on them.` : '.');
  }
  const shut = st.leaves !== 'none' && st.open <= 0.05;
  const onDoors = st.heart.concat(st.leaves !== 'none' ? st.leafL.concat(st.leafR) : []);
  const door = onDoors.length ? `${st.leaves === 'none' ? 'The archway' : 'The doors'} carry ${withKw(onDoors)}${kun && st.heart.length ? ', the centre ones set on the chakras where the serpents of kundalini cross' : ''}.`
    : st.leaves === 'none' ? '' : 'The doors are bare.';
  const opening = st.leaves === 'none' ? 'The archway stands open.' : shut ? 'They are shut: this crossing has to be asked for.' : st.open < 0.5 ? 'They stand ajar.' : 'They stand wide open.';
  const beyond = `${shut ? 'Behind them, unseen' : 'Beyond'}: ${N.beyondKw[st.beyond]}.`;
  const crown = st.crown.length ? `Over it all ${st.crown.length > 1 ? 'stand' : 'stands'} ${withKw(st.crown)}, naming what the crossing is for.`
    : 'Nothing is set above the door: what the crossing is for is yours to name.';
  add('p', [ground, pil, door, opening, beyond, crown].filter(Boolean).join(' '));

  /* elements and poles */
  const tally = { fire: 0, water: 0, air: 0, earth: 0, spirit: 0 }, poles = { sol: 0, luna: 0, union: 0 };
  P.forEach(p => { p.d.el.forEach(e => { tally[e] += 1 / p.d.el.length; }); if (p.d.pole) poles[p.d.pole] += 1; });
  finials.forEach(id => { tally[T.SYM[id].el[0]] += 1; poles[T.SYM[id].pole] += 1; });
  const tot = Object.values(tally).reduce((a, b) => a + b, 0);
  if (tot) {
    add('h3', 'Elements and poles');
    add('bars', '', { rows: Object.keys(E).map(e => [E[e].n, tally[e], E[e].col]) });
    const order = Object.keys(E).sort((a, b) => tally[b] - tally[a]), top = order.filter(e => tally[e] === tally[order[0]]);
    let t = top.length === 1 ? `${E[top[0]].n} leads: this is a door of ${E[top[0]].q}.` : `${andList(top.map(e => E[e].n))} share the lead: ${top.map(e => E[e].q).join('; ')}, in equal measure.`;
    const miss = ['fire', 'water', 'air', 'earth'].filter(e => !tally[e]);
    if (!miss.length) t += ' All four elements are present: a door in balance with the world.';
    else if (miss.length < 4) t += ` ${andList(miss.map(e => E[e].n))} ${miss.length > 1 ? 'are' : 'is'} missing: ${miss.map(e => E[e].add).join('; ')}.`;
    if (tally.spirit && !top.includes('spirit')) t += ' Spirit, the fifth element, is here too, binding the rest.';
    if (finials.length) t += ` (The ${andList(finials)} on the pillars ${finials.length > 1 ? 'count' : 'counts'} as well.)`;
    add('p', t);
    const sl = poles.sol > poles.luna ? 'sol' : poles.luna > poles.sol ? 'luna' : 'union';
    const counts = andList([[poles.sol, 'solar'], [poles.luna, 'lunar'], [poles.union, 'of both']].filter(c => c[0]).map(([n, l]) => `${words(n)} ${l}`));
    add('p', sl === pk ? `Its symbols (${counts}) and its light agree: both lean ${sl === 'union' ? 'to neither side' : POLE[sl]}.`
      : `Its symbols lean ${sl === 'union' ? 'to neither side' : POLE[sl]} (${counts}) while its light leans ${pk === 'union' ? 'to neither side' : POLE[pk]}: the door holds a tension between what it shows and how it is lit, and that tension can be the point of it.`);
  }

  /* the zodiac on the door */
  const signs = uniq(P.filter(p => p.d.g === 'zodiac' && p.d.card).map(p => p.id));
  if (signs.length > 1) {
    add('h3', 'The signs on the door');
    const byEl = {};
    signs.forEach(id => { const e = T.SYM[id].el[0]; (byEl[e] = byEl[e] || []).push(T.SYM[id].n); });
    let t = `${cap(words(signs.length))} signs of the zodiac stand on this door: ` + Object.keys(byEl).map(e => `${andList(byEl[e])} (${E[e].n.toLowerCase()})`).join('; ') + '.';
    if (signs.length === 12) t += ' The whole wheel is here: every season of the year passes through this door.';
    else {
      const big = Object.keys(byEl).filter(e => byEl[e].length >= 3);
      if (big.length === 1) t += ` Three signs of one element make a grand trine: a door strong in ${E[big[0]].q}.`;
      else if (big.length) t += ` ${andList(big.map(e => E[e].n))} each hold three signs, a grand trine apiece: a door strong in ${big.map(e => E[e].q).join(', and in ')}.`;
    }
    t += ` In the tarot they belong to ${andList(signs.map(id => T.SYM[T.SYM[id].card].n))}.`;
    add('p', t);
  }

  /* the Major Arcana as a spread */
  if (majors.length) {
    add('h3', 'Read as a spread');
    add('p', 'Laid out like a tarot spread, each place on the door is a position in the reading. The words in brackets are the upright meanings; a card can also be read reversed if it feels blocked.');
    ['crown', 'doors', 'pillars', 'below'].forEach(pos => {
      const here = majors.filter(p => posOf(p.k) === pos);
      if (here.length) add('p', `${SPREAD[pos]}: ${andList(here.map(p => `${p.d.n} (${p.d.up.split(', ').slice(0, 2).join(' and ')})`))}.`);
    });
    if (majors.length > 1) {
      const nums = majors.map(p => p.d.num), sum = nums.reduce((a, b) => a + b, 0);
      let q = sum;
      while (q > 21) q = String(q).split('').reduce((a, b) => a + +b, 0);
      const qid = Object.keys(T.SYM).find(id => T.SYM[id].g === 'major' && T.SYM[id].num === q), qd = T.SYM[qid];
      add('p', `Add up the cards\u2019 numbers: ${nums.join(' + ')} = ${sum}${q !== sum ? `, which reduces to ${q}` : ''}. Tarot readers call this the quintessence, the card behind the spread: here it is ${qd.n}, ${qd.kw}.` +
        (P.some(p => p.id === qid) ? ' It is already on the door, which doubles its weight.' : ' It is not on the door: think of it as standing just behind it.'));
    }
  }

  /* numbers */
  const nums = [];
  if (P.length) nums.push([P.length, P.length > 1 ? 'symbols' : 'symbol']);
  if (st.frames) nums.push([st.frames, st.frames > 1 ? 'frames' : 'frame']);
  if (st.steps) nums.push([st.steps, st.steps > 1 ? 'steps' : 'step']);
  if (P.some(p => p.id === 'star')) nums.push([st.points, 'star points']);
  const WHERE = { crown: 'above the door', heart: 'down the centre', leafL: 'on the left door', leafR: 'on the right door', pillarL: 'on the left pillar', pillarR: 'on the right pillar', below: 'before the door' };
  T.SLOT_KEYS.forEach(k => { if (shows(k) && st[k].length > 2) nums.push([st[k].length, `symbols ${WHERE[k]}`]); });
  const byN = new Map();
  nums.forEach(([n, l]) => { if (T.NUMBERS[n]) byN.set(n, (byN.get(n) || []).concat(`${n} ${l}`)); });
  if (byN.size) {
    add('h3', 'Numbers in the door');
    byN.forEach((ls, n) => add('part', T.NUMBERS[n], { h: cap(andList(uniq(ls))) }));
  }

  /* every symbol, place by place */
  [[['crown'], T.SLOTS.crown.n, T.SLOTS.crown.role],
    [['heart'], T.SLOTS.heart.n, T.SLOTS.heart.role],
    [['leafL', 'leafR'], 'On the doors', 'Carried on the doors themselves: they swing away as the doors open, so they go with you as you pass.'],
    [['pillarL', 'pillarR'], 'On the pillars', 'What stands on the pillars colours the two forces you pass between, one on each side.'],
    [['below'], T.SLOTS.below.n, T.SLOTS.below.role]].forEach(([ks, h, role]) => {
    const here = P.filter(p => ks.includes(p.k));
    if (!here.length) return;
    add('h3', h);
    add('p', role);
    here.forEach(p => add('sym', '', { id: p.id, here: hereText(p), tint: shownTint(p.k, p.i) }));
  });

  /* the rest of the door */
  add('h3', 'The rest of the door');
  const part = (h, x) => { if (x) add('part', x, { h }); };
  part(N.polarity[pk][0], N.polarity[pk][1]);
  part(lab(T.ARCHES, st.arch) + ' arch', N.arch[st.arch]);
  if (st.pillars) part(st.pillarStyle === 'bj' ? 'Boaz and Jachin' : 'Pillars', N.pillars[st.pillarStyle]);
  if (st.serpents !== 'none') part('Serpents', N.serpents[st.serpents]);
  if (st.frames > 0 && st.band !== 'none') part('Frame: ' + lab(T.BANDS, st.band).toLowerCase(), N.band[st.band]);
  if (st.lintel === 'navagraha' || st.lintel === 'suits') part('Lintel', N.lintel[st.lintel]);
  else if (st.lintel === 'keystone' && ['round', 'pointed', 'lancet', 'horseshoe', 'ogee', 'trefoil'].includes(st.arch)) part('Keystone', N.lintel.keystone);
  if (st.rays > 0) part(`Rays: ${st.rays}, ${lab(T.RAY_STYLES, st.rayStyle).toLowerCase()}`, N.rays[st.rayStyle]);
  st.wheel.forEach((w, j) => part(`${st.wheel.length > 1 ? cap(ORD[j]) + ' ring' : 'Ring'}: ${lab(T.RINGS, w).toLowerCase()}`, N.wheel[w]));
  if (st.leaves === 'none' || st.open > 0.05) part('Beyond', N.beyond[st.beyond]);
  if (st.steps > 0) part('Steps', N.steps);
  if (st.floor) part('Floor', N.floor);
  if (st.milky) part('Milky Way', N.milky);
  if (st.phases) part('Moon phases', N.phases);
  if (st.luminaries) part('Sun and moon', N.luminaries);
  texts().forEach(t => part('\u201c' + t.text.trim() + '\u201d', inscriptionNote(t.text)));

  /* questions to take away */
  const qs = uniq(P.map(p => p.d.ask).concat(N.beyondAsk[st.beyond], shut ? 'The doors are shut: what would make you knock?' : [])).filter(Boolean).slice(0, 10);
  add('h3', 'To reflect on');
  qs.forEach(q => add('q', q));
  return B;
}
function symLong(id) { const d = symD(id); return id === 'star' ? T.NOTES.star[st.points] || d.long : d.long; }
function symMetaLine(d) {
  const els = d.el.map(e => T.ELEMENTS[e].n).join(' and ');
  return `${symMeta(d)}${d.num != null && els !== d.astro ? ' \u00b7 ' + els : ''}${d.pole ? ' \u00b7 ' + leans(d.pole) : ''}`;
}
function blocksHTML(B) {
  let h = '', ul = false;
  B.forEach(b => {
    if (b.t !== 'q' && ul) { h += '</ul>'; ul = false; }
    switch (b.t) {
      case 'lead': h += `<p class="lead">${esc(b.x)}</p>`; break;
      case 'p': h += `<p>${esc(b.x)}</p>`; break;
      case 'h3': h += `<h3>${esc(b.x)}</h3>`; break;
      case 'part': h += `<article><h4>${esc(b.h)}</h4><p>${esc(b.x)}</p></article>`; break;
      case 'bars': {
        const mx = Math.max(1, ...b.rows.map(r => r[1]));
        h += '<div class="bars">' + b.rows.map(([l, val, col]) => `<div class="bar"><span>${esc(l)}</span><i><b style="width:${Math.round(val / mx * 100)}%;background:${col}"></b></i><em>${fmtN(val)}</em></div>`).join('') + '</div>';
        break;
      }
      case 'sym': {
        const d = symD(b.id);
        h += `<article class="sym"><div class="sh">${T.symIcon(b.id, st.points, b.tint)}<div><h4>${esc(d.n)}</h4><p class="meta">${esc(symMetaLine(d))}</p></div></div><p>${esc(symLong(b.id))}</p>` +
          (d.img ? `<p><b>On the card:</b> ${esc(d.img)}</p><p><b>Upright:</b> ${esc(d.up)}. <b>Reversed:</b> ${esc(d.rev)}.</p>` : '') +
          `<p class="here">${esc(b.here)}</p></article>`;
        break;
      }
      case 'q': if (!ul) { h += '<ul class="qs">'; ul = true; } h += `<li>${esc(b.x)}</li>`; break;
      default: break;
    }
  });
  return h + (ul ? '</ul>' : '');
}
function blocksText(B) {
  const L = ['# ' + st.name, ''];
  B.forEach(b => {
    switch (b.t) {
      case 'lead': case 'p': L.push(b.x, ''); break;
      case 'h3': L.push('', '## ' + b.x, ''); break;
      case 'part': L.push(`${b.h}: ${b.x}`, ''); break;
      case 'bars': b.rows.forEach(([l, val]) => L.push(`${l}: ${fmtN(val)}`)); L.push(''); break;
      case 'sym': {
        const d = symD(b.id);
        L.push(`### ${d.n}`, symMetaLine(d), '', symLong(b.id));
        if (d.img) L.push('', 'On the card: ' + d.img, `Upright: ${d.up}. Reversed: ${d.rev}.`);
        L.push('', b.here, '');
        break;
      }
      case 'q': L.push('- ' + b.x); break;
      default: break;
    }
  });
  return L.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
function renderMeaning() { $('meaning').innerHTML = blocksHTML(readingBlocks()); }
$('copyread').addEventListener('click', () => {
  const text = blocksText(readingBlocks());
  if (!navigator.clipboard) { toast('Copying is not available here: use Save the reading'); return; }
  navigator.clipboard.writeText(text).then(() => toast('Copied the reading'), () => toast('Could not copy here: use Save the reading'));
});
$('saveread').addEventListener('click', () => {
  deliver(new Blob([blocksText(readingBlocks())], { type: 'text/plain' }), fileBase() + '-reading.txt', 'text/plain')
    .catch(e => toast('Could not save: ' + (e && e.message ? e.message : e)));
});

/* ---------- saved designs ---------- */
function thumb(s) { return T.render(fresh(s)); }
function renderGalleries() {
  const mine = store.get(SAVED, []);
  const ids = mine.map(d => d.state).concat(T.PRESETS.map(d => d.state)).flatMap(s => T.textNeeds(fresh(s)).load);
  const missing = [...new Set(ids)].filter(id => !T.Fonts.get(id) && !T.Fonts.failed(id));
  if (missing.length) { T.Fonts.ensure(missing).then(() => { $('presets').innerHTML = ''; if (activeTab === 'save') renderGalleries(); }); }
  $('mine').innerHTML = mine.length ? mine.map((d, i) =>
    `<figure><button type="button" class="thumb" data-load="${i}" aria-label="Open ${esc(d.name)}">${thumb(d.state)}</button><figcaption>${esc(d.name)}</figcaption><button type="button" class="del" data-del="${i}">Delete</button></figure>`).join('')
    : '<p class="note">Nothing saved yet. Designs you save here stay on this device.</p>';
  if (!$('presets').childElementCount) {
    $('presets').innerHTML = T.PRESETS.map((d, i) =>
      `<figure><button type="button" class="thumb" data-preset="${i}" aria-label="Start from ${esc(d.name)}">${thumb(d.state)}</button><figcaption>${esc(d.name)}</figcaption></figure>`).join('');
  }
}
$('p-save').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.load != null) {
    const d = store.get(SAVED, [])[+b.dataset.load];
    if (d) { snap(); st = fresh(d.state); st.name = d.name; st.nameLocked = true; syncUI(); draw(); toast('Opened ' + d.name); }
  } else if (b.dataset.preset != null) {
    const d = T.PRESETS[+b.dataset.preset];
    snap();
    st = fresh(Object.assign({ palette: d.state.palette || st.palette }, d.state));
    st.name = d.name; st.nameLocked = true;
    syncUI(); draw(); toast('Started from ' + d.name);
  } else if (b.dataset.del != null) {
    if (b.dataset.armed) {
      const list = store.get(SAVED, []);
      list.splice(+b.dataset.del, 1);
      store.set(SAVED, list);
      renderGalleries();
    } else { b.dataset.armed = '1'; b.textContent = 'Tap again to delete'; }
  }
});
$('save').addEventListener('click', () => {
  const list = store.get(SAVED, []);
  list.unshift({ name: st.name, state: clone(st), t: Date.now() });
  store.set(SAVED, list.slice(0, 60));
  renderGalleries();
  toast('Saved \u201c' + st.name + '\u201d to my designs');
});

/* ---------- export ---------- */
let downloads = null;
if (window.claude && window.claude.use) window.claude.use('downloads').then(d => { downloads = d; }).catch(() => {});
const fileBase = () => (st.name || 'threshold').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'threshold';
const toB64 = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = rej; fr.readAsDataURL(blob); });

async function deliver(blob, name, mime, share) {
  if (Android) {
    const b64 = await toB64(blob);
    toast(share ? Android.shareFile(b64, mime, name) : Android.saveFile(b64, mime, name));
    return;
  }
  if (downloads) {
    try { await downloads.save({ filename: name, data: blob }); toast('Saved ' + name); return; }
    catch (e) { if (e && e.code === 'declined') { toast('Not saved'); return; } }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Downloading ' + name);
}
/* The picture as SVG, with every font it needs loaded and, where the browser
   draws the letters itself, the font files carried inside it. */
async function svgOf(state, opt = {}) {
  await T.Fonts.ensure(T.textNeeds(state).load);
  const b = T.textNeeds(state).browser;
  return T.render(state, Object.assign({ embed: true }, opt, b.length ? { fontCSS: T.Fonts.css(b) } : {}));
}
async function rasterize(state, scale, opt = {}) {
  const [w, h] = T.size(state), W = Math.round(w * scale), H = Math.round(h * scale);
  const url = URL.createObjectURL(new Blob([await svgOf(state, Object.assign({ size: [W, H] }, opt))], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    cv.getContext('2d').drawImage(img, 0, 0, W, H);
    return cv;
  } finally { URL.revokeObjectURL(url); }
}
/* Pure black and white: the line art drawn in ink, then every pixel forced to
   black or white, ready for stencils, engraving and cutting machines. */
function toBinary(cv) {
  const cx = cv.getContext('2d'), im = cx.getImageData(0, 0, cv.width, cv.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) < 150 ? 0 : 255;
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  cx.putImageData(im, 0, 0);
  return cv;
}
const canvasBlob = cv => new Promise(r => cv.toBlob(r, 'image/png'));
async function exportAs(kind, share) {
  const btns = document.querySelectorAll('.exp button');
  btns.forEach(b => { b.disabled = true; });
  try {
    if (kind === 'svg') {
      await deliver(new Blob([await svgOf(st)], { type: 'image/svg+xml' }), fileBase() + '.svg', 'image/svg+xml', share);
    } else if (kind === 'bw') {
      const s = clone(st);
      s.palette = 'vellum'; s.art = true; s.custom = {};
      await deliver(await canvasBlob(toBinary(await rasterize(s, 3, { noTint: true }))), fileBase() + '-black-white.png', 'image/png', share);
    } else {
      await deliver(await canvasBlob(await rasterize(st, 3)), fileBase() + '.png', 'image/png', share);
    }
  } catch (e) {
    toast('Could not export: ' + (e && e.message ? e.message : e));
  } finally { btns.forEach(b => { b.disabled = false; }); }
}
$('png').addEventListener('click', () => exportAs('png'));
$('bw').addEventListener('click', () => exportAs('bw'));
$('svg').addEventListener('click', () => exportAs('svg'));
$('share').hidden = !Android;
$('share').addEventListener('click', () => exportAs('png', true));
$('exportbtn').addEventListener('click', () => showTab('save'));

/* ---------- full view, zoom and pan ---------- */
let zs = 1, zx = 0, zy = 0;
const applyZoom = () => { art.style.transform = zs === 1 && !zx && !zy ? '' : `translate(${zx}px, ${zy}px) scale(${zs})`; };
const resetZoom = () => { zs = 1; zx = 0; zy = 0; applyZoom(); };
function setFull(on) {
  document.body.classList.toggle('full', on);
  $('exitfull').hidden = !on;
  resetZoom();
  requestAnimationFrame(fit);
}
$('full').addEventListener('click', () => setFull(true));
$('exitfull').addEventListener('click', () => setFull(false));
window.thresholdBack = () => {
  if (T.Editor && T.Editor.isOpen()) return T.Editor.back();
  if (sheet.open) { closeSheet(); return true; }
  if (pk.open) { closePicker(); return true; }
  if (document.body.classList.contains('full')) { setFull(false); return true; }
  if (zs !== 1) { resetZoom(); return true; }
  return false;
};
/* open dialogs close themselves on Escape */
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.target.matches('input, textarea') && !document.querySelector('dialog[open]')) window.thresholdBack(); });

const ptrs = new Map();
let g0 = null, lastTap = 0, hold = 0, holdAt = null;
const stageXY = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function gestureStart() {
  const p = [...ptrs.values()];
  if (p.length === 2) {
    g0 = { d: Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) || 1, m: [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2], s: zs, x: zx, y: zy };
  } else if (p.length === 1) g0 = { p: p[0], x: zx, y: zy, s: zs };
}
stage.addEventListener('pointerdown', e => {
  if (e.target.closest('button')) return;
  stage.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, stageXY(e));
  gestureStart();
  /* hold still on a symbol to read it */
  clearTimeout(hold);
  holdAt = ptrs.size === 1 && e.button === 0 ? [e.clientX, e.clientY] : null;
  if (holdAt) {
    hold = setTimeout(() => {
      const h = hitAt(holdAt[0], holdAt[1]);
      if (!h) return;
      ptrs.clear(); g0 = null; lastTap = 0;
      if (navigator.vibrate) navigator.vibrate(12);
      openHit(h);
    }, 520);
  }
});
stage.addEventListener('pointermove', e => {
  if (holdAt && Math.hypot(e.clientX - holdAt[0], e.clientY - holdAt[1]) > 10) { clearTimeout(hold); holdAt = null; }
  if (!ptrs.has(e.pointerId) || !g0) return;
  ptrs.set(e.pointerId, stageXY(e));
  const p = [...ptrs.values()];
  if (p.length === 2 && g0.d) {
    const d = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]), m = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2];
    zs = Math.min(8, Math.max(1, g0.s * d / g0.d));
    zx = m[0] - (g0.m[0] - g0.x) / g0.s * zs;
    zy = m[1] - (g0.m[1] - g0.y) / g0.s * zs;
    applyZoom();
  } else if (p.length === 1 && g0.p && zs > 1) {
    zx = g0.x + p[0][0] - g0.p[0];
    zy = g0.y + p[0][1] - g0.p[1];
    applyZoom();
  }
});
const endPtr = e => {
  clearTimeout(hold); holdAt = null;
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  gestureStart();
  if (!ptrs.size && e.type === 'pointerup') {
    const now = Date.now();
    if (now - lastTap < 300) { resetZoom(); lastTap = 0; } else lastTap = now;
  }
};
stage.addEventListener('pointerup', endPtr);
stage.addEventListener('pointercancel', endPtr);
/* a right click on a symbol opens it too */
stage.addEventListener('contextmenu', e => {
  e.preventDefault();
  const h = hitAt(e.clientX, e.clientY);
  if (h) openHit(h);
});
stage.addEventListener('wheel', e => {
  e.preventDefault();
  const [mx, my] = stageXY(e), s = Math.min(8, Math.max(1, zs * Math.exp(-e.deltaY * 0.0015)));
  zx = mx - (mx - zx) / zs * s;
  zy = my - (my - zy) / zs * s;
  zs = s;
  if (zs === 1) { zx = 0; zy = 0; }
  applyZoom();
}, { passive: false });

/* ---------- text on the door ---------- */
const MAXT = 4;
const texts = () => (st.texts || []).filter(t => t && t.text && t.text.trim());
const normT = x => x.toUpperCase().replace(/[^\p{L}\p{N}]+/gu, '');
const inscriptionNote = x => { const n = normT(x), i = T.INSCRIPTIONS.find(q => normT(q.text) === n); return i ? i.note : ''; };
const STYLES = [['gilded', 'Gilded'], ['ink', 'Ink'], ['outline', 'Outline']];
let textArmed = false;
function buildTextUI() {
  $('textui').innerHTML =
    '<p class="note">Words carved on the door. Bundled fonts turn into outlines, so they export as shapes.</p>' +
    '<div id="tcards"></div><button type="button" class="btn main" id="addtext">Add text</button>' +
    '<h2>Inscriptions</h2><p class="note">Tap one to add it. Its meaning shows on the Meaning tab.</p>' +
    `<div class="ideas">${T.INSCRIPTIONS.map((q, i) => `<button type="button" class="idea" data-idea="${i}" style="font-family:'${T.Fonts.family(q.font)}',serif">${esc(q.text)}</button>`).join('')}</div>` +
    '<h2>Your fonts</h2><p class="note">Add a .ttf, .otf or .woff font file. It stays on this device and joins the font list.</p>' +
    '<div id="ufonts"></div><button type="button" class="btn" id="addfont">Add a font file</button>' +
    '<input type="file" id="fontfile" accept=".ttf,.otf,.woff,font/ttf,font/otf,font/woff" hidden>';
}
function missingGlyphs(t) {
  const F = T.Fonts.get(t.font);
  if (!F) return false;
  for (const ch of t.text) if (ch.trim() && !F.font.hasChar(ch)) return true;
  return false;
}
function textCard(t, i) {
  const fonts = T.Fonts.list(), name = (fonts.find(f => f.id === t.font) || { name: 'Cinzel' }).name;
  return `<div class="tcard" data-i="${i}">` +
    `<div class="thead"><input type="text" class="tin" data-tf="text" value="${esc(t.text)}" maxlength="90" placeholder="Type the words" aria-label="Text ${i + 1}" autocomplete="off" spellcheck="false">` +
    `<button type="button" class="ico" data-tact="del" aria-label="Remove this text" title="Remove this text"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>` +
    `<fieldset class="seg"><legend>Where</legend><div class="row">${T.TEXT_PLACES.map(([p, l]) =>
      `<button type="button" data-tf="place" data-tv="${p}" aria-pressed="${t.place === p}">${esc(l)}</button>`).join('')}</div></fieldset>` +
    (t.place === 'pillars' ? '<p class="note">Put a slash between the words for each pillar, like JACHIN / BOAZ.</p>' : '') +
    (t.place === 'pillars' && !st.pillars ? '<p class="warn">The pillars are off. Turn them on in the Door tab.</p>' : '') +
    (t.place === 'step' && !st.steps ? '<p class="note">With no steps, the words sit on a threshold stone.</p>' : '') +
    `<fieldset class="seg"><legend>Font: ${esc(name)}</legend><div class="fonts">${fonts.map(f =>
      `<button type="button" class="fontbtn" data-tf="font" data-tv="${f.id}" aria-pressed="${t.font === f.id}"><b style="font-family:'${T.Fonts.family(f.id)}',serif">${esc(f.name)}</b><small>${esc(f.desc)}</small></button>`).join('')}</div></fieldset>` +
    (missingGlyphs(t) ? '<p class="note">This font has no letters for some of these characters, so Tiro Devanagari or the system font draws them.</p>' : '') +
    `<div class="rng"><label for="ts${i}">Size</label><output id="ts${i}-o">${Math.round((t.size || 1) * 100)}%</output><input type="range" id="ts${i}" data-tf="size" min="0.4" max="2" step="0.05" value="${t.size || 1}"></div>` +
    `<div class="rng"><label for="tl${i}">Letter spacing</label><output id="tl${i}-o">${Math.round((t.spacing ?? 0.1) * 100)}%</output><input type="range" id="tl${i}" data-tf="spacing" min="0" max="0.6" step="0.01" value="${t.spacing ?? 0.1}"></div>` +
    `<fieldset class="seg"><legend>Finish</legend><div class="row">${STYLES.map(([v, l]) =>
      `<button type="button" data-tf="style" data-tv="${v}" aria-pressed="${(t.style || 'gilded') === v}">${l}</button>`).join('')}</div></fieldset>` +
    '</div>';
}
function renderTexts() {
  if (!$('tcards')) return;
  const keep = document.activeElement && document.activeElement.closest && document.activeElement.closest('#tcards');
  if (keep && document.activeElement.matches('input[type=text]')) return;
  st.texts = st.texts || [];
  const scrolls = [...document.querySelectorAll('#tcards .fonts')].map(r => r.scrollLeft);
  $('tcards').innerHTML = st.texts.map(textCard).join('');
  /* keep each font row where it was, or show the chosen font */
  document.querySelectorAll('#tcards .fonts').forEach((row, i) => {
    if (scrolls[i] != null) { row.scrollLeft = scrolls[i]; return; }
    const on = row.querySelector('[aria-pressed=true]');
    if (on) row.scrollLeft = Math.max(0, on.offsetLeft - row.offsetLeft - 24);
  });
  $('addtext').disabled = st.texts.length >= MAXT;
  const uf = T.Fonts.list().filter(f => f.user);
  $('ufonts').innerHTML = uf.length ? uf.map(f => `<div class="ufont"><span style="font-family:'${T.Fonts.family(f.id)}',serif">${esc(f.name)}</span><button type="button" class="del" data-ufdel="${f.id}">Remove</button></div>`).join('') : '';
}
function addText(t) {
  st.texts = st.texts || [];
  if (st.texts.length >= MAXT) { toast('Four lines is the most. Remove one first.'); return false; }
  snap();
  const used = new Set(st.texts.map(x => x.place));
  st.texts.push(Object.assign({ text: '', font: 'cinzel', place: ['arch', 'step', 'tablet', 'caption', 'doors', 'pillars'].find(p => !used.has(p)) || 'arch', size: 1, spacing: 0.1, style: 'gilded' }, t));
  renderTexts(); draw();
  return true;
}
const textUI = $('p-text');
textUI.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const card = b.closest('.tcard'), i = card ? +card.dataset.i : -1;
  if (b.dataset.tf && card) {
    const k = b.dataset.tf, v = b.dataset.tv;
    if (st.texts[i][k] === v) return;
    snap(); st.texts[i][k] = v; renderTexts(); draw();
  } else if (b.dataset.tact === 'del' && card) {
    snap(); st.texts.splice(i, 1); renderTexts(); draw();
  } else if (b.id === 'addtext') {
    if (addText({})) { const ins = document.querySelectorAll('#tcards .tin'); if (ins.length) ins[ins.length - 1].focus(); }
  } else if (b.dataset.idea != null) {
    const q = T.INSCRIPTIONS[+b.dataset.idea];
    if (addText({ text: q.text, font: q.font, place: q.place })) toast('Added \u201c' + q.text + '\u201d');
  } else if (b.id === 'addfont') {
    $('fontfile').click();
  } else if (b.dataset.ufdel) {
    const id = b.dataset.ufdel;
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Tap again to remove'; return; }
    if ((st.texts || []).some(t => t.font === id)) { snap(); st.texts.forEach(t => { if (t.font === id) t.font = 'cinzel'; }); }
    T.Fonts.removeUser(id);
    renderTexts(); draw();
  }
});
textUI.addEventListener('input', e => {
  const el = e.target, card = el.closest('.tcard');
  if (!card || !el.dataset.tf) return;
  const i = +card.dataset.i, k = el.dataset.tf;
  if (k === 'text') {
    if (!textArmed) { snap(); textArmed = true; }
    st.texts[i].text = el.value;
  } else {
    if (!rangeArmed) { snap(); rangeArmed = true; }
    st.texts[i][k] = +el.value;
    const o = $(el.id + '-o');
    if (o) o.textContent = Math.round(+el.value * 100) + '%';
  }
  draw();
});
textUI.addEventListener('focusout', e => { if (e.target.matches('.tin')) textArmed = false; });
textUI.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.tin')) { e.preventDefault(); e.target.blur(); } });
textUI.addEventListener('change', async e => {
  if (e.target.id !== 'fontfile') return;
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const id = await T.Fonts.addUser(file), name = (T.Fonts.list().find(f => f.id === id) || {}).name || 'your font';
    renderTexts();
    toast('Added ' + name + '. Pick it in a text\u2019s font list.');
  } catch (err) { toast(err && err.message ? err.message : 'That font could not be added.'); }
});

/* ---------- pictures of your own ---------- */
let upTarget = null;
function uploadFor(target) {
  upTarget = target;
  const inp = $('imgfile');
  inp.value = '';
  inp.click();
}
$('imgfile').addEventListener('change', async e => {
  const file = e.target.files && e.target.files[0], tg = upTarget;
  upTarget = null;
  if (!file || !tg) return;
  toast('Adding your picture\u2026');
  let im;
  try { im = await T.Images.add(file); } catch (err) { toast(err.message || 'That picture could not be added.'); return; }
  pkMine = '';
  const P = T.PALETTES.find(p => p.id === st.palette), lineArt = st.art || (P && P.art);
  let msg = im.temp ? 'Added for now, but this browser cannot keep pictures: it will be gone when you close it.' : '';
  snap();
  if (tg.kind === 'beyond') { st.beyondImg = im.id; st.beyond = 'image'; msg = msg || 'Your picture is beyond the door now'; }
  else if (tg.kind === 'sky') { st.skyImg = im.id; msg = msg || (lineArt ? 'Added. Line art leaves the sky picture out: turn line art off to see it.' : 'Your picture is in the sky now'); }
  else if (st[tg.k].length < MAX) { addSym(tg.k, im.id); msg = msg || `Added ${im.name} to ${T.SLOTS[tg.k].n.replace(/^[A-Z]/, c => c.toLowerCase())}`; }
  else msg = msg || `Kept under My pictures. ${T.SLOTS[tg.k].n} is full, so it was not added there.`;
  if (pk.open) { buildPicker(); filterPicker(); }
  syncUI(); draw();
  /* from the place card, open it straight away to name it */
  if (tg.kind === 'place' && st[tg.k][st[tg.k].length - 1] === im.id) openSheet({ k: tg.k, i: st[tg.k].length - 1, from: 'list' });
  toast(msg);
});

/* ---------- toast ---------- */
let tt = 0;
function toast(msg) {
  const el = $('toast');
  /* over an open dialog, the message shows inside it */
  const host = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
  if (el.parentNode !== host) host.appendChild(el);
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(tt);
  tt = setTimeout(() => el.classList.remove('on'), 2600);
}

/* ---------- boot ---------- */
Object.entries(C).forEach(([tab, list]) => { $('p-' + tab).innerHTML = list.map(controlHTML).join(''); });
$('reseed').addEventListener('click', () => { snap(); st.seed = Math.floor(Math.random() * 1e6); draw(); });
buildSymUI();
buildTextUI();

function start(data) {
  const saved = data && data.st ? data.st : store.get(KEY, null);
  st = fresh(saved || {});
  if (data && data.tab) activeTab = data.tab;
  syncUI();
  showTab(store.get(TAB, activeTab) || 'form');
  draw();
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ st, tab: activeTab }));
const whenPics = fn => d => Promise.race([T.Images.ready, new Promise(r => setTimeout(r, 4000))]).then(() => fn(d));
if (hot && hot.ready) hot.ready(whenPics(start)); else whenPics(start)((hot && hot.data) || {});
}
