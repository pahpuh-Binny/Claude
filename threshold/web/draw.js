'use strict';
/* Threshold: draw your own symbols with a straightedge, a compass and
   sacred-geometry guides, like a small drafting table.
   A symbol lives in a box from -100 to 100 round its centre. It is a list of
   shapes, repeated round the centre and mirrored as the person chooses. */
(() => {
const T = window.T;
const LIB = 'threshold.symbols.v1', PREF = 'threshold.editor.v1';
const TAU = Math.PI * 2, PI = Math.PI, R3 = Math.sqrt(3);
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clone = o => JSON.parse(JSON.stringify(o));
const r2 = n => Math.round(n * 100) / 100;
const rp = p => [r2(p[0]), r2(p[1])];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ang = (c, p) => Math.atan2(p[1] - c[1], p[0] - c[0]);
const norm = a => ((a % TAU) + TAU) % TAU;
const wrap = a => norm(a + PI) - PI;
const polar = (c, r, a) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
const n1 = v => (Math.round(v * 10) / 10).toString();

/* ---------- the library of drawn symbols ---------- */
function readLib() { try { const v = JSON.parse(localStorage.getItem(LIB) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function sync() { T.MY = {}; readLib().forEach(d => { if (d && d.id) T.MY[d.id] = d; }); }
sync();
T.mySymbols = readLib;
T.removeSymbol = id => { localStorage.setItem(LIB, JSON.stringify(readLib().filter(d => d.id !== id))); sync(); };

/* ---------- geometry for snapping ----------
   A primitive is a segment {k:'s', a, b} or a circle {k:'c', c, r}, which is
   an arc when it has a0 (start angle), span and cw (sweep direction). */
const onArc = (c, p) => {
  if (c.span == null) return true;
  const t = Math.atan2(p[1] - c.c[1], p[0] - c.c[0]), d = c.cw ? norm(t - c.a0) : norm(c.a0 - t);
  return d <= c.span + 1e-4 || d >= TAU - 1e-4;
};
function segSeg(p, q) {
  const r = [p.b[0] - p.a[0], p.b[1] - p.a[1]], s = [q.b[0] - q.a[0], q.b[1] - q.a[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return [];
  const w = [q.a[0] - p.a[0], q.a[1] - p.a[1]], t = (w[0] * s[1] - w[1] * s[0]) / den, u = (w[0] * r[1] - w[1] * r[0]) / den;
  return t < -1e-6 || t > 1 + 1e-6 || u < -1e-6 || u > 1 + 1e-6 ? [] : [[p.a[0] + t * r[0], p.a[1] + t * r[1]]];
}
function segCirc(s, c) {
  const d = [s.b[0] - s.a[0], s.b[1] - s.a[1]], fx = s.a[0] - c.c[0], fy = s.a[1] - c.c[1];
  const A = d[0] * d[0] + d[1] * d[1], B = 2 * (fx * d[0] + fy * d[1]), C = fx * fx + fy * fy - c.r * c.r;
  let disc = B * B - 4 * A * C;
  if (disc < 0 || A < 1e-12) return [];
  disc = Math.sqrt(disc);
  const out = [];
  for (const t of [(-B - disc) / (2 * A), (-B + disc) / (2 * A)]) {
    if (t < -1e-6 || t > 1 + 1e-6) continue;
    const p = [s.a[0] + t * d[0], s.a[1] + t * d[1]];
    if (onArc(c, p)) out.push(p);
  }
  return out;
}
function circCirc(a, b) {
  const dx = b.c[0] - a.c[0], dy = b.c[1] - a.c[1], d = Math.hypot(dx, dy);
  if (d < 1e-9 || d > a.r + b.r + 1e-6 || d < Math.abs(a.r - b.r) - 1e-6) return [];
  const x = (d * d + a.r * a.r - b.r * b.r) / (2 * d), h = Math.sqrt(Math.max(0, a.r * a.r - x * x));
  const mx = a.c[0] + dx * x / d, my = a.c[1] + dy * x / d;
  const pts = h < 1e-6 ? [[mx, my]] : [[mx - dy * h / d, my + dx * h / d], [mx + dy * h / d, my - dx * h / d]];
  return pts.filter(p => onArc(a, p) && onArc(b, p));
}
function cross(p, q) {
  if (p.k === 's' && q.k === 's') return segSeg(p, q);
  if (p.k === 's') return segCirc(p, q);
  if (q.k === 's') return segCirc(q, p);
  return circCirc(p, q);
}
function nearestOn(pr, p) {
  if (pr.k === 's') {
    const d = [pr.b[0] - pr.a[0], pr.b[1] - pr.a[1]], L = d[0] * d[0] + d[1] * d[1];
    if (L < 1e-12) return pr.a;
    const t = Math.max(0, Math.min(1, ((p[0] - pr.a[0]) * d[0] + (p[1] - pr.a[1]) * d[1]) / L));
    return [pr.a[0] + t * d[0], pr.a[1] + t * d[1]];
  }
  const dx = p[0] - pr.c[0], dy = p[1] - pr.c[1], L = Math.hypot(dx, dy);
  if (L < 1e-9) return null;
  const q = [pr.c[0] + dx / L * pr.r, pr.c[1] + dy / L * pr.r];
  return onArc(pr, q) ? q : null;
}
const seg = (a, b) => ({ k: 's', a, b });
const chain = (pts, closed) => {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) out.push(seg(pts[i], pts[i + 1]));
  if (closed && pts.length > 2) out.push(seg(pts[pts.length - 1], pts[0]));
  return out;
};
const qAt = (sh, t) => [(1 - t) * (1 - t) * sh.a[0] + 2 * (1 - t) * t * sh.q[0] + t * t * sh.b[0], (1 - t) * (1 - t) * sh.a[1] + 2 * (1 - t) * t * sh.q[1] + t * t * sh.b[1]];
function ngonInfo(sh) {
  const R = dist(sh.c, sh.v), rot = ang(sh.c, sh.v), n = Math.max(3, Math.min(24, sh.n | 0));
  const k = Math.max(1, Math.min(sh.k | 0, Math.floor((n - 1) / 2) || 1));
  return { n, k, V: Array.from({ length: n }, (_, i) => polar(sh.c, R, rot + i * TAU / n)) };
}
function primsOf(sh) {
  switch (sh.t) {
    case 'line': return [seg(sh.a, sh.b)];
    case 'circle': return [{ k: 'c', c: sh.c, r: sh.r }];
    case 'arc': return [{ k: 'c', c: sh.c, r: sh.r, a0: sh.a0, span: sh.cw ? norm(sh.a1 - sh.a0) : norm(sh.a0 - sh.a1), cw: sh.cw }];
    case 'curve': return chain(Array.from({ length: 25 }, (_, i) => qAt(sh, i / 24)), false);
    case 'poly': return chain(sh.pts, sh.closed);
    case 'ngon': { const { n, k, V } = ngonInfo(sh); return V.map((p, i) => seg(p, V[(i + k) % n])); }
    case 'spiral': return chain(T.spiralPts(sh).filter((p, i, a) => i % 4 === 0 || i === a.length - 1), false);
    case 'pen': return chain(sh.pts, sh.closed);
    default: return [];
  }
}
function keyPts(sh) {
  const P = (p, kind) => ({ p, kind });
  switch (sh.t) {
    case 'line': return [P(sh.a, 'end'), P(sh.b, 'end'), P([(sh.a[0] + sh.b[0]) / 2, (sh.a[1] + sh.b[1]) / 2], 'mid')];
    case 'circle': return [P(sh.c, 'centre')].concat([0, 1, 2, 3].map(i => P(polar(sh.c, sh.r, i * PI / 2), 'end')));
    case 'arc': {
      const span = sh.cw ? norm(sh.a1 - sh.a0) : norm(sh.a0 - sh.a1), mid = sh.a0 + (sh.cw ? 1 : -1) * span / 2;
      return [P(sh.c, 'centre'), P(polar(sh.c, sh.r, sh.a0), 'end'), P(polar(sh.c, sh.r, sh.a1), 'end'), P(polar(sh.c, sh.r, mid), 'mid')];
    }
    case 'curve': return [P(sh.a, 'end'), P(sh.b, 'end'), P(qAt(sh, 0.5), 'mid')];
    case 'poly': return sh.pts.map(p => P(p, 'end')).concat(chain(sh.pts, sh.closed).map(s => P([(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2], 'mid')));
    case 'ngon': return [P(sh.c, 'centre')].concat(ngonInfo(sh).V.map(p => P(p, 'end')));
    case 'spiral': return [P(sh.c, 'centre'), P(sh.v, 'end')];
    case 'pen': return sh.pts.length ? [P(sh.pts[0], 'end'), P(sh.pts[sh.pts.length - 1], 'end')] : [];
    default: return [];
  }
}
/* Copies made by the symmetry: rotate round the centre, mirror left to right first. */
const tp = (p, phi, m) => { const x = m ? -p[0] : p[0], y = p[1], c = Math.cos(phi), s = Math.sin(phi); return [x * c - y * s, x * s + y * c]; };
function tprim(pr, phi, m) {
  if (pr.k === 's') return { k: 's', a: tp(pr.a, phi, m), b: tp(pr.b, phi, m), o: pr.o };
  const q = { k: 'c', c: tp(pr.c, phi, m), r: pr.r, o: pr.o };
  if (pr.span != null) { q.a0 = (m ? PI - pr.a0 : pr.a0) + phi; q.span = pr.span; q.cw = m ? !pr.cw : pr.cw; }
  return q;
}
function dedupe(pts) {
  const seen = new Map();
  pts.forEach(q => {
    if (Math.abs(q.p[0]) > 140 || Math.abs(q.p[1]) > 140) return;
    const key = Math.round(q.p[0] * 8) + ',' + Math.round(q.p[1] * 8), old = seen.get(key);
    if (!old || RANK[q.kind] > RANK[old.kind]) seen.set(key, q);
  });
  return [...seen.values()];
}
const RANK = { guide: 1, x: 2, mid: 3, end: 4, centre: 5 };

/* ---------- state ---------- */
const DEF_PREF = { tool: 'line', con: false, fill: 'none', w: 1, sn: 6, sk: 1, cw: true, turns: 3,
  polar: true, div: 12, flower: false, fr: 33.333, square: false, vesica: false, snap: true };
let pref = DEF_PREF;
try { pref = Object.assign({}, DEF_PREF, JSON.parse(localStorage.getItem(PREF) || '{}')); } catch (e) { /* defaults */ }
const savePref = () => { try { localStorage.setItem(PREF, JSON.stringify(pref)); } catch (e) { /* storage blocked */ } };

let def = null, orig = '', hist = [], fut = [], draft = null, dragging = false, mark = null;
let ctx = null, K = null, sky = '#000', G = null, S = null, armed = 0, view = { x: 0, y: 0, h: 110 };
const SC = 0.84; /* draw lines as heavy as they look above the door */

const TOOLS = [
  ['line', 'Line', '<path d="M4 20 20 4"/><circle cx="4" cy="20" r="1.6" class="f"/><circle cx="20" cy="4" r="1.6" class="f"/>'],
  ['circle', 'Circle', '<circle cx="12" cy="12" r="8.5"/><path d="M12 12h8.5"/><circle cx="12" cy="12" r="1.4" class="f"/>'],
  ['arc', 'Arc', '<path d="M3.5 16a8.5 8.5 0 0 1 17 0"/><path d="M12 16 3.5 16M12 16l7-4.8" class="th"/><circle cx="12" cy="16" r="1.4" class="f"/>'],
  ['curve', 'Curve', '<path d="M3 19C8 2 16 2 21 19"/>'],
  ['poly', 'Polygon', '<path d="M4 18 7 5l10 2 4 11Z"/>'],
  ['ngon', 'Star', '<path d="m12 2.5 2.6 6.6 7 .3-5.5 4.4 1.9 6.8L12 16.7l-5.9 3.9L8 13.8 2.5 9.4l7-.3Z"/>'],
  ['spiral', 'Spiral', '<path d="M12 12.5c0-1 1.6-1.3 2-.2.6 1.6-1.4 3-3 2.3-2.4-1-2.3-4.3-.3-5.6 2.7-1.8 6.4-.2 7 2.9.8 4-2.6 7.4-6.5 7-5-.5-7.5-6-5.4-10.3C7.6 4.6 12 3 15.8 4"/>'],
  ['pen', 'Freehand', '<path d="M3 15c3-6 5-8 7-5s1 7 4 6 3-9 7-10"/>'],
  ['erase', 'Erase', '<path d="m14.5 4.5 5 5-9 9h-5l-2.5-2.5Z"/><path d="M9 10l5 5M12 18.5h8"/>']
];
const FILLS = [['none', 'No fill'], ['sol', 'Sun'], ['luna', 'Moon'], ['metal', 'Metal'], ['dark', 'Dark'], ['glow', 'Glow'], ['stone', 'Stone']];
const HINT = {
  line: 'Drag from one point to another. The line locks to steps of 15\u00b0.',
  circle: 'Press on the centre and drag out to the radius, like a compass.',
  arc: ['Press on the centre and drag out to where the arc starts.', 'Now drag round the circle to where the arc ends.'],
  curve: ['Drag from where the curve starts to where it ends.', 'Now drag to bend it.'],
  poly: 'Tap each corner. Tap the first corner again to close the shape.',
  ngon: 'Press on the centre and drag out to one point.',
  spiral: 'Press on the centre and drag out to where the golden spiral ends.',
  pen: 'Draw freely. End where you began to close the shape.',
  erase: 'Tap a line to remove it, with all its copies.'
};

/* ---------- the panel ---------- */
const segRow = (key, opts, attr = 'data-o') => `<div class="row">${opts.map(([v, l]) => `<button type="button" ${attr}="${key}" data-ov='${JSON.stringify(v)}' aria-pressed="false">${esc(l)}</button>`).join('')}</div>`;
function build() {
  const el = document.createElement('div');
  el.id = 'editor';
  el.className = 'editor';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'Draw a symbol');
  el.innerHTML = `
<header class="etop">
  <button type="button" class="ico" id="ed-close" aria-label="Close without saving" title="Close without saving"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
  <input id="ed-name" type="text" maxlength="40" placeholder="Name your symbol" aria-label="Name of the symbol" autocomplete="off">
  <button type="button" class="ico" id="ed-undo" aria-label="Undo" title="Undo"><svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></button>
  <button type="button" class="ico" id="ed-redo" aria-label="Redo" title="Redo"><svg viewBox="0 0 24 24"><path d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg></button>
  <button type="button" class="btn main" id="ed-done">Done</button>
</header>
<div class="ecanvas" id="ed-stage">
  <svg id="ed-svg" viewBox="-110 -110 220 220" aria-label="Drawing area"><g id="ed-bg"></g><g id="ed-guides"></g><g id="ed-sym" stroke-linejoin="round" stroke-linecap="round"></g><g id="ed-draft" stroke-linejoin="round" stroke-linecap="round"></g><g id="ed-mark"></g></svg>
  <div class="ehint"><span id="ed-tip"></span><span id="ed-read"></span><span id="ed-acts"></span></div>
  <button type="button" class="pill" id="ed-fit" hidden>Fit the view</button>
</div>
<nav class="etools" id="ed-tools" aria-label="Drawing tools">${TOOLS.map(([id, l, ic]) =>
  `<button type="button" data-tool="${id}" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true">${ic}</svg><span>${l}</span></button>`).join('')}</nav>
<div class="eopts" id="ed-opts">
  <fieldset class="seg"><legend>Draw as</legend>${segRow('con', [[false, 'Ink'], [true, 'Construction line (not printed)']])}</fieldset>
  <div id="ed-o-ngon">
    <div class="rng"><label for="ed-sn">Points</label><output id="ed-sn-o"></output><input type="range" id="ed-sn" min="3" max="16" step="1"></div>
    <fieldset class="seg"><legend>Shape</legend><div class="row" id="ed-sk"></div></fieldset>
  </div>
  <div id="ed-o-spiral">
    <fieldset class="seg"><legend>Turns</legend>${segRow('turns', [[1, '1'], [2, '2'], [3, '3'], [4, '4']])}</fieldset>
    <fieldset class="seg"><legend>Direction, from the centre out</legend>${segRow('cw', [[true, 'Clockwise'], [false, 'Anticlockwise']])}</fieldset>
  </div>
  <fieldset class="seg" id="ed-o-fill"><legend>Fill, for closed shapes</legend><div class="row">${FILLS.map(([v, l]) =>
    `<button type="button" data-o="fill" data-ov='"${v}"' aria-pressed="false" class="swb"><i data-sw="${v}"></i>${esc(l)}</button>`).join('')}</div></fieldset>
  <fieldset class="seg"><legend>Line weight</legend>${segRow('w', [[0.55, 'Fine'], [1, 'Normal'], [1.7, 'Bold']])}</fieldset>
  <h2>Symmetry</h2>
  <fieldset class="seg"><legend>Repeat round the centre</legend>${segRow('n', [[1, 'Off'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [7, '7'], [8, '8'], [9, '9'], [12, '12']], 'data-d')}</fieldset>
  <label class="tog" for="ed-mirror"><input type="checkbox" id="ed-mirror"><span>Mirror left and right</span></label>
  <h2>Guides</h2>
  <label class="tog" for="ed-g-polar"><input type="checkbox" id="ed-g-polar" data-g="polar"><span>Compass rose: rings and rays</span></label>
  <fieldset class="seg" id="ed-div"><legend>Rays</legend>${segRow('div', [[6, '6'], [8, '8'], [10, '10'], [12, '12'], [16, '16'], [24, '24']])}</fieldset>
  <label class="tog" for="ed-g-flower"><input type="checkbox" id="ed-g-flower" data-g="flower"><span>Flower of life</span></label>
  <fieldset class="seg" id="ed-fr"><legend>Circles</legend>${segRow('fr', [[50, 'Seed, 7'], [33.333, 'Flower, 19'], [25, 'Fruit, 37']])}</fieldset>
  <label class="tog" for="ed-g-vesica"><input type="checkbox" id="ed-g-vesica" data-g="vesica"><span>Vesica piscis</span></label>
  <label class="tog" for="ed-g-square"><input type="checkbox" id="ed-g-square" data-g="square"><span>Square grid</span></label>
  <label class="tog" for="ed-g-snap"><input type="checkbox" id="ed-g-snap" data-g="snap"><span>Snap to centres, ends and crossings</span></label>
  <h2>Meaning</h2>
  <textarea id="ed-note" rows="3" maxlength="400" placeholder="What this symbol means to you. It shows on the Meaning tab." aria-label="Meaning of the symbol"></textarea>
  <button type="button" class="btn" id="ed-clear">Clear the drawing</button>
</div>`;
  document.body.appendChild(el);
  wire();
}

/* ---------- caches: guides, and what the shapes offer to snap to ---------- */
function buildGuides() {
  const prims = [], pts = [{ p: [0, 0], kind: 'centre' }];
  const add = (pr, g) => { pr.g = g; prims.push(pr); };
  add({ k: 'c', c: [0, 0], r: 100 }, 'edge');
  if (pref.polar) {
    for (let i = 0; i < pref.div; i++) { const a = -PI / 2 + i * TAU / pref.div; add(seg([0, 0], polar([0, 0], 100, a)), 'polar'); }
    [25, 50, 75].forEach(r => add({ k: 'c', c: [0, 0], r }, 'polar'));
  }
  if (pref.flower) {
    const fr = pref.fr, N = Math.round(100 / fr) - 1;
    for (let q = -N; q <= N; q++) for (let r = -N; r <= N; r++) {
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) > N) continue;
      const c = [fr * r * R3 / 2, fr * (q + r / 2)];
      add({ k: 'c', c, r: fr }, 'flower');
      pts.push({ p: c, kind: 'guide' });
    }
  }
  if (pref.vesica) {
    add({ k: 'c', c: [-25, 0], r: 50 }, 'vesica'); add({ k: 'c', c: [25, 0], r: 50 }, 'vesica');
    add(seg([0, -100], [0, 100]), 'vesica'); add(seg([-100, 0], [100, 0]), 'vesica');
    add(seg([-25, 0], [0, -25 * R3]), 'vesica'); add(seg([25, 0], [0, -25 * R3]), 'vesica');
    add(seg([-25, 0], [0, 25 * R3]), 'vesica'); add(seg([25, 0], [0, 25 * R3]), 'vesica');
  }
  if (pref.square) for (let v = -100; v <= 100; v += 12.5) { add(seg([v, -100], [v, 100]), 'square'); add(seg([-100, v], [100, v]), 'square'); }
  for (let i = 0; i < prims.length; i++) for (let j = i + 1; j < prims.length; j++) cross(prims[i], prims[j]).forEach(p => pts.push({ p, kind: 'guide' }));
  prims.forEach(pr => { if (pr.k === 's') pts.push({ p: pr.b, kind: 'guide' }); });
  G = { prims, pts: dedupe(pts) };
}
function copies() {
  const n = Math.max(1, def.n | 0), out = [];
  for (let i = 0; i < n; i++) { out.push([i * TAU / n, false]); if (def.mirror) out.push([i * TAU / n, true]); }
  return out;
}
function buildShapes() {
  const prims = [], inter = [], pts = [], cp = copies();
  def.shapes.forEach((sh, o) => {
    const base = primsOf(sh).map(p => Object.assign(p, { o })), kp = keyPts(sh), free = sh.t === 'pen' || sh.t === 'spiral';
    cp.forEach(([phi, m]) => {
      base.forEach(p => { const q = tprim(p, phi, m); prims.push(q); if (!free) inter.push(q); });
      kp.forEach(k => pts.push({ p: tp(k.p, phi, m), kind: k.kind }));
    });
  });
  let budget = 400000;
  for (let i = 0; i < inter.length && budget > 0; i++) {
    for (let j = i + 1; j < inter.length; j++) cross(inter[i], inter[j]).forEach(p => pts.push({ p, kind: 'x' }));
    for (const g of G.prims) cross(inter[i], g).forEach(p => pts.push({ p, kind: 'x' }));
    budget -= inter.length + G.prims.length;
  }
  S = { prims, pts: dedupe(pts) };
}

/* ---------- snapping ---------- */
const svg = () => $('ed-svg');
function pxPerUnit() { const m = svg().getScreenCTM(); return m ? Math.hypot(m.a, m.b) : 2; }
function toUnits(e) {
  const m = svg().getScreenCTM();
  if (!m) return [0, 0];
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return [p.x, p.y];
}
const tolU = () => 18 / pxPerUnit();
function snapAt(raw, from) {
  if (!pref.snap) return { p: raw };
  const tol = tolU();
  let best = null, bd = tol;
  for (const list of [S.pts, G.pts]) for (const q of list) {
    const d = dist(raw, q.p) - (q.kind === 'guide' ? 0 : tol * 0.15);
    if (d < bd) { bd = d; best = q; }
  }
  if (best) return { p: best.p.slice(), kind: best.kind };
  if (from && dist(from, raw) > tol) {
    const a = ang(from, raw), step = PI / 12, ar = Math.round(a / step) * step;
    if (Math.abs(wrap(a - ar)) < 0.05) { const L = dist(from, raw) * Math.cos(a - ar); return { p: polar(from, L, ar), kind: 'angle', from }; }
  }
  let on = null;
  bd = tol * 0.6;
  for (const list of [S.prims, G.prims]) for (const pr of list) {
    const q = nearestOn(pr, raw);
    if (q) { const d = dist(q, raw); if (d < bd) { bd = d; on = q; } }
  }
  return on ? { p: on, kind: 'on' } : { p: raw };
}

/* ---------- drawing with the pointer ---------- */
const style = closed => {
  const s = {};
  if (pref.con) s.con = true;
  if (closed && pref.fill !== 'none' && !pref.con) s.fill = pref.fill;
  if (pref.w !== 1) s.w = pref.w;
  return s;
};
const anchor = () => !draft ? null : draft.t === 'line' ? draft.a : draft.t === 'poly' && draft.pts.length ? draft.pts[draft.pts.length - 1] : draft.t === 'curve' && draft.stage === 1 ? draft.a : null;
function down(raw) {
  const sn = snapAt(raw, anchor()), p = sn.p;
  mark = sn;
  dragging = true;
  switch (pref.tool) {
    case 'line': draft = { t: 'line', a: p, b: p }; break;
    case 'circle': draft = { t: 'circle', c: p, q: p }; break;
    case 'ngon': draft = { t: 'ngon', c: p, v: p }; break;
    case 'spiral': draft = { t: 'spiral', c: p, v: p }; break;
    case 'pen': draft = { t: 'pen', pts: [p] }; break;
    case 'arc':
      if (draft && draft.t === 'arc' && draft.stage === 2) { const a = arcAngle(raw); draft.last = a; draft.acc = wrap(a - draft.a0); }
      else draft = { t: 'arc', stage: 1, c: p, q: p };
      break;
    case 'curve':
      if (draft && draft.t === 'curve' && draft.stage === 2) bend(p);
      else draft = { t: 'curve', stage: 1, a: p, b: p };
      break;
    case 'poly': if (!draft || draft.t !== 'poly') draft = { t: 'poly', pts: [] }; draft.cur = p; break;
    case 'erase': dragging = false; eraseAt(raw); return;
  }
  paintDraft();
}
function arcAngle(raw) {
  const sn = snapAt(raw), useSnap = sn.kind && Math.abs(dist(sn.p, draft.c) - draft.r) < tolU();
  mark = useSnap ? sn : { p: polar(draft.c, draft.r, ang(draft.c, raw)) };
  return ang(draft.c, useSnap ? sn.p : raw);
}
const bend = m => { draft.q = [2 * m[0] - (draft.a[0] + draft.b[0]) / 2, 2 * m[1] - (draft.a[1] + draft.b[1]) / 2]; draft.m = m; };
function move(raw) {
  if (!draft && !dragging) { mark = pref.tool === 'erase' ? null : snapAt(raw); paintDraft(); return; }
  if (!draft) return;
  if (draft.t === 'pen') {
    if (dragging && dist(raw, draft.pts[draft.pts.length - 1]) > 0.8 / (110 / view.h)) draft.pts.push(raw);
    mark = null; paintDraft(); return;
  }
  if (draft.t === 'arc' && draft.stage === 2) {
    if (!dragging) { arcAngle(raw); paintDraft(); return; }
    const a = arcAngle(raw);
    draft.acc = Math.max(-TAU, Math.min(TAU, draft.acc + wrap(a - draft.last)));
    draft.last = a;
    paintDraft(); return;
  }
  const sn = snapAt(raw, anchor()), p = sn.p;
  mark = sn;
  if (!dragging) { if (draft.t === 'poly') draft.cur = p; paintDraft(); return; }
  switch (draft.t) {
    case 'line': draft.b = p; break;
    case 'circle': case 'ngon': case 'spiral': if (draft.t === 'circle') draft.q = p; else draft.v = p; break;
    case 'arc': draft.q = p; break;
    case 'curve': if (draft.stage === 1) draft.b = p; else bend(p); break;
    case 'poly': draft.cur = p; break;
  }
  paintDraft();
}
function up() {
  if (!dragging || !draft) { dragging = false; return; }
  dragging = false;
  const tiny = 0.6;
  switch (draft.t) {
    case 'line': if (dist(draft.a, draft.b) > tiny) commit({ t: 'line', a: rp(draft.a), b: rp(draft.b) }); else draft = null; break;
    case 'circle': { const r = dist(draft.c, draft.q); if (r > tiny) commit({ t: 'circle', c: rp(draft.c), r: r2(r) }); else draft = null; break; }
    case 'ngon': if (dist(draft.c, draft.v) > tiny) commit({ t: 'ngon', c: rp(draft.c), v: rp(draft.v), n: pref.sn, k: pref.sk }); else draft = null; break;
    case 'spiral': if (dist(draft.c, draft.v) > tiny) commit({ t: 'spiral', c: rp(draft.c), v: rp(draft.v), turns: pref.turns, cw: pref.cw }); else draft = null; break;
    case 'pen': {
      let pts = rdp(draft.pts, 0.6 * view.h / 110);
      const end = snapAt(pts[pts.length - 1]);
      if (end.kind && end.kind !== 'on') pts[pts.length - 1] = end.p;
      const closed = pts.length > 3 && dist(pts[0], pts[pts.length - 1]) < tolU();
      if (closed) pts = pts.slice(0, -1);
      if (pts.length > 1) commit({ t: 'pen', pts: pts.map(rp), closed }); else draft = null;
      break;
    }
    case 'arc':
      if (draft.stage === 1) {
        const r = dist(draft.c, draft.q);
        if (r > tiny) Object.assign(draft, { stage: 2, r, a0: ang(draft.c, draft.q), acc: 0, last: ang(draft.c, draft.q) });
        else draft = null;
      } else if (Math.abs(draft.acc) > 0.02) {
        if (Math.abs(draft.acc) > TAU - 0.02) commit({ t: 'circle', c: rp(draft.c), r: r2(draft.r) });
        else commit({ t: 'arc', c: rp(draft.c), r: r2(draft.r), a0: Math.round(draft.a0 * 1e4) / 1e4, a1: Math.round((draft.a0 + draft.acc) * 1e4) / 1e4, cw: draft.acc > 0 });
      }
      break;
    case 'curve':
      if (draft.stage === 1) {
        if (dist(draft.a, draft.b) > tiny) { draft.stage = 2; bend([(draft.a[0] + draft.b[0]) / 2, (draft.a[1] + draft.b[1]) / 2]); }
        else draft = null;
      } else commit({ t: 'curve', a: rp(draft.a), b: rp(draft.b), q: rp(draft.q) });
      break;
    case 'poly': {
      const p = draft.cur, pts = draft.pts;
      if (pts.length >= 3 && dist(p, pts[0]) < tolU()) { finishPoly(true); return; }
      if (pts.length >= 2 && dist(p, pts[pts.length - 1]) < tolU() * 0.4) { finishPoly(false); return; }
      if (!pts.length || dist(p, pts[pts.length - 1]) > tiny) pts.push(p);
      break;
    }
  }
  paintDraft();
}
function finishPoly(closed) {
  if (!draft || draft.t !== 'poly') return;
  if (draft.pts.length >= (closed ? 3 : 2)) commit({ t: 'poly', pts: draft.pts.map(rp), closed });
  else { draft = null; paintDraft(); }
}
/* Fewer points along a freehand line, keeping its shape. */
function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  const a = pts[0], b = pts[pts.length - 1];
  let idx = 0, dm = 0;
  for (let i = 1; i < pts.length - 1; i++) { const d = dist(pts[i], nearestOn(seg(a, b), pts[i])); if (d > dm) { dm = d; idx = i; } }
  if (dm <= eps) return [a, b];
  return rdp(pts.slice(0, idx + 1), eps).slice(0, -1).concat(rdp(pts.slice(idx), eps));
}
function eraseAt(raw) {
  let best = -1, bd = tolU() * 1.2;
  S.prims.forEach(pr => { const q = nearestOn(pr, raw); if (q) { const d = dist(q, raw); if (d < bd) { bd = d; best = pr.o; } } });
  if (best < 0) return;
  push();
  def.shapes.splice(best, 1);
  changed();
}
function commit(sh) {
  push();
  def.shapes.push(Object.assign(sh, style(T.isClosed(sh))));
  draft = null;
  changed();
}
function cancelDraft() { draft = null; dragging = false; paintDraft(); }

/* ---------- history ---------- */
const snapshot = () => JSON.stringify({ shapes: def.shapes, n: def.n, mirror: def.mirror });
function push() { hist.push(snapshot()); if (hist.length > 120) hist.shift(); fut = []; }
function restore(s) { const o = JSON.parse(s); def.shapes = o.shapes; def.n = o.n; def.mirror = o.mirror; changed(); }
function undo() { if (draft) { cancelDraft(); return; } if (!hist.length) return; fut.push(snapshot()); restore(hist.pop()); }
function redo() { if (!fut.length) return; hist.push(snapshot()); restore(fut.pop()); }
function changed() { buildShapes(); paint(); syncPanel(); }

/* ---------- painting ---------- */
const lum = hex => { const v = parseInt(hex.slice(1), 16); return ((v >> 16 & 255) * 0.299 + (v >> 8 & 255) * 0.587 + (v & 255) * 0.114) / 255; };
let GC = {};
function guideColours() {
  const light = lum(sky) > 0.5;
  GC = light ? { edge: '#6b6378', polar: '#2f6fd6', flower: '#8a3fc8', vesica: '#0f8f78', square: '#7a8396', sym: '#c0392b', draft: '#b8860b', x: '#d1495b', pt: '#b8860b' }
    : { edge: '#a59bb4', polar: '#7fb6ff', flower: '#d2a8ff', vesica: '#5fe0c3', square: '#8b95a8', sym: '#ff8a7a', draft: '#ffd166', x: '#ff7b72', pt: '#ffd166' };
}
const u = () => view.h / 110;
function guideSVG() {
  let s = '';
  G.prims.forEach(pr => {
    const col = GC[pr.g] || GC.edge, w = (pr.g === 'edge' ? 0.7 : 0.45) * u(), op = pr.g === 'edge' ? 0.7 : 0.55;
    s += pr.k === 's' ? `<path d="M${n1(pr.a[0])} ${n1(pr.a[1])}L${n1(pr.b[0])} ${n1(pr.b[1])}" stroke="${col}" stroke-width="${w.toFixed(2)}" opacity="${op}"/>`
      : `<circle cx="${n1(pr.c[0])}" cy="${n1(pr.c[1])}" r="${n1(pr.r)}" fill="none" stroke="${col}" stroke-width="${w.toFixed(2)}" opacity="${op}"/>`;
  });
  /* the axes of the symmetry */
  const n = Math.max(1, def.n | 0);
  if (n > 1 || def.mirror) {
    const axes = [];
    if (def.mirror) for (let i = 0; i < n; i++) axes.push(PI / 2 + PI * i / n);
    else for (let i = 0; i < n; i++) axes.push(-PI / 2 + TAU * i / n);
    axes.forEach(a => {
      const p = def.mirror ? polar([0, 0], -104, a) : [0, 0], q = polar([0, 0], 104, a);
      s += `<path d="M${n1(p[0])} ${n1(p[1])}L${n1(q[0])} ${n1(q[1])}" stroke="${GC.sym}" stroke-width="${(0.5 * u()).toFixed(2)}" stroke-dasharray="${n1(3 * u())} ${n1(2 * u())}" opacity="0.8"/>`;
    });
  }
  return s;
}
function paint() {
  const v = view;
  svg().setAttribute('viewBox', `${n1(v.x - v.h)} ${n1(v.y - v.h)} ${n1(2 * v.h)} ${n1(2 * v.h)}`);
  $('ed-fit').hidden = v.h > 109;
  $('ed-bg').innerHTML = `<rect x="-400" y="-400" width="800" height="800" fill="${sky}"/>`;
  $('ed-guides').innerHTML = guideSVG();
  $('ed-sym').innerHTML = T.customBody(def, K, true, SC / u());
  paintDraft();
  $('ed-undo').disabled = !hist.length && !draft;
  $('ed-redo').disabled = !fut.length;
}
function draftShape() {
  const d = draft;
  if (!d) return null;
  switch (d.t) {
    case 'line': return { t: 'line', a: d.a, b: d.b };
    case 'circle': return dist(d.c, d.q) > 0.3 ? { t: 'circle', c: d.c, r: dist(d.c, d.q) } : null;
    case 'ngon': return dist(d.c, d.v) > 0.3 ? { t: 'ngon', c: d.c, v: d.v, n: pref.sn, k: pref.sk } : null;
    case 'spiral': return dist(d.c, d.v) > 0.3 ? { t: 'spiral', c: d.c, v: d.v, turns: pref.turns, cw: pref.cw } : null;
    case 'pen': return d.pts.length > 1 ? { t: 'poly', pts: d.pts, closed: false } : null;
    case 'arc': return d.stage === 2 && Math.abs(d.acc) > 0.01 ? { t: 'arc', c: d.c, r: d.r, a0: d.a0, a1: d.a0 + d.acc, cw: d.acc > 0 } : null;
    case 'curve': return d.stage === 1 ? { t: 'line', a: d.a, b: d.b } : { t: 'curve', a: d.a, b: d.b, q: d.q };
    case 'poly': return d.pts.length ? { t: 'poly', pts: d.pts.concat(d.cur ? [d.cur] : []), closed: false } : null;
  }
  return null;
}
function paintDraft() {
  if (!def) return;
  const w = u(), dash = `stroke-dasharray="${n1(2.4 * w)} ${n1(1.8 * w)}"`, thin = (0.6 * w).toFixed(2), d = draft;
  let s = '';
  const sh = draftShape();
  if (sh) s += `<g opacity="0.9">${T.customBody({ shapes: [Object.assign(sh, style(T.isClosed(sh)))], n: def.n, mirror: def.mirror }, K, true, SC / w)}</g>`;
  const ln = (a, b) => `<path d="M${n1(a[0])} ${n1(a[1])}L${n1(b[0])} ${n1(b[1])}" stroke="${GC.draft}" stroke-width="${thin}" ${dash} fill="none"/>`;
  const dot = (p, r = 1.3) => `<circle cx="${n1(p[0])}" cy="${n1(p[1])}" r="${n1(r * w)}" fill="${GC.draft}"/>`;
  const ring = (c, r) => `<circle cx="${n1(c[0])}" cy="${n1(c[1])}" r="${n1(r)}" fill="none" stroke="${GC.draft}" stroke-width="${thin}" ${dash}/>`;
  let read = '';
  if (d) {
    if (d.t === 'circle') { s += ln(d.c, d.q) + dot(d.c); read = `r ${n1(dist(d.c, d.q))}`; }
    if (d.t === 'ngon' || d.t === 'spiral') { s += ln(d.c, d.v) + dot(d.c); read = `r ${n1(dist(d.c, d.v))}`; }
    if (d.t === 'line' || (d.t === 'curve' && d.stage === 1)) {
      const b = d.t === 'line' ? d.b : d.b, L = dist(d.a, b), deg = (360 - ang(d.a, b) * 180 / PI) % 360;
      read = `${n1(L)} long, ${Math.round(deg)}\u00b0`;
    }
    if (d.t === 'arc') {
      const r = d.stage === 1 ? dist(d.c, d.q) : d.r;
      s += ring(d.c, r) + dot(d.c) + ln(d.c, d.stage === 1 ? d.q : polar(d.c, r, d.a0));
      if (d.stage === 2) { s += ln(d.c, polar(d.c, r, d.a0 + d.acc)); read = `r ${n1(r)}, ${Math.round(Math.abs(d.acc) * 180 / PI)}\u00b0`; }
      else read = `r ${n1(r)}`;
    }
    if (d.t === 'curve' && d.stage === 2) s += ln(d.a, d.q) + ln(d.q, d.b) + dot(d.q);
    if (d.t === 'poly') { d.pts.forEach(p => { s += dot(p, 1); }); if (d.pts.length >= 3) s += `<circle cx="${n1(d.pts[0][0])}" cy="${n1(d.pts[0][1])}" r="${n1(3 * w)}" fill="none" stroke="${GC.draft}" stroke-width="${thin}"/>`; }
  }
  $('ed-draft').innerHTML = s;
  $('ed-mark').innerHTML = markSVG();
  const stage = d && (d.t === 'arc' || d.t === 'curve') && d.stage === 2 ? 1 : 0, h = HINT[pref.tool];
  $('ed-tip').textContent = Array.isArray(h) ? h[stage] : h;
  $('ed-read').textContent = read;
  const acts = [];
  if (d && d.t === 'poly' && d.pts.length >= 2) acts.push(['finish', 'Finish']);
  if (d && d.t === 'poly' && d.pts.length >= 3) acts.push(['close', 'Close shape']);
  if (d && !dragging) acts.push(['cancel', 'Cancel']);
  const html = acts.map(([a, l]) => `<button type="button" class="pill sm" data-act="${a}">${l}</button>`).join('');
  if ($('ed-acts').innerHTML !== html) $('ed-acts').innerHTML = html;
  $('ed-undo').disabled = !hist.length && !d;
}
function markSVG() {
  const m = mark;
  if (!m || !m.kind) return '';
  const w = u(), p = m.p, r = 2.6 * w, sw = (0.7 * w).toFixed(2), x = n1(p[0]), y = n1(p[1]);
  switch (m.kind) {
    case 'x': return `<path d="M${n1(p[0] - r)} ${n1(p[1] - r)}L${n1(p[0] + r)} ${n1(p[1] + r)}M${n1(p[0] - r)} ${n1(p[1] + r)}L${n1(p[0] + r)} ${n1(p[1] - r)}" stroke="${GC.x}" stroke-width="${sw}"/>`;
    case 'centre': return `<circle cx="${x}" cy="${y}" r="${n1(r)}" fill="none" stroke="${GC.pt}" stroke-width="${sw}"/><circle cx="${x}" cy="${y}" r="${n1(0.7 * w)}" fill="${GC.pt}"/>`;
    case 'mid': return `<path d="M${n1(p[0])} ${n1(p[1] - r)}L${n1(p[0] + r)} ${n1(p[1] + r * 0.8)}H${n1(p[0] - r)}Z" fill="none" stroke="${GC.pt}" stroke-width="${sw}"/>`;
    case 'end': return `<rect x="${n1(p[0] - r * 0.8)}" y="${n1(p[1] - r * 0.8)}" width="${n1(r * 1.6)}" height="${n1(r * 1.6)}" fill="none" stroke="${GC.pt}" stroke-width="${sw}"/>`;
    case 'guide': return `<circle cx="${x}" cy="${y}" r="${n1(r * 0.8)}" fill="none" stroke="${GC.polar}" stroke-width="${sw}"/>`;
    case 'on': return `<circle cx="${x}" cy="${y}" r="${n1(r * 0.55)}" fill="${GC.pt}" opacity="0.8"/>`;
    case 'angle': return `<path d="M${n1(m.from[0])} ${n1(m.from[1])}L${x} ${y}" stroke="${GC.pt}" stroke-width="${(0.4 * w).toFixed(2)}" stroke-dasharray="${n1(1 * w)} ${n1(1.5 * w)}"/><circle cx="${x}" cy="${y}" r="${n1(0.9 * w)}" fill="${GC.pt}"/>`;
    default: return '';
  }
}

/* ---------- panel state ---------- */
function syncPanel() {
  document.querySelectorAll('#editor [data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === pref.tool)));
  document.querySelectorAll('#editor [data-o]').forEach(b => b.setAttribute('aria-pressed', String(JSON.stringify(pref[b.dataset.o]) === b.dataset.ov)));
  document.querySelectorAll('#editor [data-d]').forEach(b => b.setAttribute('aria-pressed', String(JSON.stringify(def[b.dataset.d]) === b.dataset.ov)));
  document.querySelectorAll('#editor [data-g]').forEach(c => { c.checked = !!pref[c.dataset.g]; });
  $('ed-mirror').checked = !!def.mirror;
  $('ed-o-ngon').hidden = pref.tool !== 'ngon';
  $('ed-o-spiral').hidden = pref.tool !== 'spiral';
  $('ed-div').hidden = !pref.polar;
  $('ed-fr').hidden = !pref.flower;
  $('ed-sn').value = pref.sn;
  $('ed-sn-o').textContent = pref.sn;
  const ks = [[1, 'Polygon']];
  for (let k = 2; k <= Math.floor((pref.sn - 1) / 2); k++) ks.push([k, `Star {${pref.sn}/${k}}`]);
  if (pref.sk > ks.length) pref.sk = 1;
  $('ed-sk').innerHTML = ks.map(([k, l]) => `<button type="button" data-o="sk" data-ov="${k}" aria-pressed="${pref.sk === k}">${esc(l)}</button>`).join('');
  document.querySelectorAll('#editor [data-sw]').forEach(i => {
    const v = i.dataset.sw;
    i.style.background = v === 'none' ? 'transparent' : ({ sol: K.P.sol, luna: K.P.luna, metal: K.metal, dark: K.dark, glow: K.P.glow, stone: K.P.stone })[v];
  });
  $('ed-redo').disabled = !fut.length;
}

/* ---------- wiring ---------- */
function wire() {
  const el = $('editor'), sv = svg(), ptrs = new Map();
  let pinch = null, ignore = false;
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tool) { cancelDraft(); pref.tool = b.dataset.tool; mark = null; savePref(); syncPanel(); paintDraft(); return; }
    if (b.dataset.o) {
      pref[b.dataset.o] = JSON.parse(b.dataset.ov);
      savePref();
      if (b.dataset.o === 'div' || b.dataset.o === 'fr') { buildGuides(); buildShapes(); paint(); }
      syncPanel(); paintDraft(); return;
    }
    if (b.dataset.d) { const v = JSON.parse(b.dataset.ov); if (def[b.dataset.d] !== v) { push(); def[b.dataset.d] = v; changed(); } return; }
    if (b.dataset.act === 'finish') finishPoly(false);
    else if (b.dataset.act === 'close') finishPoly(true);
    else if (b.dataset.act === 'cancel') cancelDraft();
  });
  el.addEventListener('change', e => {
    const c = e.target;
    if (c.dataset.g) { pref[c.dataset.g] = c.checked; savePref(); buildGuides(); buildShapes(); paint(); syncPanel(); }
    else if (c.id === 'ed-mirror') { push(); def.mirror = c.checked; changed(); }
  });
  $('ed-sn').addEventListener('input', e => { pref.sn = +e.target.value; savePref(); syncPanel(); paintDraft(); });
  $('ed-undo').addEventListener('click', undo);
  $('ed-redo').addEventListener('click', redo);
  $('ed-done').addEventListener('click', done);
  $('ed-close').addEventListener('click', () => { tryClose(); });
  $('ed-fit').addEventListener('click', () => { view = { x: 0, y: 0, h: 110 }; paint(); });
  $('ed-clear').addEventListener('click', e => {
    const b = e.currentTarget;
    if (!def.shapes.length) return;
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Tap again to clear everything'; setTimeout(() => { delete b.dataset.armed; b.textContent = 'Clear the drawing'; }, 3000); return; }
    delete b.dataset.armed; b.textContent = 'Clear the drawing';
    push(); def.shapes = []; draft = null; changed();
  });
  $('ed-name').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });

  const pts = () => [...ptrs.values()];
  sv.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    sv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 2) {
      /* two fingers: zoom and pan instead of drawing */
      if (dragging) { dragging = false; if (draft && !(draft.stage === 2 || draft.t === 'poly')) draft = null; paintDraft(); }
      const [a, b] = pts();
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v: Object.assign({}, view), ppu: pxPerUnit() };
      ignore = true;
      return;
    }
    if (ptrs.size > 2 || ignore) return;
    e.preventDefault();
    down(toUnits(e));
  });
  sv.addEventListener('pointermove', e => {
    if (pinch && ptrs.has(e.pointerId)) {
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      const [a, b] = pts(), d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const h = Math.max(12, Math.min(110, pinch.v.h * pinch.d / d)), k = pinch.v.h / h;
      view = { h, x: pinch.v.x - (m[0] - pinch.m[0]) / (pinch.ppu * k), y: pinch.v.y - (m[1] - pinch.m[1]) / (pinch.ppu * k) };
      if (h > 109) view = { x: 0, y: 0, h: 110 };
      paint();
      return;
    }
    if (ptrs.size > 1 || ignore) return;
    if (ptrs.has(e.pointerId) || e.pointerType === 'mouse') {
      if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      move(toUnits(e));
    }
  });
  const end = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (pinch) { if (ptrs.size < 2) pinch = null; if (!ptrs.size) ignore = false; return; }
    if (ignore) { if (!ptrs.size) ignore = false; return; }
    if (e.type === 'pointercancel') { dragging = false; if (draft && !(draft.stage === 2 || draft.t === 'poly')) draft = null; paintDraft(); return; }
    move(toUnits(e));
    up();
  };
  sv.addEventListener('pointerup', end);
  sv.addEventListener('pointercancel', end);
  sv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !ptrs.size) { mark = null; paintDraft(); } });
  sv.addEventListener('wheel', e => {
    e.preventDefault();
    const p = toUnits(e), h = Math.max(12, Math.min(110, view.h * Math.exp(e.deltaY * 0.0015))), k = h / view.h;
    view = h > 109 ? { x: 0, y: 0, h: 110 } : { h, x: p[0] - (p[0] - view.x) * k, y: p[1] - (p[1] - view.y) * k };
    paint();
  }, { passive: false });
  el.addEventListener('keydown', e => {
    if (e.target.matches('input, textarea')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) redo(); else undo(); }
    else if (e.key === 'Enter' && draft && draft.t === 'poly') finishPoly(false);
  });
  window.addEventListener('resize', () => { if (isOpen()) paint(); });
}

/* ---------- open, save and close ---------- */
const isOpen = () => !!$('editor') && !$('editor').hidden;
const dirty = () => def && JSON.stringify(Object.assign({}, def, { name: $('ed-name').value.trim(), note: $('ed-note').value.trim() })) !== orig;
function close() {
  $('editor').hidden = true;
  document.body.classList.remove('editing');
  draft = null; dragging = false;
  if (ctx && ctx.closed) ctx.closed();
}
function tryClose() {
  if (draft) { cancelDraft(); return true; }
  if (dirty() && Date.now() - armed > 3000) {
    armed = Date.now();
    if (ctx && ctx.toast) ctx.toast('This drawing isn\u2019t saved. Close again to throw it away, or tap Done.');
    return true;
  }
  armed = 0;
  close();
  return true;
}
function done() {
  if (draft) { if (draft.t === 'poly') finishPoly(false); else cancelDraft(); }
  if (!def.shapes.some(s => !s.con)) { if (ctx && ctx.toast) ctx.toast('Draw something in ink first. Construction lines alone don\u2019t show on the door.'); return; }
  const list = readLib();
  def.name = $('ed-name').value.trim() || 'Symbol ' + (list.filter(d => d.id !== def.id).length + 1);
  def.note = $('ed-note').value.trim();
  const i = list.findIndex(d => d.id === def.id);
  if (i >= 0) list[i] = def; else list.push(def);
  try { localStorage.setItem(LIB, JSON.stringify(list)); }
  catch (e) { if (ctx && ctx.toast) ctx.toast('There is no room left on this device to keep the symbol.'); return; }
  sync();
  const id = def.id, cb = ctx;
  close();
  if (cb && cb.saved) cb.saved(id);
}
/* Open the editor on a symbol (id) or a new one. o: {id, st, saved(id), closed(), toast(msg)} */
function open(o) {
  if (!$('editor')) build();
  ctx = o;
  const old = o.id && T.MY[o.id];
  def = old ? clone(old) : { id: 'my' + Date.now().toString(36), name: '', note: '', shapes: [], n: 1, mirror: false };
  def.n = def.n || 1;
  def.mirror = !!def.mirror;
  orig = JSON.stringify(def);
  hist = []; fut = []; draft = null; dragging = false; mark = null; armed = 0;
  view = { x: 0, y: 0, h: 110 };
  ({ K, sky } = T.symStyle(o.st));
  guideColours();
  $('ed-name').value = def.name;
  $('ed-note').value = def.note || '';
  $('editor').hidden = false;
  document.body.classList.add('editing');
  $('ed-opts').scrollTop = 0;
  buildGuides(); buildShapes();
  syncPanel();
  requestAnimationFrame(paint);
}
T.Editor = { open, isOpen, back: tryClose };
})();
