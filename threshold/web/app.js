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
const fresh = (over = {}) => {
  const s = Object.assign(clone(T.DEFAULT), clone(over || {}));
  s.guides = Object.assign(clone(T.DEFAULT.guides), (over && over.guides) || {});
  return s;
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
    { k: 'band', t: 'seg', label: 'Frame ornament', opts: [['none', 'None'], ['stars', 'Stars'], ['phases', 'Moon phases'], ['swirls', 'Tadpole swirls'], ['lotus', 'Lotus petals'], ['nakshatra', '27 nakshatras'], ['nagas', 'Twin nagas'], ['beads', 'Beads']] },
    { k: 'lintel', t: 'seg', label: 'Above the door', opts: [['none', 'Nothing'], ['keystone', 'Keystone'], ['navagraha', 'Nine grahas']] },
    { k: 'pillars', t: 'toggle', label: 'Sun and moon pillars' },
    { k: 'serpents', t: 'seg', label: 'Serpents', opts: [['none', 'None'], ['kundalini', 'Kundalini up the doors'], ['pillars', 'Coiled round the pillars']] },
    { k: 'leaves', t: 'seg', label: 'Doors', opts: [['none', 'Open archway'], ['plain', 'Plain'], ['panels', 'Panelled'], ['studs', 'Studded']] },
    { k: 'open', t: 'range', label: 'Doors open', min: 0, max: 1, step: 0.01, fmt: pct },
    { k: 'beyond', t: 'seg', label: 'Beyond the door', opts: [['stars', 'Night sky'], ['river', 'Long river'], ['light', 'Light'], ['void', 'Void'], ['infinite', 'Door in a door']] },
    { k: 'steps', t: 'range', label: 'Steps up to the door', min: 0, max: 6, step: 1 },
    { k: 'floor', t: 'toggle', label: 'Checkered floor' }
  ],
  symbols: [
    { k: 'crown', t: 'chips', label: 'Crown, above the door', opts: T.SYMBOLS, icon: k => T.symIcon(k) },
    { k: 'heart', t: 'chips', label: 'On the doors (it splits as they open)', opts: T.SYMBOLS, icon: k => T.symIcon(k) },
    { k: 'points', t: 'range', label: 'Star points', min: 5, max: 12, step: 1 },
    { k: 'rays', t: 'range', label: 'Rays behind the door', min: 0, max: 48, step: 2 }
  ],
  sky: [
    { k: 'stars', t: 'range', label: 'Stars', min: 0, max: 1, step: 0.01, fmt: pct },
    { k: 'constellations', t: 'toggle', label: 'Constellation lines' },
    { k: 'milky', t: 'toggle', label: 'Milky Way, the river of the sky' },
    { k: 'luminaries', t: 'toggle', label: 'Sun and moon in the sky' },
    { k: 'phases', t: 'toggle', label: 'Arc of moon phases' },
    { k: 'wheel', t: 'seg', label: 'Star wheel behind the door', opts: [['none', 'None'], ['rashi', '12 rashis (zodiac)'], ['nakshatra', '27 nakshatras']] },
    { k: 'sunLeft', t: 'toggle', label: 'Sun on the left, moon on the right' },
    { t: 'btn', id: 'reseed', label: 'Scatter new stars' }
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
    { k: 'aspect', t: 'seg', label: 'Canvas', opts: [['portrait', 'Print 5 : 7'], ['tall', 'Phone 9 : 16'], ['square', 'Square']] }
  ]
};

function controlHTML(c) {
  const id = c.k ? 'c-' + c.k.replace('.', '-') : '';
  switch (c.t) {
    case 'chips':
      return `<fieldset class="chips" data-k="${c.k}"><legend>${esc(c.label)}</legend><div class="grid">${c.opts.map(([v, l]) =>
        `<button type="button" class="chip" data-v="${v}" aria-pressed="false">${c.icon(v)}<span>${esc(l)}</span></button>`).join('')}</div></fieldset>`;
    case 'seg':
      return `<fieldset class="seg" data-k="${c.k}"><legend>${esc(c.label)}</legend><div class="row">${c.opts.map(([v, l]) =>
        `<button type="button" data-v="${v}" aria-pressed="false">${esc(l)}</button>`).join('')}</div></fieldset>`;
    case 'range':
      return `<div class="rng"><label for="${id}">${esc(c.label)}</label><output id="${id}-o" for="${id}"></output><input type="range" id="${id}" data-k="${c.k}" min="${c.min}" max="${c.max}" step="${c.step}"></div>`;
    case 'toggle':
      return `<label class="tog" for="${id}"><input type="checkbox" id="${id}" data-k="${c.k}"><span>${esc(c.label)}</span></label>`;
    case 'pal':
      return `<fieldset class="pals" data-k="${c.k}"><legend>${esc(c.label)}</legend><div class="grid2">${T.PALETTES.map(p =>
        `<button type="button" class="pal" data-v="${p.id}" aria-pressed="false"><span class="sw">${[p.skyLuna, p.stone, p.line, p.sol, p.luna].map(col => `<i style="background:${col}"></i>`).join('')}</span><span>${esc(p.name)}</span></button>`).join('')}</div></fieldset>`;
    case 'btn':
      return `<button type="button" class="btn" id="${c.id}">${esc(c.label)}</button>`;
    case 'note':
      return `<p class="note">${esc(c.text)}</p>`;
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
function undo() { if (!past.length) return; future.push(clone(st)); st = past.pop(); syncUI(); draw(); }
function redo() { if (!future.length) return; past.push(clone(st)); st = future.pop(); syncUI(); draw(); }
function syncUndo() { $('undo').disabled = !past.length; $('redo').disabled = !future.length; }

function makeName(s) {
  const r = T.rng(s.seed * 7 + 3), N = T.NAMES, pick = a => a[Math.floor(r() * a.length)];
  const adj = s.polarity < 0.35 ? N.sol : s.polarity > 0.65 ? N.luna : N.union;
  const kind = pick(N.kind), noun = s.crown !== 'none' ? N.noun[s.crown] : N.beyond[s.beyond];
  return `The ${s.arch === 'moongate' ? 'Moon Gate' : kind} of the ${pick(adj)} ${noun}`;
}

/* ---------- drawing ---------- */
const stage = $('stage'), art = $('art');
let raf = 0;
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
    art.innerHTML = T.render(st);
    fit();
    if (document.activeElement !== $('name')) { $('name').value = st.name; fitName(); }
    if (activeTab === 'meaning') renderMeaning();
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
  $('polarity').value = Math.round(st.polarity * 100);
  syncPolarity();
  const P = T.PALETTES.find(p => p.id === st.palette);
  $('c-art').disabled = !!(P && P.art);
}
function syncPolarity() {
  const v = Math.round(st.polarity * 100);
  $('polout').textContent = v >= 45 && v <= 55 ? 'Union' : v < 45 ? `Solar ${100 - v}%` : `Lunar ${v}%`;
}

/* ---------- panel events ---------- */
const panel = $('panel');
let rangeArmed = false;
panel.addEventListener('click', e => {
  const b = e.target.closest('button[data-v]');
  if (b) {
    const k = b.closest('[data-k]').dataset.k;
    if (String(getK(k)) === b.dataset.v) return;
    snap();
    setK(k, b.dataset.v);
    if (k === 'palette') { const P = T.PALETTES.find(p => p.id === b.dataset.v); if (P && P.art) st.art = true; }
    syncUI(); draw();
  }
});
panel.addEventListener('input', e => {
  const el = e.target;
  if (el.type !== 'range' || !el.dataset.k) return;
  if (!rangeArmed) { snap(); rangeArmed = true; }
  setK(el.dataset.k, +el.value);
  const o = $(el.id + '-o');
  if (o) o.textContent = fmtOf(el.dataset.k)(+el.value);
  draw();
});
panel.addEventListener('change', e => {
  const el = e.target;
  if (el.type === 'range') { rangeArmed = false; return; }
  if (el.type === 'checkbox' && el.dataset.k) { snap(); setK(el.dataset.k, el.checked); draw(); }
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
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.target.id === 'name') return;
  e.preventDefault();
  if (e.shiftKey) redo(); else undo();
});

/* Shuffle: a new door from the same palette and canvas. */
$('shuffle').addEventListener('click', () => {
  snap();
  const r = T.rng((Date.now() ^ (Math.random() * 1e9)) >>> 0), pick = a => a[Math.floor(r() * a.length)];
  const syms = T.SYMBOLS.map(s => s[0]).filter(k => k !== 'none');
  Object.assign(st, {
    seed: Math.floor(r() * 1e6), polarity: Math.round(r() * 100) / 100, arch: pick(T.ARCHES)[0],
    ratio: pick(Object.keys(T.RATIOS)), frames: 1 + Math.floor(r() * 5),
    band: pick(['none', 'stars', 'phases', 'swirls', 'lotus', 'nakshatra', 'nagas', 'beads']),
    lintel: pick(['none', 'keystone', 'keystone', 'navagraha']), pillars: r() < 0.7,
    serpents: pick(['none', 'none', 'kundalini', 'pillars']), leaves: pick(['none', 'plain', 'panels', 'studs']),
    open: Math.round(r() * 80) / 100, beyond: pick(['stars', 'river', 'light', 'void', 'infinite']),
    crown: pick(syms), heart: r() < 0.25 ? 'none' : pick(syms), points: 5 + Math.floor(r() * 8),
    rays: pick([0, 12, 16, 24, 32, 40]), steps: Math.floor(r() * 5), floor: r() < 0.5,
    milky: r() < 0.35, phases: r() < 0.45, wheel: pick(['none', 'none', 'rashi', 'nakshatra']),
    luminaries: r() < 0.7, constellations: r() < 0.6, nameLocked: false
  });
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
  store.set(TAB, t);
}
$('tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });

/* ---------- meaning ---------- */
function renderMeaning() {
  const N = T.NOTES, items = [], lab = (list, k) => (list.find(x => x[0] === k) || [k, k])[1];
  const pk = st.polarity < 0.45 ? 'sol' : st.polarity > 0.55 ? 'luna' : 'union';
  items.push(N.polarity[pk]);
  items.push([lab(T.ARCHES, st.arch) + ' arch', N.arch[st.arch]]);
  const symNote = k => (k === 'star' ? N.star[st.points] || N.symbol.star : N.symbol[k]);
  if (st.crown !== 'none') items.push(['Crown: ' + lab(T.SYMBOLS, st.crown), symNote(st.crown)]);
  if (st.heart !== 'none' && st.heart !== st.crown) items.push(['On the doors: ' + lab(T.SYMBOLS, st.heart), symNote(st.heart)]);
  if (st.pillars) items.push(['Pillars', N.pillars]);
  if (st.serpents !== 'none') items.push(['Serpents', N.serpents[st.serpents]]);
  if (st.frames > 0 && st.band !== 'none') items.push(['Frame', N.band[st.band]]);
  if (st.lintel === 'navagraha' || (st.lintel === 'keystone' && ['round', 'pointed', 'lancet', 'horseshoe', 'ogee', 'trefoil'].includes(st.arch))) items.push([st.lintel === 'navagraha' ? 'Lintel' : 'Keystone', N.lintel[st.lintel]]);
  if (st.leaves === 'none' || st.open > 0.05) items.push(['Beyond', N.beyond[st.beyond]]);
  if (st.steps > 0) items.push(['Steps', N.steps]);
  if (st.floor) items.push(['Floor', N.floor]);
  if (st.milky) items.push(['Milky Way', N.milky]);
  if (st.wheel !== 'none') items.push(['Star wheel', N.wheel[st.wheel]]);
  if (st.phases) items.push(['Moon phases', N.phases]);
  if (st.luminaries) items.push(['Sun and moon', N.luminaries]);
  $('meaning').innerHTML = items.filter(i => i && i[1]).map(([h, p]) => `<article><h3>${esc(h)}</h3><p>${esc(p)}</p></article>`).join('');
}

/* ---------- saved designs ---------- */
function thumb(s) { return T.render(fresh(s)); }
function renderGalleries() {
  const mine = store.get(SAVED, []);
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
async function rasterize(state, scale) {
  const [w, h] = T.size(state), W = Math.round(w * scale), H = Math.round(h * scale);
  const url = URL.createObjectURL(new Blob([T.render(state, { size: [W, H] })], { type: 'image/svg+xml' }));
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
      await deliver(new Blob([T.render(st)], { type: 'image/svg+xml' }), fileBase() + '.svg', 'image/svg+xml', share);
    } else if (kind === 'bw') {
      const s = clone(st);
      s.palette = 'vellum'; s.art = true;
      await deliver(await canvasBlob(toBinary(await rasterize(s, 3))), fileBase() + '-black-white.png', 'image/png', share);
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
  if (document.body.classList.contains('full')) { setFull(false); return true; }
  if (zs !== 1) { resetZoom(); return true; }
  return false;
};
document.addEventListener('keydown', e => { if (e.key === 'Escape') window.thresholdBack(); });

const ptrs = new Map();
let g0 = null, lastTap = 0;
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
});
stage.addEventListener('pointermove', e => {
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
stage.addEventListener('wheel', e => {
  e.preventDefault();
  const [mx, my] = stageXY(e), s = Math.min(8, Math.max(1, zs * Math.exp(-e.deltaY * 0.0015)));
  zx = mx - (mx - zx) / zs * s;
  zy = my - (my - zy) / zs * s;
  zs = s;
  if (zs === 1) { zx = 0; zy = 0; }
  applyZoom();
}, { passive: false });

/* ---------- toast ---------- */
let tt = 0;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(tt);
  tt = setTimeout(() => el.classList.remove('on'), 2600);
}

/* ---------- boot ---------- */
Object.entries(C).forEach(([tab, list]) => { $('p-' + tab).innerHTML = list.map(controlHTML).join(''); });
$('reseed').addEventListener('click', () => { snap(); st.seed = Math.floor(Math.random() * 1e6); draw(); });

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
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
}
