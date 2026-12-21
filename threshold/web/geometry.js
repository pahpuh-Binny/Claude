'use strict';
/* Threshold: the drawing engine. Pure functions that turn a design state into
   an SVG string, so the same drawing serves the screen, PNG and SVG export. */
(() => {
const T = window.T = window.T || {};
const TAU = Math.PI * 2, PI = Math.PI, PHI = (1 + Math.sqrt(5)) / 2, R3 = Math.sqrt(3);
const f = n => Math.round(n * 10) / 10;
const P2 = (x, y) => f(x) + ' ' + f(y);
const norm = a => ((a % TAU) + TAU) % TAU;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const opa = o => (o < 1 ? ` opacity="${Math.round(o * 100) / 100}"` : '');

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/* ---------- primitives ---------- */
const circ = (x, y, r, at) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(Math.max(r, 0.2))}" ${at}/>`;
const pathD = (pts, close = true) => 'M' + pts.map(p => P2(p[0], p[1])).join('L') + (close ? 'Z' : '');
const poly = (pts, at) => `<path d="${pathD(pts)}" ${at}/>`;
const seg = (x1, y1, x2, y2, at) => `<path d="M${P2(x1, y1)}L${P2(x2, y2)}" ${at}/>`;
const polar = (x, y, r, a) => [x + r * Math.cos(a), y + r * Math.sin(a)];

/* Arc from angle a0 to a1 on a circle; dir +1 = increasing angle (clockwise on screen). */
function arcTo(cx, cy, r, a0, a1, dir) {
  const span = dir > 0 ? norm(a1 - a0) : norm(a0 - a1);
  return `A${f(r)} ${f(r)} 0 ${span > PI ? 1 : 0} ${dir > 0 ? 1 : 0} ${P2(cx + r * Math.cos(a1), cy + r * Math.sin(a1))}`;
}
function circleInter(x1, y1, r1, x2, y2, r2) {
  const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1e-6;
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
  const mx = x1 + a * dx / d, my = y1 + a * dy / d;
  return [[mx + h * dy / d, my - h * dx / d], [mx - h * dy / d, my + h * dx / d]];
}

/* Style context: palette, polarity, line weight, line-art mode. */
function makeK(P, o) {
  const K = { P, art: !!o.art, lw: o.lw, p: o.p, n: o.n || 7, sunLeft: o.sunLeft !== false, paper: o.paper || P.skySol };
  K.metal = mix(P.sol, P.luna, K.p);
  K.dark = mix(P.inner, '#000000', 0.5);
  K.fs = (fill, w = 1) => `fill="${K.art ? K.paper : fill}" stroke="${P.line}" stroke-width="${f(K.lw * w)}"`;
  /* see-through fill: none at all in line art, so crossing lines stay visible */
  K.ft = (fill, w, op) => `fill="${K.art ? 'none' : fill}"${K.art ? '' : ` fill-opacity="${op}"`} stroke="${P.line}" stroke-width="${f(K.lw * w)}"`;
  K.st = (w = 1, col = P.line) => `fill="none" stroke="${K.art ? P.line : col}" stroke-width="${f(K.lw * w)}"`;
  K.dot = fill => `fill="${K.art ? P.line : fill}"`;
  return K;
}

/* ---------- door outlines ---------- */
const KEYED = new Set(['round', 'pointed', 'lancet', 'horseshoe', 'ogee', 'trefoil']);
function headH(shape, a) {
  switch (shape) {
    case 'round': case 'trefoil': return a;
    case 'pointed': return a * R3;
    case 'lancet': { const r = 2.8 * a; return Math.sqrt(r * r - (r - a) * (r - a)); }
    case 'horseshoe': return a * (0.55 + Math.hypot(1, 0.55));
    case 'ogee': return a * 1.5;
    case 'gable': return a * R3 * 0.75;
    case 'stepped': return a * 0.9;
    default: return 0;
  }
}
/* The doorway outline for a shape. a0 = half width, Hd = height, g grows it
   outward (for frames) keeping the springline fixed.
   Returns d (closed path), top, s (springline), w (widest half width),
   hw (hinge half width) and cy (circle centre for round-bodied shapes). */
function door(shape, c, gy, a0, Hd, g = 0) {
  const a = a0 + g, L = c - a, R = c + a;
  const s = gy - Math.max(Hd - headH(shape, a0), a0 * 0.5);
  const jambs = head => `M${P2(L, gy)}V${f(s)}${head}V${f(gy)}Z`;
  let d, top, w = a, hw = a, cy = null;
  switch (shape) {
    case 'flat': {
      const t = gy - Hd - g;
      return { d: `M${P2(L, gy)}V${f(t)}H${f(R)}V${f(gy)}Z`, top: t, s: t, w, hw, cy };
    }
    case 'round':
      d = jambs(`A${f(a)} ${f(a)} 0 0 1 ${P2(R, s)}`); top = s - a; break;
    case 'pointed': case 'lancet': {
      const r0 = (shape === 'pointed' ? 2 : 2.8) * a0, r = r0 + g, ox = r0 - a0;
      top = s - Math.sqrt(r * r - ox * ox);
      d = jambs(`A${f(r)} ${f(r)} 0 0 1 ${P2(c, top)}A${f(r)} ${f(r)} 0 0 1 ${P2(R, s)}`); break;
    }
    case 'horseshoe': {
      const k = 0.55 * a0, rho = Math.hypot(a0, k) + g, h = Math.sqrt(rho * rho - k * k);
      d = `M${P2(c - h, gy)}V${f(s)}A${f(rho)} ${f(rho)} 0 1 1 ${P2(c + h, s)}V${f(gy)}Z`;
      top = s - k - rho; w = rho; hw = h; break;
    }
    case 'ogee': {
      const h = 1.5 * a0 + g * 1.2;
      d = jambs(`C${P2(L, s - 0.62 * h)} ${P2(c, s - 0.38 * h)} ${P2(c, s - h)}C${P2(c, s - 0.38 * h)} ${P2(R, s - 0.62 * h)} ${P2(R, s)}`);
      top = s - h; break;
    }
    case 'trefoil': {
      const dc = 0.55 * a0, rho = 0.45 * a0 + g;
      const Cl = [c - dc, s], Ct = [c, s - dc], Cr = [c + dc, s];
      const far = (pp, q) => (Math.hypot(pp[0][0] - c, pp[0][1] - s) > Math.hypot(pp[1][0] - c, pp[1][1] - s) ? pp[0] : pp[1]);
      const I1 = far(circleInter(Cl[0], Cl[1], rho, Ct[0], Ct[1], rho));
      const I2 = far(circleInter(Ct[0], Ct[1], rho, Cr[0], Cr[1], rho));
      const an = (C, p) => Math.atan2(p[1] - C[1], p[0] - C[0]);
      d = jambs(arcTo(Cl[0], Cl[1], rho, PI, an(Cl, I1), 1) + arcTo(Ct[0], Ct[1], rho, an(Ct, I1), an(Ct, I2), 1) + arcTo(Cr[0], Cr[1], rho, an(Cr, I2), 0, 1));
      top = s - dc - rho; break;
    }
    case 'gable':
      top = s - a0 * R3 * 0.75 - g * 1.6;
      d = jambs(`L${P2(c, top)}L${P2(R, s)}`); break;
    case 'stepped': {
      const sx = 0.22 * a0, sy = 0.3 * a0, y0 = s - g, pts = [];
      for (let i = 0; i < 3; i++) pts.push([L + i * sx, y0 - i * sy], [L + (i + 1) * sx, y0 - i * sy]);
      pts.push([L + 3 * sx, y0 - 3 * sy]);
      const right = pts.slice().reverse().map(p => [2 * c - p[0], p[1]]);
      d = `M${P2(L, gy)}` + pts.concat(right).map(p => 'L' + P2(p[0], p[1])).join('') + `L${P2(R, gy)}Z`;
      top = y0 - 3 * sy; break;
    }
    case 'keyhole': {
      const rho0 = 0.95 * a0, sw0 = 0.55 * a0, k = Math.sqrt(rho0 * rho0 - sw0 * sw0);
      const yj = gy - Math.max(Hd - (k + rho0), 0.6 * a0), yc = yj - k, rho = rho0 + g;
      const sw = Math.sqrt(rho * rho - k * k);
      d = `M${P2(L, gy)}L${P2(c - sw, yj)}A${f(rho)} ${f(rho)} 0 1 1 ${P2(c + sw, yj)}L${P2(R, gy)}Z`;
      return { d, top: yc - rho, s: yj, w: Math.max(a, rho), hw: a, cy: yc };
    }
    case 'moongate': {
      const rho0 = 1.3 * a0, yc = gy - rho0 * 0.88, rho = rho0 + g;
      const sx = Math.sqrt(Math.max(1, rho * rho - (gy - yc) * (gy - yc)));
      d = `M${P2(c - sx, gy)}A${f(rho)} ${f(rho)} 0 1 1 ${P2(c + sx, gy)}Z`;
      return { d, top: yc - rho, s: yc, w: rho, hw: rho0 + g, cy: yc };
    }
    case 'vesica': {
      const hh = Hd / 2 + g * 1.4, ym = gy - Hd / 2, R0 = (hh * hh + a * a) / (2 * a);
      d = `M${P2(c, ym + hh)}A${f(R0)} ${f(R0)} 0 0 1 ${P2(c, ym - hh)}A${f(R0)} ${f(R0)} 0 0 1 ${P2(c, ym + hh)}Z`;
      return { d, top: ym - hh, s: ym, w: a, hw: a, cy: ym };
    }
    default:
      return door('pointed', c, gy, a0, Hd, g);
  }
  return { d, top, s, w, hw, cy };
}

/* ---------- symbols ---------- */
function straightRay(x, y, r0, r1, a, hw, at) {
  const [bx, by] = polar(x, y, r0, a), px = -Math.sin(a) * hw, py = Math.cos(a) * hw;
  return poly([[bx + px, by + py], polar(x, y, r1, a), [bx - px, by - py]], at);
}
function wavyRay(x, y, r0, r1, a, hw, at) {
  const N = 14, Lp = [], Rp = [], ca = Math.cos(a), sa = Math.sin(a);
  for (let i = 0; i <= N; i++) {
    const t = i / N, rr = lerp(r0, r1, t), lat = hw * 1.1 * Math.sin(t * PI * 2.4) * Math.min(1, t * 3), w = hw * (1 - t);
    const cx = x + ca * rr, cy = y + sa * rr;
    Lp.push([cx - sa * (lat + w), cy + ca * (lat + w)]);
    Rp.push([cx - sa * (lat - w), cy + ca * (lat - w)]);
  }
  return poly(Lp.concat(Rp.reverse()), at);
}
/* Straight rays are solar, wavy rays lunar; the polarity decides the mix. */
const isWavy = (i, p) => (i % 2 ? p > 0.25 : p > 0.75);
function sunRays(x, y, r0, r1, n, K, at) {
  let s = '';
  const hw = PI * r0 / n * 0.55;
  for (let i = 0; i < n; i++) {
    const a = -PI / 2 + i * TAU / n;
    s += isWavy(i, K.p) ? wavyRay(x, y, r0, r1 * 1.04, a, hw * 0.95, at) : straightRay(x, y, r0, r1, a, hw, at);
  }
  return s;
}
function sunSym(x, y, r, K, nr = 16) {
  return sunRays(x, y, r * 0.5, r, nr, K, K.fs(K.P.sol, 0.6)) +
    circ(x, y, r * 0.52, K.fs(K.P.sol, 1.1)) + circ(x, y, r * 0.38, K.st(0.6)) + circ(x, y, r * 0.07, K.dot(K.P.line));
}
/* Region inside circle A and outside circle B (B's centre is A's + offset). */
function crescent(x, y, R, ox, oy, R2, at) {
  const bx = x + ox, by = y + oy;
  const [I1, I2] = circleInter(x, y, R, bx, by, R2);
  const away = Math.atan2(-oy, -ox);
  const a1 = Math.atan2(I1[1] - y, I1[0] - x), a2 = Math.atan2(I2[1] - y, I2[0] - x);
  const dA = norm(away - a1) < norm(a2 - a1) ? 1 : -1;
  const b1 = Math.atan2(I1[1] - by, I1[0] - bx), b2 = Math.atan2(I2[1] - by, I2[0] - bx);
  const dB = norm(away - b2) < norm(b1 - b2) ? 1 : -1;
  return `<path d="M${P2(I1[0], I1[1])}${arcTo(x, y, R, a1, a2, dA)}${arcTo(bx, by, R2, b2, b1, dB)}Z" ${at}/>`;
}
const moonSym = (x, y, r, K) => crescent(x, y, r * 0.8, -r * 0.34, -r * 0.1, r * 0.7, K.fs(K.P.luna, 1.1));
function phaseMoon(x, y, r, ph, K) {
  let s = circ(x, y, r, K.fs(mix(K.P.inner, K.P.luna, 0.12), 0.7));
  if (ph < 0.02 || ph > 0.98) return s;
  const k = Math.cos(TAU * ph), rx = f(Math.abs(k) * r);
  const d = ph < 0.5
    ? `M${P2(x, y - r)}A${f(r)} ${f(r)} 0 0 1 ${P2(x, y + r)}A${rx} ${f(r)} 0 0 ${k > 0 ? 0 : 1} ${P2(x, y - r)}Z`
    : `M${P2(x, y - r)}A${f(r)} ${f(r)} 0 0 0 ${P2(x, y + r)}A${rx} ${f(r)} 0 0 ${k > 0 ? 1 : 0} ${P2(x, y - r)}Z`;
  return s + `<path d="${d}" ${K.art ? K.st(0.7) : `fill="${K.P.luna}"`}/>`;
}
function conjSym(x, y, r, K) {
  const R = r * 0.62;
  return circ(x, y, r, K.st(0.6)) + crescent(x, y + r * 0.24, R, 0, -R * 0.36, R * 0.86, K.fs(K.P.luna, 1.1)) +
    sunSym(x, y - r * 0.13, r * 0.42, K, 12);
}
function eclipseSym(x, y, r, K) {
  const rr = rng(99);
  let s = '';
  for (let i = 0; i < 36; i++) {
    const a = i * TAU / 36, l = r * (0.62 + 0.38 * rr() ** 1.5);
    const [x1, y1] = polar(x, y, r * 0.52, a), [x2, y2] = polar(x, y, l, a);
    s += seg(x1, y1, x2, y2, K.st(0.5, K.P.glow));
  }
  s += circ(x, y, r * 0.52, `fill="${K.art ? 'none' : K.dark}" stroke="${K.art ? K.P.line : K.P.glow}" stroke-width="${f(K.lw * 1.6)}"`);
  const [bx, by] = polar(x, y, r * 0.52, -PI / 4);
  return s + circ(bx, by, r * 0.07, K.dot(K.P.glow));
}
const STAR_K = { 5: 2, 6: 2, 7: 3, 8: 3, 9: 4, 10: 3, 11: 4, 12: 5 };
function starPath(x, y, r, n, k, rot = -PI / 2) {
  const v = Array.from({ length: n }, (_, i) => polar(x, y, r, rot + i * TAU / n));
  const seen = new Set();
  let d = '';
  for (let s0 = 0; s0 < n; s0++) {
    if (seen.has(s0)) continue;
    let i = s0;
    const pts = [];
    do { seen.add(i); pts.push(v[i]); i = (i + k) % n; } while (i !== s0);
    d += pathD(pts);
  }
  return d;
}
function starSym(x, y, r, K) {
  const n = clamp(K.n | 0, 5, 12);
  return circ(x, y, r, K.st(0.8)) + `<path d="${starPath(x, y, r * 0.92, n, STAR_K[n])}" ${K.fs(K.metal, 1)}/>` +
    circ(x, y, r * 0.08, K.dot(K.P.line));
}
function shatSym(x, y, r, K) {
  const R = r * 0.92;
  const up = [0, 1, 2].map(i => polar(x, y, R, -PI / 2 + i * TAU / 3));
  const dn = [0, 1, 2].map(i => polar(x, y, R, PI / 2 + i * TAU / 3));
  return circ(x, y, r, K.st(0.8)) + poly(dn, K.ft(K.P.luna, 1, 0.8)) +
    poly(up, K.ft(K.P.sol, 1, 0.7)) + circ(x, y, r * 0.07, K.dot(K.P.line));
}
function lotusRing(x, y, ri, ro, n, K, fill, rot = 0, w = 0.6) {
  let s = '';
  const hw = PI / n * 1.05;
  for (let i = 0; i < n; i++) {
    const a = rot + i * TAU / n - PI / 2;
    const b1 = polar(x, y, ri, a - hw), b2 = polar(x, y, ri, a + hw), tip = polar(x, y, ro, a);
    const c1 = polar(x, y, ri + (ro - ri) * 0.7, a - hw * 0.95), c2 = polar(x, y, ri + (ro - ri) * 0.7, a + hw * 0.95);
    s += `<path d="M${P2(b1[0], b1[1])}Q${P2(c1[0], c1[1])} ${P2(tip[0], tip[1])}Q${P2(c2[0], c2[1])} ${P2(b2[0], b2[1])}Z" ${K.fs(fill, w)}/>`;
  }
  return s;
}
function lotusSym(x, y, r, K) {
  let s = circ(x, y, r, K.st(0.6)) + lotusRing(x, y, r * 0.32, r * 0.96, 8, K, mix(K.P.luna, K.metal, 0.3), PI / 8) +
    lotusRing(x, y, r * 0.3, r * 0.78, 8, K, K.metal, 0) + circ(x, y, r * 0.3, K.fs(K.P.sol, 0.9));
  for (let i = 0; i < 8; i++) { const [px, py] = polar(x, y, r * 0.19, i * TAU / 8); s += circ(px, py, r * 0.03, K.dot(K.P.line)); }
  return s + circ(x, y, r * 0.06, K.dot(K.P.line));
}
/* Sri Yantra, simplified: nine triangles on the traditional 48-part diameter. */
const SRI = [
  [6, 48, 0], [12, 42, 0], [17, 36, 0], [20, 30, 10.3], [23, 31, 4.8],
  [42, 0, 0], [36, 6, 0], [30, 12, 0], [27, 17, 10.9]
];
function sriSym(x, y, r, K) {
  const q = r * 0.84, gw = r * 0.2, gd = r * 0.14;
  const side = [[-q, -q], [-gw, -q], [-gw, -q - gd * 0.55], [-gw * 1.45, -q - gd * 0.55], [-gw * 1.45, -q - gd],
    [gw * 1.45, -q - gd], [gw * 1.45, -q - gd * 0.55], [gw, -q - gd * 0.55], [gw, -q]];
  const rot = (p, k) => (k === 0 ? p : k === 1 ? [-p[1], p[0]] : k === 2 ? [-p[0], -p[1]] : [p[1], -p[0]]);
  const bp = sc => {
    const pts = [];
    for (let k = 0; k < 4; k++) side.forEach(p => { const [u, v] = rot(p, k); pts.push([x + u * sc, y + v * sc]); });
    return pts;
  };
  let s = poly(bp(1), K.fs(mix(K.P.stone, K.P.sol, 0.25), 1)) + poly(bp(0.95), K.st(0.6)) + poly(bp(0.9), K.st(0.6));
  s += circ(x, y, r * 0.8, K.fs(mix(K.P.stone, K.P.luna, 0.15), 0.7)) + circ(x, y, r * 0.77, K.st(0.5)) + circ(x, y, r * 0.74, K.st(0.5));
  s += lotusRing(x, y, r * 0.58, r * 0.73, 16, K, mix(K.P.luna, K.metal, 0.4), 0, 0.5) + circ(x, y, r * 0.58, K.st(0.5));
  s += lotusRing(x, y, r * 0.47, r * 0.585, 8, K, K.metal, PI / 8, 0.5);
  s += circ(x, y, r * 0.47, K.fs(mix(K.P.inner, K.P.sol, 0.12), 0.7));
  const Rt = r * 0.46, u = 2 * Rt / 48, Y = k => y - Rt + k * u;
  const onC = k => Math.sqrt(Math.max(0, Rt * Rt - (Rt - k * u) * (Rt - k * u)));
  SRI.forEach(([b, ap, hw], i) => {
    const w = hw ? hw * u : onC(b);
    s += poly([[x - w, Y(b)], [x + w, Y(b)], [x, Y(ap)]], K.ft(i < 5 ? K.P.luna : K.P.sol, 0.55, 0.16));
  });
  return s + circ(x, Y(25.7), r * 0.025, K.dot(K.P.line));
}
function taijituSym(x, y, r, K) {
  const h = r / 2;
  const d = `M${P2(x, y - r)}A${f(r)} ${f(r)} 0 0 1 ${P2(x, y + r)}A${f(h)} ${f(h)} 0 0 1 ${P2(x, y)}A${f(h)} ${f(h)} 0 0 0 ${P2(x, y - r)}Z`;
  return `<g transform="rotate(${K.sunLeft ? 180 : 0} ${f(x)} ${f(y)})">` + circ(x, y, r, K.fs(K.P.luna, 1.1)) +
    `<path d="${d}" ${K.fs(K.P.sol, 0.6)}/>` + circ(x, y - h, r * 0.14, K.dot(K.P.sol)) +
    circ(x, y + h, r * 0.14, K.art ? K.st(0.8) : `fill="${K.P.luna}"`) + '</g>';
}
/* One tomoe tadpole of an n-fold swirl: round head at angle phi, tail
   sweeping clockwise round the outside and tapering to a point. */
function tadpoleD(x, y, R, phi, n) {
  const h = R * 0.3, d0 = R * 0.6, Ro = d0 + h, al = TAU / n * 0.9, N = 28, outer = [], inner = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, th = phi + al * t;
    outer.push(polar(x, y, Ro, th));
    inner.push(polar(x, y, Ro - 2 * h * (1 - t) ** 1.5, th));
  }
  const Hc = polar(x, y, d0, phi);
  return pathD(outer.concat(inner.reverse().slice(1)), false) + arcTo(Hc[0], Hc[1], h, phi + PI, phi + TAU, 1) + 'Z';
}
function tomoeSym(x, y, r, K) {
  const cols = [K.P.sol, K.metal, K.P.luna];
  let s = circ(x, y, r, K.fs(mix(K.P.inner, K.metal, 0.1), 0.9));
  for (let i = 0; i < 3; i++) s += `<path d="${tadpoleD(x, y, r * 0.95, -PI / 2 + i * TAU / 3, 3)}" ${K.fs(cols[i], 0.9)}/>`;
  return s;
}
const TADPOLE = tadpoleD(0, 0, 100, 0, 3);
function spiralSym(x, y, r, K) {
  const b = Math.log(PHI) / (PI / 2), tmax = 3.4 * PI, r0 = r * 0.95 / Math.exp(b * tmax);
  let s = circ(x, y, r, K.st(0.6));
  [K.P.sol, K.P.luna].forEach((col, j) => {
    const pts = [];
    for (let i = 0; i <= 120; i++) { const t = tmax * i / 120; pts.push(polar(x, y, r0 * Math.exp(b * t), t + j * PI + (K.sunLeft ? PI : 0))); }
    s += `<path d="${pathD(pts, false)}" fill="none" stroke="${K.art ? K.P.line : col}" stroke-width="${f(K.lw * 2.2)}"/>`;
  });
  return s + circ(x, y, r * 0.06, K.dot(K.P.line));
}
function seedSym(x, y, r, K) {
  const R = r / 2;
  let s = circ(x, y, r, K.fs(mix(K.P.inner, K.metal, 0.12), 0.9)) + circ(x, y, R, K.st(0.8, K.metal));
  for (let i = 0; i < 6; i++) { const [px, py] = polar(x, y, R, i * TAU / 6 - PI / 2); s += circ(px, py, R, K.st(0.8, K.metal)); }
  return s;
}
function flowerSym(x, y, r, K) {
  const R = r / 3, cs = [[x, y]];
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 - PI / 2;
    cs.push(polar(x, y, R, a), polar(x, y, 2 * R, a), polar(x, y, R3 * R, a + PI / 6));
  }
  let s = circ(x, y, r, K.fs(mix(K.P.inner, K.metal, 0.12), 1.1));
  cs.forEach(p => { s += circ(p[0], p[1], R, K.st(0.7, K.metal)); });
  return s + circ(x, y, r * 1.04, K.st(0.6));
}
function vesicaSym(x, y, r, K) {
  const R = r * 2 / 3, d = R / 2, hh = Math.sqrt(R * R - d * d), sl = K.sunLeft ? -1 : 1;
  const lens = `M${P2(x, y - hh)}A${f(R)} ${f(R)} 0 0 1 ${P2(x, y + hh)}A${f(R)} ${f(R)} 0 0 1 ${P2(x, y - hh)}Z`;
  return circ(x + sl * d, y, R, K.ft(K.P.sol, 1, 0.55)) + circ(x - sl * d, y, R, K.ft(K.P.luna, 1, 0.55)) +
    `<path d="${lens}" ${K.fs(K.P.glow, 1.3)}/>` + circ(x, y, r * 0.06, K.dot(K.P.line));
}
function stoneSym(x, y, r, K) {
  const rt = r * 0.97, tri = [0, 1, 2].map(i => polar(x, y, rt, -PI / 2 + i * TAU / 3));
  const side = rt * R3, ht = rt * 1.5, sq = side * ht / (side + ht), by = y + rt / 2;
  const icy = by - sq / 2, ir = sq / 2;
  return circ(x, y, r, K.fs(mix(K.P.inner, K.metal, 0.1), 1.1)) + poly(tri, K.fs(mix(K.P.stone, K.P.sol, 0.3), 1)) +
    `<rect x="${f(x - sq / 2)}" y="${f(by - sq)}" width="${f(sq)}" height="${f(sq)}" ${K.fs(mix(K.P.stone, K.P.luna, 0.3), 1)}/>` +
    circ(x, icy, ir, K.fs(K.P.inner, 1)) + sunSym(x - ir * 0.45, icy, ir * 0.42, K, 8) + moonSym(x + ir * 0.45, icy, ir * 0.42, K);
}
function kundliSym(x, y, r, K) {
  const q = r * 0.8, A = [x - q, y - q], B = [x + q, y - q], C = [x + q, y + q], D = [x - q, y + q];
  return poly([A, B, C, D], K.fs(mix(K.P.stone, K.P.sol, 0.25), 1.2)) +
    poly([[x, y - q], [x + q, y], [x, y + q], [x - q, y]], K.fs(mix(K.P.stone, K.P.luna, 0.35), 1)) +
    seg(A[0], A[1], C[0], C[1], K.st(1)) + seg(B[0], B[1], D[0], D[1], K.st(1)) +
    sunSym(x, y - q * 0.5, q * 0.22, K, 8) + moonSym(x, y + q * 0.5, q * 0.2, K) + circ(x, y, q * 0.04, K.dot(K.P.line));
}
function tripleSym(x, y, r, K) {
  const R = r * 0.3, at = K.fs(K.P.luna, 1.1);
  return circ(x, y, R, at) + crescent(x - r * 0.64, y, R, -R * 0.45, 0, R * 0.85, at) + crescent(x + r * 0.64, y, R, R * 0.45, 0, R * 0.85, at);
}
function eyeSym(x, y, r, K) {
  const s2 = r * 0.42, rho = (r * r + s2 * s2) / (2 * s2);
  const almond = `M${P2(x - r, y)}A${f(rho)} ${f(rho)} 0 0 1 ${P2(x + r, y)}A${f(rho)} ${f(rho)} 0 0 1 ${P2(x - r, y)}Z`;
  let s = '';
  for (let i = 0; i < 9; i++) {
    const a = -PI / 2 + (i - 4) * 0.26, [x1, y1] = polar(x, y + r * 0.1, r * 0.6, a), [x2, y2] = polar(x, y + r * 0.1, r * 0.92, a);
    s += seg(x1, y1, x2, y2, K.st(1, K.metal));
  }
  return s + `<path d="${almond}" ${K.fs(K.P.glow, 1.2)}/>` + circ(x, y, r * 0.36, K.fs(K.metal, 1)) +
    circ(x, y, r * 0.16, K.dot(K.dark)) + (K.art ? '' : circ(x + r * 0.1, y - r * 0.1, r * 0.05, `fill="${K.P.glow}"`));
}
/* A ribbon of varying half width along a polyline. */
function ribbon(pts, wf, at) {
  const Lp = [], Rp = [], n = pts.length - 1;
  for (let i = 0; i <= n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    const w = wf(i / n);
    Lp.push([pts[i][0] - ty * w, pts[i][1] + tx * w]);
    Rp.push([pts[i][0] + ty * w, pts[i][1] - tx * w]);
  }
  return poly(Lp.concat(Rp.reverse()), at);
}
function serpentHead(p, q, w, color, K) {
  const ang = Math.atan2(p[1] - q[1], p[0] - q[0]) * 180 / PI;
  return `<g transform="translate(${P2(p[0], p[1])}) rotate(${f(ang)})">` +
    `<path d="M${P2(w * 2.5, 0)}L${P2(w * 3.5, 0)}M${P2(w * 3.4, 0)}L${P2(w * 3.9, -w * 0.4)}M${P2(w * 3.4, 0)}L${P2(w * 3.9, w * 0.4)}" ${K.st(0.7, '#d2452b')}/>` +
    `<ellipse cx="${f(w * 0.9)}" cy="0" rx="${f(w * 1.75)}" ry="${f(w * 1.2)}" ${K.fs(color, 0.9)}/>` +
    circ(w * 1.45, -w * 0.5, w * 0.24, K.dot(K.P.line)) + circ(w * 1.45, w * 0.5, w * 0.24, K.dot(K.P.line)) + '</g>';
}
/* A serpent: tail at pts[0], head at the end. */
function serpent(pts, w, color, K, head = true) {
  let s = ribbon(pts, t => w * Math.min(1, 0.14 + t * 1.7), K.fs(color, 0.8));
  if (!K.art) s += `<path d="${pathD(pts.slice(Math.floor(pts.length * 0.12)), false)}" fill="none" stroke="${K.P.line}" stroke-opacity=".4" stroke-width="${f(w * 0.45)}" stroke-dasharray="${f(w * 0.35)} ${f(w * 0.85)}"/>`;
  if (head) s += serpentHead(pts[pts.length - 1], pts[pts.length - 3], w, color, K);
  return s;
}
function ouroSym(x, y, r, K) {
  const R = r * 0.72, a0 = -PI / 2 + 0.35, pts = [];
  for (let i = 0; i <= 90; i++) pts.push(polar(x, y, R, a0 + i / 90 * (TAU - 0.62)));
  return circ(x, y, r, K.st(0.5)) + serpent(pts, r * 0.11, K.metal, K) + sunSym(x, y, r * 0.34, K, 12);
}

/* ---------- Hindu signs ---------- */
/* A roundel behind a sign, so a thin mark reads on any background. */
const medal = (x, y, r, K) => circ(x, y, r, K.fs(mix(K.P.inner, K.metal, 0.12), 1.1)) + circ(x, y, r * 0.9, K.st(0.5));
/* A sign drawn as a thick stroke: gold with a dark edge, or hollow in line art. */
function glyph(d, w, K, col, extra = '') {
  const edge = K.lw * 1.4;
  return `<path d="${d}" fill="none" stroke="${K.P.line}" stroke-width="${f(w + edge)}"${extra}/>` +
    `<path d="${d}" fill="none" stroke="${K.art ? K.paper : col || K.metal}" stroke-width="${f(Math.max(0.5, w - (K.art ? edge : 0)))}"${extra}/>`;
}
const KUMKUM = '#c23b22';
/* The written sign Om, outlined from Tiro Devanagari Sanskrit (SIL Open Font
   License) and centred in a box 100 units wide. */
const OM = 'M34 31.9Q31.7 31.9 28.9 31Q26.2 30 23.2 27.3Q20.2 24.5 17.1 19.3Q15.2 21 13 22Q10.8 23.1 7.9 23.1Q5.5 23.1 2.9 22.2Q0.3 21.3-1.5 20.1L-2 20.3Q-0.8 23.7-0.8 26.8Q-0.8 31.7-3.1 35.6Q-5.5 39.5-9.7 41.7Q-13.8 43.9-19.1 43.9Q-26.4 43.9-31.8 40.1Q-37.3 36.2-41.7 29.9Q-46 23.5-50 15.9L-45.8 13.5Q-43.8 17.1-41.6 21Q-39.3 24.8-36.5 28.3Q-33.8 31.7-30.4 33.8Q-26.9 35.9-22.7 35.9Q-19 35.9-15.8 34.1Q-12.6 32.3-10.5 29.2Q-8.5 26.2-8.5 22.2Q-8.5 17.4-11.2 15.2Q-13.9 13-17.5 13Q-20.6 13-24 14.3Q-27.3 15.6-29.8 16.8L-34.5 8.7Q-31.6 7.1-28 5.7Q-24.4 4.4-20.6 4.4Q-20.2 4.4-19.6 4.4Q-16.7 2.3-15.1-0.5Q-13.6-3.3-13.6-6.2Q-13.6-9.3-15.5-11.3Q-17.3-13.4-21.2-13.4Q-24.5-13.4-29.3-11.9Q-34.1-10.4-38.6-7.5L-43.5-15.8Q-38.6-18.7-33.7-20Q-28.8-21.3-25.2-21.3Q-20-21.3-16.4-19Q-12.8-16.8-10.6-13.2Q-8.4-9.7-7.3-6.1Q-6.3-2.4-6.3 0.4Q-6.3 2.1-6.8 4.2Q-7.4 6.4-9.5 8.7Q-7.1 11.7-4.1 13.7Q-1.1 15.7 2.6 15.7Q6.5 15.7 9.3 13.6Q12 11.6 14.3 8.6Q16.7 5.6 19 2.7Q21.4-0.2 24.4-2.3Q27.5-4.3 31.9-4.3Q36.5-4.3 40.7-1.8Q44.8 0.7 47.4 5Q50 9.4 50 15.1Q50 20.2 47.8 24Q45.7 27.7 42.1 29.8Q38.5 31.9 34 31.9ZM-12-33.7L-8.3-35.7Q-4.4-28.5-0.4-25.6Q3.5-22.6 7.2-22.6Q10.9-22.6 13.8-24.9Q16.7-27.2 18.7-30.5Q20.8-33.8 21.9-36.8L29.5-30.9Q26.4-22.5 21-19Q15.7-15.5 10-15.5Q2.6-15.5-2.8-20.5Q-8.3-25.5-12-33.7ZM20.4 15.6Q22.3 20 25.4 21.9Q28.6 23.7 31 23.7Q33.6 23.7 36.4 22.2Q39.2 20.6 41.2 17.7Q43.2 14.7 43.2 10.6Q43.2 7.1 41.2 4.7Q39.3 2.4 35.5 2.4Q32 2.4 29.5 4.5Q26.9 6.5 24.8 9.5Q22.6 12.6 20.4 15.6ZM-0.2-36.8L6.8-43.9L14-36.8L6.8-29.8Z';
function omSym(x, y, r, K) {
  return medal(x, y, r, K) +
    `<path d="${OM}" transform="translate(${P2(x, y + r * 0.03)}) scale(${(r * 0.0128).toFixed(4)})" ${K.fs(K.metal, 1 / (r * 0.0128))}/>`;
}
function trishulaSym(x, y, r, K) {
  const blade = mix(K.metal, K.P.glow, 0.25);
  const side = sg => {
    const X = v => x + sg * v * r;
    return `<path d="M${P2(X(0.06), y - r * 0.24)}C${P2(X(0.56), y - r * 0.24)} ${P2(X(0.64), y - r * 0.62)} ${P2(X(0.4), y - r * 0.93)}` +
      `C${P2(X(0.44), y - r * 0.64)} ${P2(X(0.34), y - r * 0.43)} ${P2(X(0.06), y - r * 0.4)}Z" ${K.fs(blade, 0.9)}/>`;
  };
  return `<rect x="${f(x - r * 0.045)}" y="${f(y - r * 0.38)}" width="${f(r * 0.09)}" height="${f(r * 1.34)}" ${K.fs(mix(K.P.stone, K.metal, 0.6), 0.8)}/>` +
    side(-1) + side(1) +
    `<path d="M${P2(x, y - r * 0.99)}C${P2(x + r * 0.15, y - r * 0.76)} ${P2(x + r * 0.13, y - r * 0.55)} ${P2(x, y - r * 0.36)}C${P2(x - r * 0.13, y - r * 0.55)} ${P2(x - r * 0.15, y - r * 0.76)} ${P2(x, y - r * 0.99)}Z" ${K.fs(blade, 0.9)}/>` +
    `<rect x="${f(x - r * 0.14)}" y="${f(y - r * 0.44)}" width="${f(r * 0.28)}" height="${f(r * 0.1)}" rx="${f(r * 0.03)}" ${K.fs(K.metal, 0.8)}/>` +
    poly([[x - r * 0.14, y - r * 0.1], [x + r * 0.14, y - r * 0.1], [x, y + r * 0.04]], K.fs(K.P.sol, 0.7)) +
    poly([[x, y + r * 0.04], [x + r * 0.14, y + r * 0.18], [x - r * 0.14, y + r * 0.18]], K.fs(K.P.luna, 0.7)) +
    `<path d="M${P2(x + r * 0.03, y + r * 0.04)}Q${P2(x + r * 0.22, y - r * 0.02)} ${P2(x + r * 0.27, y + r * 0.14)}" ${K.st(0.6)}/>` + circ(x + r * 0.27, y + r * 0.17, r * 0.04, K.fs(K.metal, 0.5));
}
/* The Hindu swastika stands square, its arms turning clockwise, with a dot in each quarter. */
function svastikaSym(x, y, r, K) {
  const L = r * 0.54, col = mix(K.P.sol, KUMKUM, 0.6);
  const d = `M${P2(x, y)}L${P2(x, y - L)}L${P2(x + L, y - L)}M${P2(x, y)}L${P2(x + L, y)}L${P2(x + L, y + L)}` +
    `M${P2(x, y)}L${P2(x, y + L)}L${P2(x - L, y + L)}M${P2(x, y)}L${P2(x - L, y)}L${P2(x - L, y - L)}`;
  let s = medal(x, y, r, K) + glyph(d, r * 0.13, K, col, ' stroke-linecap="square" stroke-linejoin="miter"');
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j]) => { s += circ(x + i * L * 0.5, y + j * L * 0.5, r * 0.075, K.fs(col, 0.6)); });
  return s;
}
function shankhaSym(x, y, r, K) {
  const pt = (u, v) => P2(x + u * r, y + v * r);
  const shell = mix(K.P.luna, K.P.glow, 0.55), mouth = mix(K.P.glow, '#e59a8c', 0.45);
  return `<path d="M${pt(0, -0.98)}Q${pt(0.06, -0.9)} ${pt(0.12, -0.86)}L${pt(0.2, -0.8)}Q${pt(0.27, -0.72)} ${pt(0.3, -0.66)}L${pt(0.4, -0.6)}` +
    `Q${pt(0.5, -0.52)} ${pt(0.53, -0.42)}C${pt(0.64, -0.2)} ${pt(0.68, 0.05)} ${pt(0.63, 0.22)}C${pt(0.55, 0.5)} ${pt(0.3, 0.72)} ${pt(0.1, 0.98)}` +
    `C${pt(-0.15, 0.72)} ${pt(-0.48, 0.5)} ${pt(-0.54, 0.15)}C${pt(-0.58, -0.1)} ${pt(-0.56, -0.3)} ${pt(-0.48, -0.42)}Q${pt(-0.4, -0.52)} ${pt(-0.36, -0.6)}` +
    `L${pt(-0.27, -0.66)}Q${pt(-0.2, -0.74)} ${pt(-0.17, -0.8)}L${pt(-0.1, -0.86)}Q${pt(-0.05, -0.9)} ${pt(0, -0.98)}Z" ${K.fs(shell, 1.1)}/>` +
    `<path d="M${pt(-0.1, -0.86)}Q${pt(0.01, -0.82)} ${pt(0.12, -0.86)}M${pt(-0.27, -0.66)}Q${pt(0.02, -0.58)} ${pt(0.3, -0.66)}M${pt(-0.48, -0.42)}Q${pt(0.02, -0.3)} ${pt(0.53, -0.42)}" ${K.st(0.8)}/>` +
    `<path d="M${pt(0.16, -0.3)}C${pt(0.5, -0.22)} ${pt(0.62, 0.2)} ${pt(0.5, 0.4)}C${pt(0.4, 0.6)} ${pt(0.22, 0.78)} ${pt(0.12, 0.88)}C${pt(0.2, 0.5)} ${pt(0.22, 0.1)} ${pt(0.16, -0.3)}Z" ${K.fs(mouth, 0.8)}/>` +
    `<path d="M${pt(-0.26, -0.24)}Q${pt(-0.22, 0.4)} ${pt(0.06, 0.86)}" ${K.st(0.55)}/>`;
}
/* Sudarshana chakra: a spinning discus with a blazing rim. */
function chakraSym(x, y, r, K) {
  let s = '';
  const N = 16, rb = r * 0.78;
  for (let i = 0; i < N; i++) {
    const a = -PI / 2 + i * TAU / N, hw = PI / N * 0.9;
    const b1 = polar(x, y, rb, a - hw), b2 = polar(x, y, rb, a + hw), tip = polar(x, y, r * 0.99, a + hw * 0.9);
    const c1 = polar(x, y, r * 0.93, a - hw * 0.15), c2 = polar(x, y, r * 0.84, a + hw * 0.95);
    s += `<path d="M${P2(b1[0], b1[1])}Q${P2(c1[0], c1[1])} ${P2(tip[0], tip[1])}Q${P2(c2[0], c2[1])} ${P2(b2[0], b2[1])}Z" ${K.fs(mix(K.P.sol, KUMKUM, 0.3), 0.6)}/>`;
  }
  s += circ(x, y, rb, K.fs(K.metal, 1)) + circ(x, y, r * 0.66, K.fs(mix(K.P.inner, K.metal, 0.15), 0.8));
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8 + PI / 8;
    s += poly([polar(x, y, r * 0.17, a), polar(x, y, r * 0.42, a - 0.1), polar(x, y, r * 0.66, a), polar(x, y, r * 0.42, a + 0.1)], K.fs(K.metal, 0.7));
  }
  return s + circ(x, y, r * 0.17, K.fs(K.P.sol, 0.8)) + circ(x, y, r * 0.06, K.dot(K.P.line));
}
/* Damaru: Shiva's hourglass drum, two cones meeting at a point. */
function damaruSym(x, y, r, K) {
  const hw = r * 0.42, hy = r * 0.62, ry = r * 0.12, nw = r * 0.05;
  const ell = (cy, fill) => `<ellipse cx="${f(x)}" cy="${f(cy)}" rx="${f(hw)}" ry="${f(ry)}" ${K.fs(fill, 0.9)}/>`;
  let s = '';
  [-1, 1].forEach(sd => {
    s += `<path d="M${P2(x + sd * nw, y + r * 0.04)}Q${P2(x + sd * r * 0.36, y - r * 0.12)} ${P2(x + sd * r * 0.58, y + r * 0.16)}" ${K.st(0.7)}/>` +
      circ(x + sd * r * 0.6, y + r * 0.22, r * 0.075, K.fs(K.metal, 0.7));
  });
  s += poly([[x - hw, y - hy], [x + hw, y - hy], [x + nw, y], [x - nw, y]], K.fs(K.P.sol, 1)) +
    poly([[x - nw, y], [x + nw, y], [x + hw, y + hy], [x - hw, y + hy]], K.fs(K.P.luna, 1)) +
    `<path d="M${P2(x - hw * 0.7, y - hy + ry * 0.4)}L${P2(x + hw * 0.7, y + hy - ry * 0.4)}M${P2(x + hw * 0.7, y - hy + ry * 0.4)}L${P2(x - hw * 0.7, y + hy - ry * 0.4)}` +
    `M${P2(x - hw * 0.25, y - hy + ry)}L${P2(x + hw * 0.25, y + hy - ry)}M${P2(x + hw * 0.25, y - hy + ry)}L${P2(x - hw * 0.25, y + hy - ry)}" ${K.st(0.45)}/>` +
    ell(y + hy, mix(K.P.luna, K.P.glow, 0.4)) + ell(y - hy, mix(K.P.sol, K.P.glow, 0.4)) +
    `<rect x="${f(x - nw * 2.2)}" y="${f(y - r * 0.05)}" width="${f(nw * 4.4)}" height="${f(r * 0.1)}" rx="${f(r * 0.03)}" ${K.fs(K.metal, 0.7)}/>`;
  return s;
}
/* Shiva linga standing in the yoni: the meeting of the two poles. */
function lingamSym(x, y, r, K) {
  const stone = mix(K.P.stone, K.P.line, 0.14), yoni = mix(K.P.stone, K.P.sol, 0.38), linga = mix(K.P.inner, K.metal, 0.42);
  let s = `<rect x="${f(x - r * 0.62)}" y="${f(y + r * 0.74)}" width="${f(r * 1.24)}" height="${f(r * 0.2)}" ${K.fs(stone, 0.9)}/>` +
    `<rect x="${f(x - r * 0.5)}" y="${f(y + r * 0.58)}" width="${f(r)}" height="${f(r * 0.16)}" ${K.fs(stone, 0.9)}/>` +
    `<path d="M${P2(x - r * 0.68, y + r * 0.38)}L${P2(x + r * 0.62, y + r * 0.38)}L${P2(x + r * 0.98, y + r * 0.41)}L${P2(x + r * 0.98, y + r * 0.49)}L${P2(x + r * 0.6, y + r * 0.58)}L${P2(x - r * 0.6, y + r * 0.58)}Q${P2(x - r * 0.74, y + r * 0.48)} ${P2(x - r * 0.68, y + r * 0.38)}Z" ${K.fs(yoni, 1)}/>` +
    `<ellipse cx="${f(x - r * 0.03)}" cy="${f(y + r * 0.38)}" rx="${f(r * 0.65)}" ry="${f(r * 0.07)}" ${K.fs(mix(yoni, K.P.inner, 0.35), 0.8)}/>` +
    `<path d="M${P2(x - r * 0.27, y + r * 0.39)}V${f(y - r * 0.42)}A${f(r * 0.27)} ${f(r * 0.3)} 0 0 1 ${P2(x + r * 0.27, y - r * 0.42)}V${f(y + r * 0.39)}Z" ${K.fs(linga, 1.1)}/>`;
  [-0.34, -0.23, -0.12].forEach(k => {
    s += `<path d="M${P2(x - r * 0.2, y + k * r)}Q${P2(x, y + (k - 0.035) * r)} ${P2(x + r * 0.2, y + k * r)}" fill="none" stroke="${K.art ? K.P.line : mix(K.P.glow, '#ffffff', 0.5)}" stroke-width="${f(Math.max(K.lw * 0.6, r * 0.035))}"/>`;
  });
  return s + circ(x, y - r * 0.24, r * 0.045, K.fs(KUMKUM, 0.4));
}
/* Tripundra: three lines of sacred ash and a red dot. */
function tilakSym(x, y, r, K) {
  let s = medal(x, y, r, K);
  const ash = mix(K.P.glow, '#ffffff', 0.4);
  [-0.26, 0, 0.26].forEach(k => {
    const yy = y + k * r;
    s += glyph(`M${P2(x - r * 0.55, yy + r * 0.05)}Q${P2(x, yy - r * 0.09)} ${P2(x + r * 0.55, yy + r * 0.05)}`, r * 0.11, K, ash);
  });
  return s + circ(x, y - r * 0.02, r * 0.1, K.fs(KUMKUM, 0.7));
}
/* Purna kalasha: the full pot, crowned with mango leaves and a coconut. */
function kalashaSym(x, y, r, K) {
  const X = v => f(x + v * r), Y = v => f(y + v * r), pt = (u, v) => X(u) + ' ' + Y(v);
  const leaf = mix(K.metal, '#3f7f3a', 0.65), nut = mix(K.P.stone, '#8a5a2b', 0.7);
  let s = '';
  [-150, -122, -90, -58, -30].forEach(deg => {
    const a = deg * PI / 180, b = [x, y - r * 0.3], tip = polar(b[0], b[1], r * 0.62, a);
    const m1 = polar(b[0], b[1], r * 0.34, a - 0.32), m2 = polar(b[0], b[1], r * 0.34, a + 0.32);
    s += `<path d="M${P2(b[0], b[1])}Q${P2(m1[0], m1[1])} ${P2(tip[0], tip[1])}Q${P2(m2[0], m2[1])} ${P2(b[0], b[1])}Z" ${K.fs(leaf, 0.7)}/>` + seg(b[0], b[1], tip[0], tip[1], K.st(0.4));
  });
  s += `<path d="M${pt(-0.2, -0.27)}C${pt(-0.18, -0.12)} ${pt(-0.56, -0.05)} ${pt(-0.56, 0.36)}C${pt(-0.56, 0.76)} ${pt(-0.22, 0.92)} ${pt(0, 0.92)}` +
    `C${pt(0.22, 0.92)} ${pt(0.56, 0.76)} ${pt(0.56, 0.36)}C${pt(0.56, -0.05)} ${pt(0.18, -0.12)} ${pt(0.2, -0.27)}Z" ${K.fs(K.metal, 1.1)}/>` +
    `<path d="M${pt(-0.53, 0.2)}Q${pt(0, 0.32)} ${pt(0.53, 0.2)}M${pt(-0.55, 0.3)}Q${pt(0, 0.42)} ${pt(0.55, 0.3)}" ${K.st(0.6)}/>` +
    `<ellipse cx="${f(x)}" cy="${f(y - r * 0.28)}" rx="${f(r * 0.28)}" ry="${f(r * 0.06)}" ${K.fs(K.metal, 0.9)}/>` +
    `<ellipse cx="${f(x)}" cy="${f(y - r * 0.53)}" rx="${f(r * 0.2)}" ry="${f(r * 0.25)}" ${K.fs(nut, 0.9)}/>` +
    `<path d="M${pt(-0.05, -0.76)}L${pt(-0.09, -0.86)}M${pt(0, -0.77)}L${pt(0, -0.9)}M${pt(0.05, -0.76)}L${pt(0.09, -0.86)}" ${K.st(0.6)}/>`;
  for (let i = -2; i <= 2; i++) s += circ(x + i * r * 0.2, y + r * (0.47 - Math.abs(i) * 0.02), r * 0.03, K.dot(K.P.line));
  return s;
}
/* Diya: a clay oil lamp with its flame. */
function diyaSym(x, y, r, K) {
  const X = v => f(x + v * r), Y = v => f(y + v * r), pt = (u, v) => X(u) + ' ' + Y(v);
  return (K.art ? '' : circ(x, y - r * 0.3, r * 0.55, `fill="${K.P.glow}" opacity=".22"`)) +
    `<path d="M${pt(-0.1, 0.62)}L${pt(-0.2, 0.8)}L${pt(0.2, 0.8)}L${pt(0.1, 0.62)}Z" ${K.fs(mix(K.P.stone, '#b5651d', 0.55), 0.8)}/>` +
    `<path d="M${pt(-0.7, 0.2)}C${pt(-0.6, 0.66)} ${pt(0.6, 0.66)} ${pt(0.7, 0.2)}Z" ${K.fs(mix(K.P.stone, '#b5651d', 0.55), 1.1)}/>` +
    `<ellipse cx="${X(0)}" cy="${Y(0.2)}" rx="${f(r * 0.7)}" ry="${f(r * 0.1)}" ${K.fs(mix(K.P.inner, K.P.sol, 0.3), 0.9)}/>` +
    `<path d="M${pt(0, 0.16)}C${pt(-0.24, 0.02)} ${pt(-0.17, -0.4)} ${pt(0, -0.86)}C${pt(0.17, -0.4)} ${pt(0.24, 0.02)} ${pt(0, 0.16)}Z" ${K.fs(mix(K.P.sol, KUMKUM, 0.25), 0.9)}/>` +
    `<path d="M${pt(0, 0.1)}C${pt(-0.11, 0.02)} ${pt(-0.08, -0.22)} ${pt(0, -0.46)}C${pt(0.08, -0.22)} ${pt(0.11, 0.02)} ${pt(0, 0.1)}Z" ${K.art ? K.st(0.5) : `fill="${K.P.glow}"`}/>`;
}
/* Rangoli: a threshold drawing of coloured powder and petals. */
function rangoliSym(x, y, r, K) {
  const red = mix(K.P.sol, KUMKUM, 0.6);
  let s = circ(x, y, r * 0.99, K.st(0.5));
  for (let i = 0; i < 32; i++) { const [px, py] = polar(x, y, r * 0.93, i * TAU / 32); s += circ(px, py, r * 0.025, K.dot(i % 2 ? K.P.sol : K.P.luna)); }
  s += lotusRing(x, y, r * 0.52, r * 0.88, 16, K, red, PI / 16, 0.5) + lotusRing(x, y, r * 0.4, r * 0.72, 8, K, K.P.sol, 0, 0.5) +
    circ(x, y, r * 0.42, K.fs(K.P.luna, 0.6));
  for (let i = 0; i < 16; i++) { const [px, py] = polar(x, y, r * 0.33, i * TAU / 16); s += circ(px, py, r * 0.025, K.dot(red)); }
  s += lotusRing(x, y, r * 0.11, r * 0.29, 8, K, mix(K.P.glow, K.P.sol, 0.35), PI / 8, 0.5);
  return s + circ(x, y, r * 0.11, K.fs(red, 0.6)) + circ(x, y, r * 0.04, K.dot(K.P.line));
}

/* ---------- alchemical signs ---------- */
const ELEMENT_COL = { fire: K => mix(K.P.sol, '#d2452b', 0.55), water: K => K.P.luna, air: K => mix(K.P.glow, K.P.luna, 0.5), earth: K => mix(K.metal, '#7a5a2b', 0.45) };
function elementD(x, y, R, kind) {
  const up = kind === 'fire' || kind === 'air', cy = y + (up ? R * 0.25 : -R * 0.25);
  let d = pathD([0, 1, 2].map(i => polar(x, cy, R, (up ? -PI / 2 : PI / 2) + i * TAU / 3)));
  if (kind === 'air' || kind === 'earth') { const yb = cy + (up ? -R * 0.25 : R * 0.25); d += `M${P2(x - R * 0.8, yb)}L${P2(x + R * 0.8, yb)}`; }
  return d;
}
const elemSym = kind => (x, y, r, K) => medal(x, y, r, K) + glyph(elementD(x, y, r * 0.64, kind), r * 0.085, K, ELEMENT_COL[kind](K));
function elementsSym(x, y, r, K) {
  let s = medal(x, y, r, K) + `<path d="M${P2(x, y - r * 0.82)}V${f(y + r * 0.82)}M${P2(x - r * 0.82, y)}H${f(x + r * 0.82)}" ${K.st(0.4)} opacity=".6"/>`;
  [['fire', 0, -1], ['air', 1, 0], ['water', 0, 1], ['earth', -1, 0]].forEach(([k, i, j]) => {
    s += glyph(elementD(x + i * r * 0.5, y + j * r * 0.5, r * 0.25, k), r * 0.06, K, ELEMENT_COL[k](K));
  });
  return s + circ(x, y, r * 0.09, K.fs(K.P.glow, 0.7));
}
/* Planet and metal signs, each a path drawn in a box of half-size r. */
const ring = (cx, cy, R) => `M${P2(cx + R, cy)}A${f(R)} ${f(R)} 0 1 1 ${P2(cx - R, cy)}A${f(R)} ${f(R)} 0 1 1 ${P2(cx + R, cy)}`;
const ALCH = {
  sulfur: (x, y, r) => pathD([[x, y - r * 0.68], [x + r * 0.33, y - r * 0.11], [x - r * 0.33, y - r * 0.11]]) + `M${P2(x, y - r * 0.11)}V${f(y + r * 0.7)}M${P2(x - r * 0.3, y + r * 0.32)}H${f(x + r * 0.3)}`,
  mercury: (x, y, r) => `M${P2(x - r * 0.25, y - r * 0.66)}A${f(r * 0.25)} ${f(r * 0.25)} 0 0 0 ${P2(x + r * 0.25, y - r * 0.66)}` +
    ring(x, y - r * 0.17, r * 0.25) + `M${P2(x, y + r * 0.08)}V${f(y + r * 0.7)}M${P2(x - r * 0.23, y + r * 0.4)}H${f(x + r * 0.23)}`,
  salt: (x, y, r) => ring(x, y, r * 0.46) + `M${P2(x - r * 0.46, y)}H${f(x + r * 0.46)}`,
  gold: (x, y, r) => ring(x, y, r * 0.48),
  copper: (x, y, r) => ring(x, y - r * 0.32, r * 0.3) + `M${P2(x, y - r * 0.02)}V${f(y + r * 0.68)}M${P2(x - r * 0.25, y + r * 0.36)}H${f(x + r * 0.25)}`,
  iron: (x, y, r) => {
    const cx = x - r * 0.12, cy = y + r * 0.14, R = r * 0.33, e = polar(cx, cy, R, -PI / 4), t = [x + r * 0.52, y - r * 0.5];
    return ring(cx, cy, R) + `M${P2(e[0], e[1])}L${P2(t[0], t[1])}M${P2(t[0] - r * 0.32, t[1])}L${P2(t[0], t[1])}L${P2(t[0], t[1] + r * 0.32)}`;
  },
  tin: (x, y, r) => `M${P2(x - r * 0.42, y - r * 0.42)}C${P2(x - r * 0.3, y - r * 0.66)} ${P2(x + r * 0.04, y - r * 0.62)} ${P2(x, y - r * 0.34)}` +
    `C${P2(x - r * 0.04, y - r * 0.12)} ${P2(x - r * 0.3, y + r * 0.04)} ${P2(x - r * 0.48, y + r * 0.2)}H${f(x + r * 0.46)}M${P2(x + r * 0.22, y - r * 0.56)}V${f(y + r * 0.64)}`,
  lead: (x, y, r) => `M${P2(x - r * 0.14, y - r * 0.66)}V${f(y + r * 0.1)}M${P2(x - r * 0.4, y - r * 0.42)}H${f(x + r * 0.14)}` +
    `M${P2(x - r * 0.14, y - r * 0.06)}C${P2(x + r * 0.06, y - r * 0.32)} ${P2(x + r * 0.48, y - r * 0.24)} ${P2(x + r * 0.38, y + r * 0.12)}` +
    `C${P2(x + r * 0.3, y + r * 0.36)} ${P2(x + r * 0.12, y + r * 0.48)} ${P2(x + r * 0.26, y + r * 0.64)}C${P2(x + r * 0.32, y + r * 0.7)} ${P2(x + r * 0.42, y + r * 0.68)} ${P2(x + r * 0.48, y + r * 0.6)}`,
  antimony: (x, y, r) => ring(x, y + r * 0.22, r * 0.33) + `M${P2(x, y - r * 0.11)}V${f(y - r * 0.68)}M${P2(x - r * 0.24, y - r * 0.42)}H${f(x + r * 0.24)}`,
  monas: (x, y, r) => {
    const Y = v => y + r * (v + 0.07);
    return `M${P2(x - r * 0.21, Y(-0.67))}A${f(r * 0.21)} ${f(r * 0.21)} 0 0 0 ${P2(x + r * 0.21, Y(-0.67))}` +
      ring(x, Y(-0.22), r * 0.24) + `M${P2(x, Y(0.02))}V${f(Y(0.5))}M${P2(x - r * 0.24, Y(0.22))}H${f(x + r * 0.24)}` +
      `M${P2(x, Y(0.5))}A${f(r * 0.15)} ${f(r * 0.15)} 0 0 0 ${P2(x - r * 0.3, Y(0.5))}M${P2(x, Y(0.5))}A${f(r * 0.15)} ${f(r * 0.15)} 0 0 1 ${P2(x + r * 0.3, Y(0.5))}`;
  }
};
const alchSym = kind => (x, y, r, K) => {
  let s = medal(x, y, r, K) + glyph(ALCH[kind](x, y, r), r * 0.085, K);
  if (kind === 'gold') s += circ(x, y, r * 0.1, K.fs(K.metal, 0.8));
  if (kind === 'monas') s += circ(x, y - r * 0.15, r * 0.075, K.fs(K.metal, 0.6));
  return s;
};
/* Caduceus: the winged staff of Hermes with two serpents. */
function caduceusSym(x, y, r, K) {
  const wing = sg => {
    const X = v => x + sg * v * r;
    return `<path d="M${P2(X(0.03), y - r * 0.62)}C${P2(X(0.25), y - r * 0.92)} ${P2(X(0.6), y - r * 0.94)} ${P2(X(0.82), y - r * 0.8)}` +
      `Q${P2(X(0.64), y - r * 0.72)} ${P2(X(0.68), y - r * 0.62)}Q${P2(X(0.5), y - r * 0.6)} ${P2(X(0.52), y - r * 0.51)}Q${P2(X(0.34), y - r * 0.52)} ${P2(X(0.32), y - r * 0.43)}Q${P2(X(0.14), y - r * 0.5)} ${P2(X(0.03), y - r * 0.5)}Z" ${K.fs(mix(K.P.glow, K.metal, 0.4), 0.8)}/>`;
  };
  let s = `<rect x="${f(x - r * 0.04)}" y="${f(y - r * 0.78)}" width="${f(r * 0.08)}" height="${f(r * 1.74)}" ${K.fs(K.metal, 0.8)}/>` + wing(-1) + wing(1) +
    circ(x, y - r * 0.84, r * 0.08, K.fs(K.metal, 0.8));
  [-1, 1].forEach(sg => {
    const pts = [], A = r * 0.3, y0 = y + r * 0.9, y1 = y - r * 0.32;
    for (let i = 0; i <= 60; i++) { const t = i / 60; pts.push([x - sg * A * (0.55 + 0.45 * t) * Math.sin(PI * 2.5 * t), lerp(y0, y1, t)]); }
    pts.push([x - sg * A * 0.92, y1 - r * 0.07], [x - sg * A * 0.66, y1 - r * 0.12], [x - sg * A * 0.42, y1 - r * 0.13]);
    s += serpent(pts, r * 0.065, sg < 0 ? K.P.sol : K.P.luna, K);
  });
  return s;
}
/* The Great Work: nigredo, albedo, citrinitas, rubedo. */
function opusSym(x, y, r, K) {
  const cols = ['#161616', '#f4f1ea', '#e3b53c', '#b3261e'], R = r * 0.88;
  let s = circ(x, y, r, K.st(0.6));
  for (let q = 0; q < 4; q++) {
    const a0 = -PI + q * PI / 2, a1 = a0 + PI / 2, p0 = polar(x, y, R, a0), p1 = polar(x, y, R, a1);
    s += `<path d="M${P2(x, y)}L${P2(p0[0], p0[1])}A${f(R)} ${f(R)} 0 0 1 ${P2(p1[0], p1[1])}Z" ${K.fs(cols[q], 1)}/>`;
  }
  return s + circ(x, y, R * 0.3, K.fs(K.metal, 1)) + circ(x, y, R * 0.08, K.dot(K.P.line));
}

/* ---------- symbols people draw themselves ----------
   A custom symbol is a list of shapes in a box from -100 to 100, repeated
   round the centre n times and optionally mirrored. Construction shapes
   (con: true) are only shown in the editor. */
const ROLE = { sol: K => K.P.sol, luna: K => K.P.luna, metal: K => K.metal, dark: K => K.dark, glow: K => K.P.glow, line: K => K.P.line, stone: K => K.P.stone };
const roleColor = (role, K) => (ROLE[role] || ROLE.metal)(K);
/* A smooth curve through points (Catmull-Rom as cubic Beziers). */
function smoothD(pts, closed) {
  const n = pts.length;
  if (n < 2) return '';
  if (n === 2) return `M${P2(pts[0][0], pts[0][1])}L${P2(pts[1][0], pts[1][1])}`;
  const at = i => pts[closed ? (i + n) % n : clamp(i, 0, n - 1)];
  let d = `M${P2(pts[0][0], pts[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    d += `C${P2(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)} ${P2(p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)} ${P2(p2[0], p2[1])}`;
  }
  return d + (closed ? 'Z' : '');
}
/* A golden spiral: it grows by phi every quarter turn, ending at v. */
function spiralPts(sh) {
  const R = Math.hypot(sh.v[0] - sh.c[0], sh.v[1] - sh.c[1]), te = Math.atan2(sh.v[1] - sh.c[1], sh.v[0] - sh.c[0]);
  const turns = clamp(+sh.turns || 3, 0.5, 6), dir = sh.cw === false ? -1 : 1, N = Math.round(turns * 64), pts = [];
  for (let i = N; i >= 0; i--) {
    const u = i / N * turns * TAU, r = R * Math.pow(PHI, -u / (PI / 2));
    pts.push(polar(sh.c[0], sh.c[1], r, te - dir * u));
  }
  return pts;
}
function shapeD(sh) {
  switch (sh.t) {
    case 'pen': return smoothD(sh.pts, !!sh.closed);
    case 'spiral': return pathD(spiralPts(sh), false);
    case 'line': return `M${P2(sh.a[0], sh.a[1])}L${P2(sh.b[0], sh.b[1])}`;
    case 'circle': return `M${P2(sh.c[0] + sh.r, sh.c[1])}A${f(sh.r)} ${f(sh.r)} 0 1 1 ${P2(sh.c[0] - sh.r, sh.c[1])}A${f(sh.r)} ${f(sh.r)} 0 1 1 ${P2(sh.c[0] + sh.r, sh.c[1])}Z`;
    case 'arc': {
      const p0 = polar(sh.c[0], sh.c[1], sh.r, sh.a0), span = sh.cw ? norm(sh.a1 - sh.a0) : norm(sh.a0 - sh.a1);
      if (span < 1e-3) return '';
      const mid = sh.a0 + (sh.cw ? 1 : -1) * span / 2, pm = polar(sh.c[0], sh.c[1], sh.r, mid), p1 = polar(sh.c[0], sh.c[1], sh.r, sh.a1);
      const fl = sh.cw ? 1 : 0;
      return `M${P2(p0[0], p0[1])}A${f(sh.r)} ${f(sh.r)} 0 0 ${fl} ${P2(pm[0], pm[1])}A${f(sh.r)} ${f(sh.r)} 0 0 ${fl} ${P2(p1[0], p1[1])}`;
    }
    case 'curve': return `M${P2(sh.a[0], sh.a[1])}Q${P2(sh.q[0], sh.q[1])} ${P2(sh.b[0], sh.b[1])}`;
    case 'poly': return sh.pts.length > 1 ? pathD(sh.pts, !!sh.closed) : '';
    case 'ngon': {
      const R = Math.hypot(sh.v[0] - sh.c[0], sh.v[1] - sh.c[1]), rot = Math.atan2(sh.v[1] - sh.c[1], sh.v[0] - sh.c[0]);
      const n = clamp(sh.n | 0, 3, 24), k = clamp(sh.k | 0, 1, Math.floor((n - 1) / 2) || 1);
      return R > 0.5 ? starPath(sh.c[0], sh.c[1], R, n, k, rot) : '';
    }
    default: return '';
  }
}
const isClosed = sh => sh.t === 'circle' || sh.t === 'ngon' || ((sh.t === 'poly' || sh.t === 'pen') && sh.closed);
/* Each shape, repeated round the centre and mirrored as the symbol asks. */
function customBody(def, K, withCon, sc = 1) {
  const n = clamp(def.n | 0 || 1, 1, 24);
  const copies = el => {
    let s = '';
    for (let i = 0; i < n; i++) {
      const rot = i * 360 / n;
      s += i ? `<g transform="rotate(${f(rot)})">${el}</g>` : el;
      if (def.mirror) s += `<g transform="rotate(${f(rot)}) scale(-1 1)">${el}</g>`;
    }
    return s;
  };
  /* fills first, then every line over them, so no line is ever hidden */
  let fills = '', lines = '';
  def.shapes.forEach(sh => {
    if (sh.con) {
      if (withCon) lines += copies(`<path d="${shapeD(sh)}" fill="none" stroke="#4aa3ff" stroke-width="${(1 / sc).toFixed(2)}" stroke-dasharray="${f(4 / sc)} ${f(4 / sc)}"/>`);
      return;
    }
    const d = shapeD(sh);
    if (!d) return;
    if (isClosed(sh) && sh.fill && sh.fill !== 'none') fills += copies(`<path d="${d}" fill="${K.art ? K.paper : roleColor(sh.fill, K)}"/>`);
    lines += copies(`<path d="${d}" fill="none" stroke="${K.P.line}" stroke-width="${(K.lw * (sh.w || 1) / sc).toFixed(2)}"/>`);
  });
  return fills + lines;
}
function mySym(id, x, y, r, K) {
  const def = T.MY && T.MY[id];
  if (!def || !def.shapes) return '';
  const sc = r / 100;
  return `<g transform="translate(${P2(x, y)}) scale(${sc.toFixed(4)})">${customBody(def, K, false, sc)}</g>`;
}
T.customBody = customBody;

const LETTERS = {
  I: [0.1, p => `M${p(0.5, 0)}L${p(0.5, 1)}`],
  V: [0.62, p => `M${p(0, 0)}L${p(0.5, 1)}L${p(1, 0)}`],
  X: [0.62, p => `M${p(0, 0)}L${p(1, 1)}M${p(1, 0)}L${p(0, 1)}`],
  T: [0.7, p => `M${p(0, 0)}L${p(1, 0)}M${p(0.5, 0)}L${p(0.5, 1)}`],
  A: [0.72, p => `M${p(0, 1)}L${p(0.5, 0)}L${p(1, 1)}M${p(0.2, 0.64)}L${p(0.8, 0.64)}`],
  R: [0.62, p => `M${p(0, 1)}L${p(0, 0)}L${p(0.55, 0)}Q${p(1, 0)} ${p(1, 0.26)}Q${p(1, 0.52)} ${p(0.55, 0.52)}L${p(0, 0.52)}M${p(0.45, 0.52)}L${p(1, 1)}`],
  O: [0.72, p => `M${p(0.5, 0)}C${p(1.15, 0)} ${p(1.15, 1)} ${p(0.5, 1)}C${p(-0.15, 1)} ${p(-0.15, 0)} ${p(0.5, 0)}Z`],
  0: [0.55, p => `M${p(0.5, 0)}C${p(1.15, 0)} ${p(1.15, 1)} ${p(0.5, 1)}C${p(-0.15, 1)} ${p(-0.15, 0)} ${p(0.5, 0)}Z`],
  B: [0.58, p => `M${p(0, 0)}L${p(0, 1)}L${p(0.6, 1)}Q${p(1, 1)} ${p(1, 0.75)}Q${p(1, 0.5)} ${p(0.55, 0.5)}L${p(0, 0.5)}M${p(0, 0)}L${p(0.55, 0)}Q${p(0.92, 0)} ${p(0.92, 0.25)}Q${p(0.92, 0.5)} ${p(0.55, 0.5)}`],
  J: [0.55, p => `M${p(0.3, 0)}L${p(1, 0)}M${p(0.72, 0)}L${p(0.72, 0.7)}Q${p(0.72, 1)} ${p(0.38, 1)}Q${p(0.02, 1)} ${p(0.02, 0.72)}`]
};
/* A word drawn in strokes, centred on x, y with letter height h. */
function word(str, x, y, h, at) {
  const ch = String(str).split('').filter(c => LETTERS[c]), gap = h * 0.2;
  const tot = ch.reduce((t, c) => t + LETTERS[c][0] * h, 0) + gap * Math.max(0, ch.length - 1);
  let x0 = x - tot / 2, d = '';
  ch.forEach(c => {
    const [wf, fn] = LETTERS[c], w = wf * h;
    d += fn((u, v) => P2(x0 + u * w, y - h / 2 + v * h));
    x0 += w + gap;
  });
  return `<path d="${d}" ${at}/>`;
}
/* stroke scaled to the glyph, never thinner than a hairline */
const ks = (K, w, col) => `fill="none" stroke="${K.art ? K.P.line : col}" stroke-width="${f(Math.max(K.lw * 0.45, w))}"`;
const red = K => mix(K.P.sol, '#b3262e', 0.72);
const green = K => mix('#4e8a3e', K.P.stone, 0.22);
const wood = K => mix(K.P.sol, '#6b4423', 0.55);
const ellD = (x, y, rx, ry) => `M${P2(x - rx, y)}a${f(rx)} ${f(ry)} 0 1 0 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-2 * rx)} 0Z`;
const ringD = (x, y, R, r) => ellD(x, y, R, R) + ellD(x, y, r, r);
const rect = (x, y, w, h, at, rx = 0) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"${rx ? ` rx="${f(rx)}"` : ''} ${at}/>`;
function leaf(x, y, len, ang, wd, at) {
  const tx = x + Math.cos(ang) * len, ty = y + Math.sin(ang) * len, nx = -Math.sin(ang) * wd, ny = Math.cos(ang) * wd;
  const mx = (x + tx) / 2, my = (y + ty) / 2;
  return `<path d="M${P2(x, y)}Q${P2(mx + nx, my + ny)} ${P2(tx, ty)}Q${P2(mx - nx, my - ny)} ${P2(x, y)}Z" ${at}/>`;
}
/* a flame or drop: pointed at the top, round at the base */
const flame = (x, y, w, h, at) =>
  `<path d="M${P2(x, y - h)}C${P2(x + w * 1.2, y - h * 0.4)} ${P2(x + w, y)} ${P2(x, y)}C${P2(x - w, y)} ${P2(x - w * 1.2, y - h * 0.4)} ${P2(x, y - h)}Z" ${at}/>`;
/* lemniscate of Bernoulli: half width w, half height h */
function lemD(x, y, w, h) {
  const pts = [];
  for (let i = 0; i <= 72; i++) {
    const t = i / 72 * TAU, sn = Math.sin(t), d = 1 + sn * sn;
    pts.push([x + w * Math.cos(t) / d, y + h * 2.83 * sn * Math.cos(t) / d]);
  }
  return pathD(pts);
}
function roseFlower(x, y, r, K, fill) {
  let s = '';
  for (let i = 0; i < 5; i++) { const [px, py] = polar(x, y, r * 0.48, -PI / 2 + i * TAU / 5); s += circ(px, py, r * 0.46, K.fs(fill, 0.6)); }
  for (let i = 0; i < 5; i++) { const [px, py] = polar(x, y, r * 0.22, -PI / 2 + PI / 5 + i * TAU / 5); s += circ(px, py, r * 0.27, K.fs(mix(fill, '#ffffff', 0.18), 0.5)); }
  return s + circ(x, y, r * 0.16, K.fs(K.P.sol, 0.5));
}
function lilyFlower(x, y, r, K) {
  let s = lotusRing(x, y, r * 0.08, r * 0.98, 6, K, K.P.glow, 0, 0.6) + lotusRing(x, y, r * 0.06, r * 0.62, 6, K, mix(K.P.glow, K.P.luna, 0.3), PI / 6, 0.4);
  for (let i = 0; i < 6; i++) {
    const a = -PI / 2 + PI / 6 + i * TAU / 6, [ax, ay] = polar(x, y, r * 0.42, a);
    s += seg(x, y, ax, ay, ks(K, r * 0.03, mix(K.P.sol, K.P.line, 0.3))) + circ(ax, ay, r * 0.06, K.dot(mix(K.P.sol, '#a3501e', 0.5)));
  }
  return s;
}
function chalice(x, y, s, K, fill) {
  const d = `M${P2(x - 0.55 * s, y - 0.6 * s)}L${P2(x + 0.55 * s, y - 0.6 * s)}C${P2(x + 0.55 * s, y - 0.05 * s)} ${P2(x + 0.25 * s, y + 0.12 * s)} ${P2(x + 0.07 * s, y + 0.14 * s)}` +
    `L${P2(x + 0.07 * s, y + 0.55 * s)}Q${P2(x + 0.42 * s, y + 0.6 * s)} ${P2(x + 0.45 * s, y + 0.78 * s)}L${P2(x - 0.45 * s, y + 0.78 * s)}` +
    `Q${P2(x - 0.42 * s, y + 0.6 * s)} ${P2(x - 0.07 * s, y + 0.55 * s)}L${P2(x - 0.07 * s, y + 0.14 * s)}C${P2(x - 0.25 * s, y + 0.12 * s)} ${P2(x - 0.55 * s, y - 0.05 * s)} ${P2(x - 0.55 * s, y - 0.6 * s)}Z`;
  return `<path d="${d}" ${K.fs(fill, 0.8)}/>` + `<path d="${ellD(x, y - 0.6 * s, 0.55 * s, 0.1 * s)}" ${K.fs(mix(fill, K.P.glow, 0.35), 0.6)}/>` +
    `<path d="${ellD(x, y + 0.33 * s, 0.14 * s, 0.07 * s)}" ${K.fs(fill, 0.5)}/>`;
}
/* an upright sword, tip at yt and pommel at yp, blade half width w */
function swordUp(x, yt, yp, w, K) {
  const yg = yt + (yp - yt) * 0.72;
  return poly([[x, yt], [x + w, yt + w * 2.2], [x + w, yg], [x - w, yg], [x - w, yt + w * 2.2]], K.fs(K.P.luna, 0.7)) +
    seg(x, yt + w * 2.6, x, yg - w, ks(K, w * 0.18, mix(K.P.luna, K.P.inner, 0.4))) +
    rect(x - w * 0.6, yg + w * 0.6, w * 1.2, yp - yg - w * 1.2, K.fs(wood(K), 0.6)) +
    rect(x - w * 3.4, yg, w * 6.8, w * 0.95, K.fs(K.P.sol, 0.7), w * 0.45) + circ(x, yp, w * 0.95, K.fs(K.P.sol, 0.7));
}
/* a key pointing up, bow at the bottom, drawn round 0 0 */
function keyShape(L, K, fill) {
  const bit = [[0.04, -0.74], [0.3, -0.74], [0.3, -0.63], [0.17, -0.63], [0.17, -0.57], [0.3, -0.57], [0.3, -0.46], [0.04, -0.46]].map(([u, v]) => [u * L, v * L]);
  return rect(-0.05 * L, -0.76 * L, 0.1 * L, 1.26 * L, K.fs(fill, 0.6)) + poly(bit, K.fs(fill, 0.6)) +
    `<path d="${ringD(0, 0.64 * L, 0.2 * L, 0.11 * L)}" fill-rule="evenodd" ${K.fs(fill, 0.6)}/>`;
}
const pentD = (x, y, r, rot = -PI / 2) => starPath(x, y, r, 5, 2, rot);

/* Emblems of the Major Arcana, painted inside the card's panel: centre x, y, unit r
   (the panel is about 2r wide and 3.3r tall). */
const ARCANA = {
  fool(x, y, r, K) {
    const P = K.P;
    let s = sunSym(x + r * 0.5, y - r * 1.05, r * 0.3, K, 10);
    s += poly([[x - r * 1.05, y + r * 0.82], [x + r * 0.28, y + r * 0.82], [x + r * 0.42, y + r * 1.0], [x + r * 0.34, y + r * 1.45], [x - r * 1.05, y + r * 1.45]], K.fs(mix(P.stone, P.line, 0.12), 0.7));
    s += `<path d="M${P2(x, y + r * 0.1)}Q${P2(x - r * 0.12, y + r * 0.5)} ${P2(x + r * 0.02, y + r * 0.8)}" ${ks(K, r * 0.06, green(K))}/>`;
    s += leaf(x - r * 0.06, y + r * 0.45, r * 0.34, PI + 0.5, r * 0.1, K.fs(green(K), 0.5)) + leaf(x - r * 0.02, y + r * 0.6, r * 0.3, -0.4, r * 0.09, K.fs(green(K), 0.5));
    return s + roseFlower(x, y - r * 0.2, r * 0.52, K, P.glow);
  },
  magician(x, y, r, K) {
    const P = K.P;
    let s = `<path d="${lemD(x, y - r * 1.12, r * 0.5, r * 0.17)}" ${ks(K, r * 0.09, P.sol)}/>`;
    s += sparkle(x, y - r * 0.72, r * 0.3, K, 0.9);
    s += rect(x - r * 0.06, y - r * 0.62, r * 0.12, r * 1.3, K.fs(P.glow, 0.6)) + circ(x, y - r * 0.64, r * 0.1, K.fs(P.sol, 0.6)) + circ(x, y + r * 0.68, r * 0.1, K.fs(P.sol, 0.6));
    s += rect(x - r * 0.95, y + r * 0.98, r * 1.9, r * 0.14, K.fs(mix(P.stone, P.sol, 0.35), 0.6));
    s += chalice(x - r * 0.6, y + r * 0.8, r * 0.2, K, P.sol) + circ(x + r * 0.6, y + r * 0.86, r * 0.12, K.fs(P.sol, 0.5)) + `<path d="${pentD(x + r * 0.6, y + r * 0.86, r * 0.09)}" ${ks(K, r * 0.02, P.line)}/>`;
    return s;
  },
  priestess(x, y, r, K) {
    const P = K.P, dark = mix(P.inner, '#000000', 0.3), light = mix(P.luna, '#ffffff', 0.5), vl = mix(P.stone, P.sol, 0.22);
    let s = rect(x - r * 0.56, y - r * 1.0, r * 1.12, r * 1.75, K.fs(vl, 0.5));
    for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) {
      const px = x + (i - 1) * r * 0.34 + (j % 2 ? r * 0.17 : 0), py = y - r * 0.82 + j * r * 0.46;
      if (Math.abs(px - x) < r * 0.5) s += circ(px, py, r * 0.06, K.dot(red(K)));
    }
    [[-1, dark, 'B', light], [1, light, 'J', dark]].forEach(([sd, col, ch, ink]) => {
      const px = x + sd * r * 0.74;
      s += rect(px - r * 0.15, y - r * 1.05, r * 0.3, r * 2.3, K.fs(col, 0.6)) + `<path d="${ellD(px, y - r * 1.1, r * 0.24, r * 0.1)}" ${K.fs(col, 0.6)}/>` +
        word(ch, px, y - r * 0.6, r * 0.24, ks(K, r * 0.035, ink));
    });
    s += crescent(x, y - r * 0.2, r * 0.3, 0, -r * 0.14, r * 0.28, K.fs(P.luna, 0.7)) + circ(x, y - r * 0.42, r * 0.15, K.fs(P.luna, 0.7));
    return s + crescent(x, y + r * 0.95, r * 0.3, 0, -r * 0.15, r * 0.28, K.fs(P.luna, 0.8));
  },
  empress(x, y, r, K) {
    const P = K.P, cy = y - r * 0.2, cop = mix(P.sol, '#3f8f5a', 0.45);
    let s = '';
    for (let i = 0; i < 12; i++) {
      const [px, py] = polar(x, cy, r * 0.82, PI + 0.22 + i * (PI - 0.44) / 11);
      s += `<path d="${starPath(px, py, r * 0.09, 5, 2)}" ${K.fs(P.sol, 0.35)}/>`;
    }
    s += rect(x - r * 0.08, cy + r * 0.34, r * 0.16, r * 0.82, K.fs(cop, 0.6)) + rect(x - r * 0.32, cy + r * 0.62, r * 0.64, r * 0.15, K.fs(cop, 0.6));
    s += `<path d="${ringD(x, cy, r * 0.42, r * 0.27)}" fill-rule="evenodd" ${K.fs(cop, 0.7)}/>`;
    for (let i = 0; i < 5; i++) s += seg(x - r * 0.8 + i * r * 0.4, y + r * 1.4, x - r * 0.7 + i * r * 0.4, y + r * 1.05, ks(K, r * 0.04, P.sol)) + leaf(x - r * 0.7 + i * r * 0.4, y + r * 1.05, r * 0.18, -PI / 2, r * 0.05, K.fs(P.sol, 0.3));
    return s;
  },
  emperor(x, y, r, K) {
    const P = K.P, st = mix(P.stone, P.sol, 0.35);
    let s = poly([[x - r * 0.62, y + r * 0.5], [x + r * 0.62, y + r * 0.5], [x + r * 0.8, y + r * 0.32], [x - r * 0.44, y + r * 0.32]], K.fs(mix(st, P.glow, 0.25), 0.7)) +
      poly([[x + r * 0.62, y + r * 0.5], [x + r * 0.8, y + r * 0.32], [x + r * 0.8, y + r * 1.1], [x + r * 0.62, y + r * 1.28]], K.fs(mix(st, P.inner, 0.3), 0.7)) +
      rect(x - r * 0.62, y + r * 0.5, r * 1.24, r * 0.78, K.fs(st, 0.7));
    const horn = sd => `M${P2(x, y + r * 0.05)}C${P2(x, y - r * 0.7)} ${P2(x + sd * r * 0.66, y - r * 0.95)} ${P2(x + sd * r * 0.74, y - r * 0.5)}C${P2(x + sd * r * 0.8, y - r * 0.2)} ${P2(x + sd * r * 0.52, y - r * 0.1)} ${P2(x + sd * r * 0.42, y - r * 0.3)}`;
    s += `<path d="${horn(-1)}${horn(1)}M${P2(x, y - r * 0.1)}L${P2(x, y + r * 0.22)}" ${ks(K, r * 0.13, mix(P.sol, '#c4421d', 0.4))}/>`;
    return s;
  },
  hierophant(x, y, r, K) {
    const P = K.P;
    let s = `<g transform="translate(${P2(x, y + r * 0.15)}) rotate(36)">${keyShape(r * 1.05, K, P.sol)}</g><g transform="translate(${P2(x, y + r * 0.15)}) rotate(-36)">${keyShape(r * 1.05, K, P.luna)}</g>`;
    const cx = x, cy = y - r * 1.12;
    s += seg(cx, cy - r * 0.26, cx, cy + r * 0.34, ks(K, r * 0.06, P.sol));
    [[-0.2, 0.16], [-0.06, 0.24], [0.08, 0.32]].forEach(([dy, w]) => { s += seg(cx - r * w, cy + r * dy, cx + r * w, cy + r * dy, ks(K, r * 0.05, P.sol)); });
    return s;
  },
  lovers(x, y, r, K) {
    const P = K.P, g = green(K);
    let s = poly([[x - r * 0.3, y + r * 1.3], [x, y + r * 0.5], [x + r * 0.3, y + r * 1.3]], K.fs(mix(P.stone, P.luna, 0.3), 0.6));
    s += rect(x - r * 0.58, y + r * 0.2, r * 0.08, r * 1.1, K.fs(wood(K), 0.5)) + rect(x + r * 0.5, y + r * 0.2, r * 0.08, r * 1.1, K.fs(wood(K), 0.5));
    [[-0.54, 0.1], [-0.72, 0.32], [-0.36, 0.32]].forEach(([u, v]) => { s += flame(x + u * r, y + v * r, r * 0.09, r * 0.3, K.fs(red(K), 0.5)); });
    s += circ(x + r * 0.54, y + r * 0.12, r * 0.3, K.fs(g, 0.6));
    [[0.45, 0.05], [0.64, 0.18], [0.5, 0.26]].forEach(([u, v]) => { s += circ(x + u * r, y + v * r, r * 0.05, K.dot(red(K))); });
    s += `<path d="M${P2(x + r * 0.7, y + r * 1.15)}C${P2(x + r * 0.3, y + r * 0.95)} ${P2(x + r * 0.8, y + r * 0.75)} ${P2(x + r * 0.46, y + r * 0.5)}" ${ks(K, r * 0.05, P.luna)}/>`;
    for (let sd = -1; sd <= 1; sd += 2) for (let k = 0; k < 3; k++) {
      s += leaf(x + sd * r * 0.16, y - r * 0.92, r * (0.82 - k * 0.15), (sd < 0 ? PI : 0) - sd * (0.42 - k * 0.22), r * 0.1, K.fs(P.glow, 0.5));
    }
    return s + sunSym(x, y - r * 0.98, r * 0.26, K, 12);
  },
  chariot(x, y, r, K) {
    const P = K.P;
    let s = `<path d="M${P2(x - r * 0.82, y - r * 0.15)}Q${P2(x, y - r * 1.4)} ${P2(x + r * 0.82, y - r * 0.15)}L${P2(x + r * 0.66, y - r * 0.15)}Q${P2(x, y - r * 1.12)} ${P2(x - r * 0.66, y - r * 0.15)}Z" ${K.fs(mix(P.inner, P.luna, 0.25), 0.6)}/>`;
    for (let i = 0; i < 5; i++) { const t = 0.15 + i * 0.175, bx = lerp(x - r * 0.74, x + r * 0.74, t), by = y - r * 0.15 - Math.sin(t * PI) * r * 0.58; s += sparkle(bx, by, r * 0.08, K); }
    s += rect(x - r * 0.72, y - r * 0.15, r * 0.06, r * 0.3, K.fs(P.sol, 0.5)) + rect(x + r * 0.66, y - r * 0.15, r * 0.06, r * 0.3, K.fs(P.sol, 0.5));
    s += rect(x - r * 0.68, y + r * 0.12, r * 1.36, r * 0.62, K.fs(mix(P.stone, P.sol, 0.3), 0.7));
    s += leaf(x - r * 0.08, y + r * 0.42, r * 0.36, PI - 0.15, r * 0.07, K.fs(P.glow, 0.4)) + leaf(x + r * 0.08, y + r * 0.42, r * 0.36, 0.15, r * 0.07, K.fs(P.glow, 0.4)) + circ(x, y + r * 0.42, r * 0.1, K.fs(P.sol, 0.5));
    [[-1, mix(P.inner, '#000000', 0.3)], [1, mix(P.luna, '#ffffff', 0.5)]].forEach(([sd, col]) => {
      const sx = x + sd * r * 0.42, sy = y + r * 1.1;
      s += `<path d="${ellD(sx, sy, r * 0.34, r * 0.13)}" ${K.fs(col, 0.6)}/>` + circ(sx + sd * r * 0.22, sy - r * 0.24, r * 0.13, K.fs(col, 0.6)) +
        poly([[sx + sd * r * 0.08, sy - r * 0.14], [sx + sd * r * 0.22, sy - r * 0.42], [sx + sd * r * 0.36, sy - r * 0.14]], K.fs(col, 0.5));
    });
    return s;
  },
  strength(x, y, r, K) {
    const P = K.P, mane = mix(P.sol, '#c4621d', 0.5), K2 = Object.assign({}, K, { p: 1 });
    let s = `<path d="${lemD(x, y - r * 1.1, r * 0.48, r * 0.16)}" ${ks(K, r * 0.09, P.sol)}/>`;
    s += sunRays(x, y + r * 0.2, r * 0.42, r * 0.92, 18, K2, K.fs(mane, 0.5));
    s += circ(x - r * 0.3, y - r * 0.12, r * 0.12, K.fs(mix(P.sol, P.glow, 0.3), 0.5)) + circ(x + r * 0.3, y - r * 0.12, r * 0.12, K.fs(mix(P.sol, P.glow, 0.3), 0.5));
    s += circ(x, y + r * 0.2, r * 0.46, K.fs(mix(P.sol, P.glow, 0.3), 0.8));
    s += circ(x - r * 0.17, y + r * 0.1, r * 0.05, K.dot(P.line)) + circ(x + r * 0.17, y + r * 0.1, r * 0.05, K.dot(P.line));
    s += poly([[x - r * 0.09, y + r * 0.26], [x + r * 0.09, y + r * 0.26], [x, y + r * 0.36]], K.dot(mix(P.line, mane, 0.4)));
    s += `<path d="M${P2(x - r * 0.15, y + r * 0.45)}Q${P2(x, y + r * 0.53)} ${P2(x, y + r * 0.38)}Q${P2(x, y + r * 0.53)} ${P2(x + r * 0.15, y + r * 0.45)}" ${ks(K, r * 0.025, P.line)}/>`;
    for (let i = 0; i < 5; i++) s += roseFlower(x - r * 0.6 + i * r * 0.3, y + r * 1.25, r * 0.12, K, red(K));
    return s;
  },
  hermit(x, y, r, K) {
    const P = K.P, metal = mix(P.stone, P.sol, 0.45);
    let s = K.art ? '' : circ(x, y - r * 0.1, r * 0.95, `fill="${P.glow}" opacity=".16"`);
    s += poly([[x - r * 1.0, y + r * 1.45], [x - r * 0.15, y + r * 0.95], [x + r * 0.4, y + r * 1.15], [x + r * 1.0, y + r * 1.45]], K.fs(P.luna, 0.6));
    s += seg(x + r * 0.62, y - r * 0.55, x + r * 0.78, y + r * 1.2, ks(K, r * 0.07, wood(K)));
    s += circ(x, y - r * 0.98, r * 0.11, K.st(0.6)) + poly([[x - r * 0.34, y - r * 0.62], [x, y - r * 0.88], [x + r * 0.34, y - r * 0.62]], K.fs(metal, 0.6));
    s += rect(x - r * 0.38, y - r * 0.62, r * 0.76, r * 1.05, K.fs(P.glow, 0.7));
    s += shatSym(x, y - r * 0.1, r * 0.26, K);
    s += seg(x - r * 0.38, y - r * 0.1, x - r * 0.3, y - r * 0.1, K.st(0.4)) + seg(x - r * 0.13, y - r * 0.62, x - r * 0.13, y - r * 0.4, ks(K, r * 0.03, metal)) + seg(x + r * 0.13, y - r * 0.62, x + r * 0.13, y - r * 0.4, ks(K, r * 0.03, metal));
    return s + poly([[x - r * 0.38, y + r * 0.43], [x + r * 0.38, y + r * 0.43], [x + r * 0.22, y + r * 0.62], [x - r * 0.22, y + r * 0.62]], K.fs(metal, 0.6));
  },
  wheel(x, y, r, K) {
    const P = K.P, R = r * 0.95;
    let s = circ(x, y, R, K.fs(mix(P.stone, P.sol, 0.3), 0.8)) + circ(x, y, R * 0.76, K.fs(mix(P.inner, P.luna, 0.12), 0.6)) + circ(x, y, R * 0.44, K.st(0.5));
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8, [x1, y1] = polar(x, y, R * 0.16, a), [x2, y2] = polar(x, y, R * 0.76, a); s += seg(x1, y1, x2, y2, ks(K, r * (i % 2 ? 0.025 : 0.05), P.sol)); }
    ['T', 'A', 'R', 'O'].forEach((ch, i) => { const [lx, ly] = polar(x, y, R * 0.88, -PI / 2 + i * PI / 2); s += word(ch, lx, ly, R * 0.15, ks(K, r * 0.03, P.line)); });
    for (let i = 0; i < 4; i++) { const [lx, ly] = polar(x, y, R * 0.88, -PI / 4 + i * PI / 2); s += circ(lx, ly, R * 0.04, K.dot(P.line)); }
    for (let i = 0; i < 4; i++) { const [lx, ly] = polar(x, y, R * 0.6, -PI / 4 + i * PI / 2); s += circ(lx, ly, R * 0.06, K.fs(i % 2 ? P.luna : P.sol, 0.4)); }
    s += circ(x, y, R * 0.16, K.fs(P.sol, 0.6));
    const sy = y - R - r * 0.12;
    return s + poly([[x - r * 0.3, sy + r * 0.12], [x + r * 0.3, sy + r * 0.12], [x + r * 0.18, sy - r * 0.08], [x - r * 0.18, sy - r * 0.08]], K.fs(P.luna, 0.5)) +
      circ(x - r * 0.18, sy - r * 0.16, r * 0.1, K.fs(P.luna, 0.5)) + seg(x - r * 0.05, sy - r * 0.05, x + r * 0.05, sy - r * 0.42, ks(K, r * 0.03, P.luna));
  },
  justice(x, y, r, K) {
    const P = K.P, by = y - r * 0.55;
    let s = swordUp(x, y - r * 1.35, y + r * 1.1, r * 0.08, K);
    s += rect(x - r * 0.82, by - r * 0.04, r * 1.64, r * 0.08, K.fs(P.sol, 0.6)) + circ(x, by, r * 0.1, K.fs(P.sol, 0.6));
    [-1, 1].forEach(sd => {
      const px = x + sd * r * 0.78, py = y + r * 0.12;
      s += seg(px, by, px - r * 0.26, py, ks(K, r * 0.02, P.line)) + seg(px, by, px + r * 0.26, py, ks(K, r * 0.02, P.line));
      s += `<path d="M${P2(px - r * 0.3, py)}A${f(r * 0.3)} ${f(r * 0.16)} 0 0 0 ${P2(px + r * 0.3, py)}Z" ${K.fs(P.sol, 0.6)}/>`;
    });
    return s;
  },
  hanged(x, y, r, K) {
    const P = K.P, body = mix(P.luna, '#3a5fa8', 0.5), hose = red(K), skin = mix(P.glow, P.sol, 0.35);
    let s = rect(x - r * 0.07, y - r * 1.2, r * 0.14, r * 2.6, K.fs(wood(K), 0.5)) + rect(x - r * 0.82, y - r * 1.32, r * 1.64, r * 0.16, K.fs(wood(K), 0.6));
    s += leaf(x - r * 0.75, y - r * 1.3, r * 0.22, -PI / 2 - 0.5, r * 0.06, K.fs(green(K), 0.4)) + leaf(x + r * 0.72, y - r * 1.3, r * 0.22, -PI / 2 + 0.5, r * 0.06, K.fs(green(K), 0.4));
    s += `<path d="M${P2(x, y - r * 1.16)}L${P2(x, y - r * 0.32)}M${P2(x, y - r * 0.4)}L${P2(x + r * 0.34, y - r * 0.66)}L${P2(x - r * 0.04, y - r * 0.9)}" ${ks(K, r * 0.12, hose)}/>`;
    s += `<path d="M${P2(x - r * 0.1, y + r * 0.34)}L${P2(x - r * 0.32, y + r * 0.06)}L${P2(x, y - r * 0.12)}L${P2(x + r * 0.32, y + r * 0.06)}L${P2(x + r * 0.1, y + r * 0.34)}" ${ks(K, r * 0.09, body)}/>`;
    s += rect(x - r * 0.16, y - r * 0.36, r * 0.32, r * 0.74, K.fs(body, 0.6), r * 0.08);
    s += K.art ? circ(x, y + r * 0.62, r * 0.3, K.st(0.5)) : circ(x, y + r * 0.62, r * 0.3, `fill="${P.glow}" opacity=".55"`);
    return s + circ(x, y + r * 0.6, r * 0.16, K.fs(skin, 0.6));
  },
  death(x, y, r, K) {
    const P = K.P, flag = mix(P.inner, '#000000', 0.5);
    let s = rect(x - r * 0.86, y - r * 1.38, r * 0.08, r * 2.1, K.fs(mix(P.stone, P.line, 0.3), 0.5));
    s += `<path d="M${P2(x - r * 0.78, y - r * 1.28)}L${P2(x + r * 0.9, y - r * 1.2)}Q${P2(x + r * 0.78, y - r * 0.6)} ${P2(x + r * 0.92, y - r * 0.02)}Q${P2(x + r * 0.1, y + r * 0.22)} ${P2(x - r * 0.78, y - r * 0.05)}Z" ${K.fs(flag, 0.8)}/>`;
    s += roseFlower(x + r * 0.06, y - r * 0.6, r * 0.4, K, P.glow);
    const hy = y + r * 1.32;
    s += sunRays(x, hy, r * 0.24, r * 0.5, 12, K, K.fs(P.sol, 0.4)) + circ(x, hy, r * 0.25, K.fs(P.sol, 0.6));
    [-1, 1].forEach(sd => { s += rect(x + sd * r * 0.42 - r * 0.1, y + r * 0.6, r * 0.2, hy - y - r * 0.6, K.fs(mix(P.stone, P.luna, 0.3), 0.5)); });
    return s + rect(x - r * 0.95, hy, r * 1.9, r * 0.14, K.fs(mix(P.stone, P.inner, 0.3), 0.5));
  },
  temperance(x, y, r, K) {
    const P = K.P, water = mix(P.luna, P.glow, 0.4);
    let s = rect(x - r * 0.22, y - r * 1.32, r * 0.44, r * 0.44, K.fs(P.glow, 0.6)) + poly([[x - r * 0.16, y - r * 0.94], [x + r * 0.16, y - r * 0.94], [x, y - r * 1.24]], K.fs(P.sol, 0.5));
    s += `<path d="${ellD(x, y + r * 1.25, r * 0.9, r * 0.16)}" ${K.fs(mix(P.inner, P.luna, 0.35), 0.5)}/>`;
    s += `<path d="M${P2(x - r * 0.14, y - r * 0.2)}Q${P2(x + r * 0.34, y - r * 0.16)} ${P2(x + r * 0.38, y + r * 0.46)}" ${ks(K, r * 0.08, water)}/>`;
    s += `<g transform="rotate(40 ${P2(x - r * 0.45, y - r * 0.15)})">${chalice(x - r * 0.45, y - r * 0.15, r * 0.4, K, P.sol)}</g>`;
    return s + chalice(x + r * 0.38, y + r * 0.72, r * 0.4, K, P.luna);
  },
  devil(x, y, r, K) {
    const P = K.P, rd = mix(P.sol, '#a3262a', 0.62), chain = mix(P.luna, P.stone, 0.3);
    let s = `<path d="M${P2(x - r * 0.3, y - r * 0.85)}Q${P2(x - r * 0.65, y - r * 1.1)} ${P2(x - r * 0.55, y - r * 1.4)}M${P2(x + r * 0.3, y - r * 0.85)}Q${P2(x + r * 0.65, y - r * 1.1)} ${P2(x + r * 0.55, y - r * 1.4)}" ${ks(K, r * 0.08, P.luna)}/>`;
    s += circ(x, y - r * 0.32, r * 0.62, K.fs(mix(P.inner, P.stone, 0.4), 0.6)) + `<path d="${pentD(x, y - r * 0.32, r * 0.58, PI / 2)}" ${K.fs(rd, 0.7)}/>`;
    s += rect(x - r * 0.45, y + r * 0.95, r * 0.9, r * 0.42, K.fs(mix(P.inner, '#000000', 0.4), 0.6));
    [[-0.56, 1], [-0.28, 0], [0, 1], [0.28, 0], [0.56, 1]].forEach(([u, wide]) => {
      s += `<path d="${ellD(x + u * r, y + r * 0.7, wide ? r * 0.18 : r * 0.06, r * 0.1)}" ${ks(K, r * 0.05, chain)}/>`;
    });
    return s;
  },
  tower(x, y, r, K) {
    const P = K.P, tw = mix(P.stone, P.luna, 0.35);
    let s = poly([[x - r * 0.95, y + r * 1.42], [x - r * 0.4, y + r * 0.95], [x + r * 0.4, y + r * 1.02], [x + r * 0.95, y + r * 1.42]], K.fs(mix(P.stone, P.inner, 0.35), 0.6));
    s += poly([[x - r * 0.32, y + r * 1.05], [x + r * 0.32, y + r * 1.05], [x + r * 0.26, y - r * 0.5], [x - r * 0.26, y - r * 0.5]], K.fs(tw, 0.7));
    for (let i = 0; i < 3; i++) s += rect(x - r * 0.26 + i * r * 0.2, y - r * 0.64, r * 0.12, r * 0.14, K.fs(tw, 0.5));
    [[-0.05, -0.25], [-0.15, 0.2], [0.05, 0.55]].forEach(([u, v]) => { s += rect(x + u * r, y + v * r, r * 0.11, r * 0.18, K.fs(mix(P.sol, '#e4572e', 0.4), 0.5)); });
    s += `<g transform="rotate(28 ${P2(x + r * 0.5, y - r * 0.9)})">` + poly([[x + r * 0.3, y - r * 0.82], [x + r * 0.7, y - r * 0.82], [x + r * 0.72, y - r * 1.04], [x + r * 0.6, y - r * 0.92], [x + r * 0.5, y - r * 1.08], [x + r * 0.4, y - r * 0.92], [x + r * 0.28, y - r * 1.04]], K.fs(P.sol, 0.6)) + '</g>';
    s += poly([[x - r * 0.95, y - r * 1.42], [x - r * 0.42, y - r * 1.05], [x - r * 0.54, y - r * 1.0], [x - r * 0.1, y - r * 0.6], [x - r * 0.36, y - r * 0.94], [x - r * 0.24, y - r * 0.98], [x - r * 0.78, y - r * 1.4]], K.fs(P.glow, 0.5));
    [[-0.6, -0.2], [0.62, -0.35], [-0.72, 0.5], [0.7, 0.4], [0.5, 0.85]].forEach(([u, v]) => { s += flame(x + u * r, y + v * r, r * 0.05, r * 0.16, K.fs(P.sol, 0.4)); });
    return s;
  },
  starcard(x, y, r, K) {
    const P = K.P, cy = y - r * 0.45;
    const big = Array.from({ length: 16 }, (_, i) => polar(x, cy, i % 2 ? r * 0.2 : (i % 4 ? r * 0.42 : r * 0.62), -PI / 2 + i * TAU / 16));
    let s = poly(big, K.fs(P.sol, 0.7));
    for (let i = 0; i < 7; i++) {
      const [px, py] = polar(x, cy, r * 0.86, PI * 0.95 + i * PI * 1.1 / 6), sm = Array.from({ length: 16 }, (_, k) => polar(px, py, k % 2 ? r * 0.04 : r * 0.11, -PI / 2 + k * TAU / 16));
      s += poly(sm, K.fs(P.glow, 0.35));
    }
    s += `<path d="${ellD(x + r * 0.2, y + r * 1.1, r * 0.75, r * 0.2)}" ${K.fs(mix(P.inner, P.luna, 0.35), 0.5)}/>`;
    s += `<path d="M${P2(x - r * 0.35, y + r * 0.5)}Q${P2(x - r * 0.1, y + r * 0.55)} ${P2(x + r * 0.05, y + r * 1.0)}" ${ks(K, r * 0.06, mix(P.luna, P.glow, 0.4))}/>`;
    return s + `<g transform="rotate(-50 ${P2(x - r * 0.45, y + r * 0.45)})">${chalice(x - r * 0.45, y + r * 0.45, r * 0.26, K, mix(P.sol, '#d98a3a', 0.4))}</g>`;
  },
  mooncard(x, y, r, K) {
    const P = K.P, my = y - r * 0.68, tw = mix(P.stone, P.luna, 0.3), K2 = Object.assign({}, K, { p: 0.5 });
    let s = `<path d="M${P2(x + r * 0.05, y + r * 1.45)}C${P2(x - r * 0.45, y + r * 1.1)} ${P2(x + r * 0.35, y + r * 0.8)} ${P2(x - r * 0.02, y + r * 0.5)}S${P2(x + r * 0.05, y + r * 0.2)} ${P2(x, y + r * 0.1)}" ${ks(K, r * 0.08, mix(P.sol, P.stone, 0.4))}/>`;
    [-1, 1].forEach(sd => {
      const tx = x + sd * r * 0.62;
      s += rect(tx - r * 0.16, y, r * 0.32, r * 1.0, K.fs(tw, 0.6)) + poly([[tx - r * 0.2, y], [tx + r * 0.2, y], [tx, y - r * 0.26]], K.fs(tw, 0.6)) + rect(tx - r * 0.04, y + r * 0.2, r * 0.08, r * 0.16, K.dot(P.inner));
    });
    s += `<path d="${ellD(x, y + r * 1.32, r * 0.55, r * 0.12)}" ${K.fs(mix(P.inner, P.luna, 0.35), 0.5)}/>`;
    s += sunRays(x, my, r * 0.3, r * 0.56, 16, K2, K.fs(mix(P.sol, P.luna, 0.5), 0.4)) + circ(x, my, r * 0.31, K.fs(mix(P.sol, P.luna, 0.5), 0.6));
    s += crescent(x, my, r * 0.27, r * 0.12, 0, r * 0.24, K.fs(P.luna, 0.5));
    [[-0.22, -0.05], [0.04, 0.06], [0.26, -0.08]].forEach(([u, v]) => { s += flame(x + u * r, y + v * r, r * 0.05, r * 0.14, K.fs(P.sol, 0.4)); });
    return s;
  },
  suncard(x, y, r, K) {
    const P = K.P, cy = y - r * 0.4, K2 = Object.assign({}, K, { p: 0.5 });
    let s = sunRays(x, cy, r * 0.42, r * 0.92, 16, K2, K.fs(P.sol, 0.5)) + circ(x, cy, r * 0.44, K.fs(P.sol, 0.8)) + circ(x, cy, r * 0.32, K.st(0.5));
    s += rect(x - r * 0.98, y + r * 0.78, r * 1.96, r * 0.5, K.fs(mix(P.stone, P.sol, 0.25), 0.6));
    s += seg(x - r * 0.98, y + r * 1.03, x + r * 0.98, y + r * 1.03, K.st(0.4));
    for (let i = 0; i < 4; i++) s += seg(x - r * 0.75 + i * r * 0.5, y + r * 0.78, x - r * 0.75 + i * r * 0.5, y + r * 1.03, K.st(0.4)) + seg(x - r * 0.5 + i * r * 0.5, y + r * 1.03, x - r * 0.5 + i * r * 0.5, y + r * 1.28, K.st(0.4));
    [-0.6, 0, 0.6].forEach(u => {
      const fx = x + u * r, fy = y + r * 0.55;
      s += seg(fx, fy, fx, y + r * 0.78, ks(K, r * 0.04, green(K))) + lotusRing(fx, fy, r * 0.06, r * 0.2, 10, K, P.sol, 0, 0.35) + circ(fx, fy, r * 0.08, K.fs(mix(P.inner, '#5a3416', 0.4), 0.4));
    });
    return s;
  },
  judgement(x, y, r, K) {
    const P = K.P, m = [x - r * 0.92, y - r * 1.12], b = [x + r * 0.6, y - r * 0.2];
    const dx = b[0] - m[0], dy = b[1] - m[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    const at = (t, hw, sd) => [m[0] + ux * L * t + nx * hw * sd, m[1] + uy * L * t + ny * hw * sd];
    const prof = [[0, 0.04], [0.72, 0.04], [0.88, 0.1], [1, 0.25]];
    const ptsT = prof.map(([t, w]) => at(t, w * r, 1)).concat(prof.slice().reverse().map(([t, w]) => at(t, w * r, -1)));
    const p1 = at(0.32, 0, 0), p2 = at(0.62, 0, 0);
    let s = poly([p1, p2, [p2[0], p2[1] + r * 0.6], [p1[0], p1[1] + r * 0.6]], K.fs(P.glow, 0.6));
    const fc = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2 + r * 0.3];
    s += `<path d="M${P2(fc[0], fc[1] - r * 0.2)}L${P2(fc[0], fc[1] + r * 0.2)}M${P2(fc[0] - r * 0.17, fc[1])}L${P2(fc[0] + r * 0.17, fc[1])}" ${ks(K, r * 0.07, red(K))}/>`;
    s += poly(ptsT, K.fs(P.sol, 0.6));
    s += rect(x - r * 1.0, y + r * 1.22, r * 2.0, r * 0.2, K.fs(mix(P.inner, P.luna, 0.35), 0.4));
    [-0.55, 0, 0.55].forEach(u => {
      const cx = x + u * r, base = y + r * 1.22;
      s += rect(cx - r * 0.22, base - r * 0.12, r * 0.44, r * 0.14, K.fs(mix(P.inner, P.stone, 0.4), 0.4));
      s += `<path d="M${P2(cx, base - r * 0.12)}L${P2(cx, base - r * 0.42)}M${P2(cx - r * 0.17, base - r * 0.68)}L${P2(cx, base - r * 0.36)}L${P2(cx + r * 0.17, base - r * 0.68)}" ${ks(K, r * 0.06, mix(P.luna, P.glow, 0.4))}/>`;
      s += circ(cx, base - r * 0.56, r * 0.08, K.fs(mix(P.glow, P.luna, 0.4), 0.4));
    });
    return s;
  },
  world(x, y, r, K) {
    const P = K.P, g = green(K), rx = r * 0.62, ry = r * 1.08;
    let s = `<path d="${ellD(x, y, rx, ry)}" ${ks(K, r * 0.05, g)}/>`;
    for (let i = 0; i < 30; i++) {
      const t = i / 30 * TAU, px = x + rx * Math.cos(t), py = y + ry * Math.sin(t), ta = Math.atan2(ry * Math.cos(t), -rx * Math.sin(t));
      s += leaf(px, py, r * 0.2, ta + (i % 2 ? 0.55 : -0.55), r * 0.05, K.fs(g, 0.35));
    }
    [-1, 1].forEach(sd => { s += `<path d="${lemD(x, y + sd * ry, r * 0.2, r * 0.08)}" ${ks(K, r * 0.05, red(K))}/>`; });
    const sc = mix(P.luna, '#7b4fa0', 0.35);
    s += `<path d="M${P2(x, y - r * 0.3)}Q${P2(x + r * 0.24, y + r * 0.05)} ${P2(x + r * 0.16, y + r * 0.3)}L${P2(x - r * 0.16, y + r * 0.3)}Q${P2(x - r * 0.24, y + r * 0.05)} ${P2(x, y - r * 0.3)}Z" ${K.fs(sc, 0.5)}/>`;
    s += `<path d="M${P2(x - r * 0.05, y + r * 0.3)}L${P2(x - r * 0.05, y + r * 0.72)}M${P2(x + r * 0.06, y + r * 0.3)}L${P2(x + r * 0.2, y + r * 0.5)}L${P2(x - r * 0.02, y + r * 0.56)}" ${ks(K, r * 0.06, mix(P.glow, P.sol, 0.35))}/>`;
    s += seg(x - r * 0.08, y - r * 0.15, x - r * 0.3, y - r * 0.02, ks(K, r * 0.04, mix(P.glow, P.sol, 0.35))) + seg(x + r * 0.08, y - r * 0.15, x + r * 0.3, y - r * 0.24, ks(K, r * 0.04, mix(P.glow, P.sol, 0.35)));
    s += seg(x - r * 0.3, y - r * 0.2, x - r * 0.3, y + r * 0.14, ks(K, r * 0.035, P.sol)) + seg(x + r * 0.3, y - r * 0.42, x + r * 0.3, y - r * 0.08, ks(K, r * 0.035, P.sol));
    s += circ(x, y - r * 0.4, r * 0.1, K.fs(mix(P.glow, P.sol, 0.35), 0.5));
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([u, v]) => { s += sparkle(x + u * r * 0.86, y + v * r * 1.32, r * 0.12, K); });
    return s;
  }
};

/* A Major Arcana card: a stone tablet with the numeral at the top and the emblem in a dark panel. */
function cardSym(kind, x, y, r, K) {
  const P = K.P, h = r * 1.96, w = h * 0.62, x0 = x - w / 2, y0 = y - h / 2, band = h * 0.14, pad = w * 0.07;
  const num = (T.SYM && T.SYM[kind] ? T.SYM[kind].num : 0) | 0;
  let s = rect(x0, y0, w, h, K.fs(mix(P.stone, P.sol, 0.18), 1), w * 0.07);
  const ph = h - band - pad, pw = w - pad * 2;
  s += rect(x0 + pad, y0 + band, pw, ph, K.fs(mix(P.inner, P.stone, 0.4), 0.6), w * 0.03);
  s += word(T.ROMAN ? T.ROMAN[num] : String(num), x, y0 + band * 0.52, band * 0.52, ks(K, Math.max(K.lw * 0.6, band * 0.09), P.line));
  const ex = x, ey = y0 + band + ph / 2, re = pw / 2 * 0.86;
  return s + ARCANA[kind](ex, ey, re, K);
}

/* Suits and emblems, drawn plain inside radius r like the other symbols. */
const PLAIN = {
  wands(x, y, r, K) {
    let s = circ(x, y, r, K.st(0.6)) + `<g transform="rotate(18 ${P2(x, y)})">`;
    s += rect(x - r * 0.08, y - r * 0.82, r * 0.16, r * 1.66, K.fs(wood(K), 0.7), r * 0.06) + circ(x, y - r * 0.82, r * 0.1, K.fs(wood(K), 0.6));
    [-0.55, -0.3, -0.05, 0.2, 0.45].forEach((v, i) => {
      const sd = i % 2 ? 1 : -1;
      s += leaf(x + sd * r * 0.07, y + v * r, r * 0.3, sd > 0 ? -PI / 4 : -3 * PI / 4, r * 0.08, K.fs(green(K), 0.5));
    });
    return s + flame(x, y - r * 0.9, r * 0.07, r * 0.2, K.fs(K.P.sol, 0.4)) + '</g>';
  },
  cups(x, y, r, K) {
    const P = K.P, water = mix(P.luna, P.glow, 0.4);
    let s = circ(x, y, r, K.st(0.6));
    [-1, 1].forEach(sd => {
      s += `<path d="M${P2(x + sd * r * 0.3, y - r * 0.42)}Q${P2(x + sd * r * 0.78, y - r * 0.5)} ${P2(x + sd * r * 0.72, y + r * 0.45)}" ${ks(K, r * 0.04, water)}/>`;
      s += `<path d="M${P2(x + sd * r * 0.18, y - r * 0.42)}Q${P2(x + sd * r * 0.6, y - r * 0.3)} ${P2(x + sd * r * 0.56, y + r * 0.6)}" ${ks(K, r * 0.03, water)}/>`;
    });
    s += chalice(x, y + r * 0.08, r * 0.78, K, P.sol);
    return s + flame(x, y - r * 0.6, r * 0.06, r * 0.18, K.fs(water, 0.4)) + circ(x, y - r * 0.78, r * 0.07, K.fs(P.glow, 0.4));
  },
  swords(x, y, r, K) {
    const P = K.P, cy = y - r * 0.5;
    let s = circ(x, y, r, K.st(0.6)) + swordUp(x, y - r * 0.95, y + r * 0.86, r * 0.075, K);
    s += `<path d="M${P2(x - r * 0.62, cy - r * 0.02)}Q${P2(x - r * 0.75, cy + r * 0.4)} ${P2(x - r * 0.48, cy + r * 0.6)}M${P2(x + r * 0.62, cy - r * 0.02)}Q${P2(x + r * 0.75, cy + r * 0.4)} ${P2(x + r * 0.48, cy + r * 0.6)}" ${ks(K, r * 0.03, green(K))}/>`;
    for (let i = 0; i < 4; i++) { s += leaf(x - r * 0.66 + i * 0.02 * r, cy + r * (0.1 + i * 0.13), r * 0.14, PI * 0.85, r * 0.04, K.fs(green(K), 0.3)) + leaf(x + r * 0.66 - i * 0.02 * r, cy + r * (0.1 + i * 0.13), r * 0.14, PI * 0.15, r * 0.04, K.fs(green(K), 0.3)); }
    s += poly([[x - r * 0.3, cy + r * 0.06], [x + r * 0.3, cy + r * 0.06], [x + r * 0.36, cy - r * 0.2], [x + r * 0.18, cy - r * 0.08], [x, cy - r * 0.26], [x - r * 0.18, cy - r * 0.08], [x - r * 0.36, cy - r * 0.2]], K.fs(P.sol, 0.6));
    return s;
  },
  pentacles(x, y, r, K) {
    const P = K.P;
    return circ(x, y, r * 0.95, K.fs(P.sol, 1)) + circ(x, y, r * 0.8, K.fs(mix(P.sol, P.glow, 0.3), 0.6)) +
      `<path d="${pentD(x, y, r * 0.76)}" ${ks(K, r * 0.06, mix(P.line, P.inner, 0.3))}/>` + circ(x, y, r * 0.06, K.dot(P.line));
  },
  lemniscate(x, y, r, K) {
    const d = lemD(x, y, r * 0.92, r * 0.42);
    return circ(x, y, r, K.st(0.5)) + `<path d="${d}" ${ks(K, r * 0.17, K.P.line)}/>` +
      `<path d="${d}" fill="none" stroke="${K.art ? K.paper : K.P.sol}" stroke-width="${f(r * 0.1)}"/>` + circ(x, y, r * 0.07, K.dot(K.P.line));
  },
  pomegranate(x, y, r, K) {
    const P = K.P, rd = red(K), cy = y + r * 0.12;
    let s = leaf(x + r * 0.1, y - r * 0.6, r * 0.5, -0.5, r * 0.14, K.fs(green(K), 0.5));
    s += circ(x, cy, r * 0.76, K.fs(rd, 0.9));
    s += poly([[x - r * 0.22, cy - r * 0.66], [x - r * 0.26, cy - r * 0.95], [x - r * 0.1, cy - r * 0.8], [x, cy - r * 0.98], [x + r * 0.1, cy - r * 0.8], [x + r * 0.26, cy - r * 0.95], [x + r * 0.22, cy - r * 0.66]], K.fs(mix(rd, P.inner, 0.25), 0.6));
    const lens = `M${P2(x + r * 0.08, cy - r * 0.48)}Q${P2(x + r * 0.62, cy + r * 0.05)} ${P2(x + r * 0.08, cy + r * 0.6)}Q${P2(x - r * 0.38, cy + r * 0.05)} ${P2(x + r * 0.08, cy - r * 0.48)}Z`;
    s += `<path d="${lens}" ${K.fs(mix(P.glow, rd, 0.35), 0.6)}/>`;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 2 + (j % 2); i++) {
      const sx = x + r * 0.08 + (i - (1 + (j % 2)) / 2 + 0.5) * r * 0.16, sy = cy - r * 0.3 + j * r * 0.17;
      s += circ(sx, sy, r * 0.055, K.fs(rd, 0.3));
    }
    return s;
  },
  rose(x, y, r, K) {
    const g = green(K);
    let s = `<path d="M${P2(x, y + r * 0.2)}Q${P2(x - r * 0.1, y + r * 0.6)} ${P2(x + r * 0.05, y + r * 0.98)}" ${ks(K, r * 0.06, g)}/>`;
    s += leaf(x - r * 0.04, y + r * 0.55, r * 0.42, PI + 0.4, r * 0.13, K.fs(g, 0.5)) + leaf(x + r * 0.01, y + r * 0.7, r * 0.38, -0.35, r * 0.12, K.fs(g, 0.5));
    return s + roseFlower(x, y - r * 0.2, r * 0.62, K, red(K));
  },
  lily(x, y, r, K) {
    const g = green(K);
    return `<path d="M${P2(x, y + r * 0.1)}L${P2(x, y + r * 0.98)}" ${ks(K, r * 0.05, g)}/>` + leaf(x, y + r * 0.72, r * 0.4, PI + 0.6, r * 0.09, K.fs(g, 0.5)) +
      leaf(x, y + r * 0.6, r * 0.4, -0.6, r * 0.09, K.fs(g, 0.5)) + lilyFlower(x, y - r * 0.18, r * 0.74, K);
  },
  ankh(x, y, r, K) {
    const P = K.P, at = K.fs(P.sol, 0.9);
    return poly([[x - r * 0.1, y - r * 0.02], [x + r * 0.1, y - r * 0.02], [x + r * 0.2, y + r * 0.95], [x - r * 0.2, y + r * 0.95]], at) +
      poly([[x - r * 0.66, y - r * 0.16], [x - r * 0.1, y - r * 0.1], [x + r * 0.1, y - r * 0.1], [x + r * 0.66, y - r * 0.16], [x + r * 0.66, y + r * 0.1], [x + r * 0.1, y + r * 0.04], [x - r * 0.1, y + r * 0.04], [x - r * 0.66, y + r * 0.1]], at) +
      `<path d="${ellD(x, y - r * 0.52, r * 0.32, r * 0.42)}${ellD(x, y - r * 0.5, r * 0.17, r * 0.27)}" fill-rule="evenodd" ${at}/>`;
  }
};

/* B and J for Boaz and Jachin, and the small pomegranate of the borders. */
function pomSmall(x, y, r, K, fill) {
  return circ(x, y, r, K.fs(fill, 0.5)) + poly([[x - r * 0.4, y - r * 0.78], [x - r * 0.42, y - r * 1.3], [x - r * 0.14, y - r * 1.02], [x, y - r * 1.36], [x + r * 0.14, y - r * 1.02], [x + r * 0.42, y - r * 1.3], [x + r * 0.4, y - r * 0.78]], K.fs(fill, 0.4));
}

/* ---------- zodiac signs, the moon's nodes and the planets ---------- */
/* Glyphs in a unit box (about -0.7 to 0.7), drawn by uglyph at any size. */
const uring = (x, y, R) => `M${x + R} ${y}A${R} ${R} 0 1 1 ${x - R} ${y}A${R} ${R} 0 1 1 ${x + R} ${y}`;
const ZOD = {
  aries: 'M0 .66V-.18C0-.66-.62-.72-.64-.3C-.65-.06-.5.04-.36.04M0-.18C0-.66.62-.72.64-.3C.65-.06.5.04.36.04',
  taurus: 'M-.62-.6Q0 .46.62-.6' + uring(0, 0.27, 0.34),
  gemini: 'M-.27-.5V.5M.27-.5V.5M-.6-.64Q0-.42.6-.64M-.6.64Q0 .42.6.64',
  cancer: uring(-0.3, -0.2, 0.17) + 'M-.3-.37C.05-.62.5-.55.66-.22' + uring(0.3, 0.2, 0.17) + 'M.3.37C-.05.62-.5.55-.66.22',
  leo: uring(-0.36, 0.22, 0.2) + 'M-.18.14C-.32-.32-.1-.66.2-.62C.56-.57.52-.2.28.12C.1.36.18.62.42.62C.54.62.62.54.66.44',
  virgo: 'M-.66-.46Q-.5-.58-.46-.32V.52M-.46-.3Q-.34-.58-.18-.46Q-.1-.4-.1-.24V.52M-.1-.28Q.04-.58.2-.46Q.28-.4.28-.22V.3Q.28.58.06.66M.28.06C.5-.16.74.06.52.3C.4.44.26.56.16.7',
  libra: 'M-.66.44H.66M-.66.14H-.26C-.42-.08-.34-.5 0-.5C.34-.5.42-.08.26.14H.66',
  scorpio: 'M-.66-.46Q-.5-.58-.46-.32V.44M-.46-.3Q-.34-.58-.18-.46Q-.1-.4-.1-.24V.44M-.1-.28Q.04-.58.2-.46Q.28-.4.28-.22V.36Q.28.54.46.54H.66M.5.38L.68.54L.5.7',
  sagittarius: 'M-.58.58L.58-.58M.06-.58H.58V-.06M-.44-.04L.04.44',
  capricorn: 'M-.68-.48Q-.54-.6-.46-.36L-.24.46L.02-.42C.08-.62.3-.62.32-.36V.3C.32.6.66.6.66.3C.66.06.4 0 .32.2C.24.42.2.62-.02.68',
  aquarius: 'M-.66-.12L-.4-.34L-.14-.12L.12-.34L.38-.12L.64-.34M-.66.3L-.4.08L-.14.3L.12.08L.38.3L.64.08',
  pisces: 'M-.54-.62Q-.12 0-.54.62M.54-.62Q.12 0 .54.62M-.42 0H.42',
  rahu: 'M-.3.4C-.72.1-.62-.6 0-.6C.62-.6.72.1.3.4' + uring(-0.4, 0.5, 0.13) + uring(0.4, 0.5, 0.13),
  ketu: 'M-.3-.4C-.72-.1-.62.6 0 .6C.62.6.72-.1.3-.4' + uring(-0.4, -0.5, 0.13) + uring(0.4, -0.5, 0.13)
};
const ZOD_ORDER = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
/* The seven planets in the order of the days of the week, as unit glyphs. */
const MOON_D = 'M.18-.6A.64 .64 0 1 0 .18 .6A.7 .7 0 0 1 .18-.6Z';
const unitOf = fn => { const d = fn(0, 0, 100); return { d, s: 0.01 }; };
const PLANETS = [
  { d: ALCH.gold(0, 0, 100) + 'M8 0A8 8 0 1 1-8 0A8 8 0 1 1 8 0', s: 0.01 }, { d: MOON_D, s: 1 }, unitOf(ALCH.iron),
  unitOf(ALCH.mercury), unitOf(ALCH.tin), unitOf(ALCH.copper), unitOf(ALCH.lead)];
/* A unit glyph at x, y, scaled by s: gold with a dark edge, or hollow in line art. */
function uglyph(d, x, y, s, w, K, col, u = 1) {
  const edge = K.lw * 1.4, k = s * u, tf = `transform="translate(${P2(x, y)}) scale(${k.toFixed(4)})"`;
  return `<path d="${d}" ${tf} fill="none" stroke="${K.P.line}" stroke-width="${((w + edge) / k).toFixed(4)}"/>` +
    `<path d="${d}" ${tf} fill="none" stroke="${K.art ? K.paper : col || K.metal}" stroke-width="${(Math.max(0.5, w - (K.art ? edge : 0)) / k).toFixed(4)}"/>`;
}
/* A plain single stroke, for small marks in rings and bands. */
const ustroke = (d, x, y, k, w, col, extra = '') =>
  `<path d="${d}" transform="translate(${P2(x, y)}) scale(${k.toFixed(4)})" fill="none" stroke="${col}" stroke-width="${(w / k).toFixed(4)}"${extra}/>`;
const signCol = (kind, K) => ELEMENT_COL[(T.SYM && T.SYM[kind] && T.SYM[kind].el[0]) || 'fire'](K);
function zodSym(kind, x, y, r, K) {
  const col = kind === 'rahu' || kind === 'ketu' ? mix(K.metal, K.P.luna, 0.4) : signCol(kind, K);
  return medal(x, y, r, K) + uglyph(ZOD[kind], x, y, r, r * 0.085, K, col);
}

/* ---------- more stars ---------- */
const fixedStar = n => (x, y, r, K) => circ(x, y, r, K.st(0.8)) + `<path d="${starPath(x, y, r * 0.92, n, STAR_K[n])}" ${K.fs(K.metal, 1)}/>` +
  (n === 7 ? Array.from({ length: 7 }, (_, i) => { const [px, py] = polar(x, y, r * 0.92, -PI / 2 + i * TAU / 7); return circ(px, py, r * 0.06, K.fs(i % 2 ? K.P.luna : K.P.sol, 0.5)); }).join('') : '') +
  circ(x, y, r * 0.08, K.dot(K.P.line));
function ishtarSym(x, y, r, K) {
  let s = circ(x, y, r, K.fs(mix(K.P.inner, K.metal, 0.1), 0.8));
  for (let i = 0; i < 8; i++) {
    const a = -PI / 2 + i * TAU / 8;
    s += i % 2 ? wavyRay(x, y, r * 0.2, r * 0.9, a, r * 0.07, K.fs(K.P.luna, 0.6)) : straightRay(x, y, r * 0.2, r * 0.9, a, r * 0.13, K.fs(K.P.sol, 0.6));
  }
  return s + circ(x, y, r * 0.22, K.fs(K.metal, 0.8)) + circ(x, y, r * 0.07, K.dot(K.P.line));
}
function compassSym(x, y, r, K) {
  let s = circ(x, y, r * 0.66, K.st(0.5)) + circ(x, y, r * 0.6, K.st(0.35));
  [1, 0].forEach(long => {
    for (let i = long ? 0 : 1; i < 8; i += 2) {
      const a = -PI / 2 + i * PI / 4, L = long ? r * 0.96 : r * 0.58, w = long ? r * 0.15 : r * 0.1;
      const tip = polar(x, y, L, a), lft = polar(x, y, w, a - PI / 4), rgt = polar(x, y, w, a + PI / 4);
      s += poly([[x, y], tip, lft], K.fs(long ? K.P.sol : mix(K.P.sol, K.P.luna, 0.5), 0.6)) +
        poly([[x, y], tip, rgt], K.fs(long ? mix(K.P.inner, K.P.sol, 0.35) : mix(K.P.inner, K.P.luna, 0.4), 0.6));
    }
  });
  return s + circ(x, y, r * 0.07, K.fs(K.P.glow, 0.6)) + `<path d="${starPath(x, y - r * 0.96, r * 0.1, 5, 2)}" ${K.fs(K.P.glow, 0.4)}/>`;
}

/* ---------- colour ---------- */
/* A style context recoloured for one symbol, or for the rays, rings or band. */
function tintK(K, t, lines) {
  const col = T.tintHex ? T.tintHex(t) : null;
  if (!col) return K;
  const P = Object.assign({}, K.P, { sol: col, luna: mix(col, '#ffffff', 0.3), glow: mix(col, '#ffffff', 0.65), star: col });
  if (lines || K.art) P.line = K.art ? col : mix(col, P.line, 0.3);
  const K2 = makeK(P, { art: K.art, lw: K.lw, p: K.p, n: K.n, sunLeft: K.sunLeft, paper: K.paper });
  K2.metal = col;
  K2.tint = col;
  return K2;
}

/* ---------- creatures: the white butterfly, the white moth and the scarab ---------- */
let gid = 0;
const WHITE = '#fbf9f3';
/* a soft halo so a white creature reads on any sky */
const halo = (x, y, r, K) => (K.art ? '' : circ(x, y, r, `fill="${K.P.glow}" opacity=".13"`));
/* both wings of one side, mirrored with sd = -1 (left) or 1 (right); pts in units of r */
const wingD = (x, y, r, sd, pts) => 'M' + pts.map((p, i) => (i && i % 3 === 1 ? 'C' : '') + P2(x + sd * p[0] * r, y + p[1] * r)).join(' ').replace(/ C/g, 'C') + 'Z';
function butterflySym(x, y, r, K) {
  const P = K.P, wing = K.tint || WHITE, vein = K.art ? P.line : mix(wing, '#6d6a78', 0.45), ink = '#2b2832';
  let s = halo(x, y, r * 0.98, K);
  [-1, 1].forEach(sd => {
    /* hind wing, then fore wing over it */
    const fore = wingD(x, y, r, sd, [[0.05, -0.16], [0.26, -0.74], [0.82, -0.9], [0.9, -0.6], [0.96, -0.34], [0.6, -0.04], [0.05, 0.0]]), cid = 'bw' + (++gid);
    s += `<path d="${wingD(x, y, r, sd, [[0.05, 0.02], [0.52, -0.04], [0.8, 0.28], [0.62, 0.58], [0.48, 0.8], [0.17, 0.64], [0.05, 0.26]])}" ${K.fs(wing, 0.8)}/>`;
    s += `<path d="${fore}" ${K.fs(wing, 0.8)}/>`;
    /* veins */
    [[[0.08, -0.08], [0.45, -0.35], [0.82, -0.62]], [[0.08, -0.05], [0.5, -0.18], [0.86, -0.38]], [[0.08, -0.03], [0.36, -0.06], [0.56, -0.13]],
      [[0.08, 0.06], [0.4, 0.2], [0.62, 0.5]], [[0.08, 0.1], [0.3, 0.35], [0.36, 0.66]]].forEach(([a, b, e]) => {
      s += `<path d="M${P2(x + sd * a[0] * r, y + a[1] * r)}Q${P2(x + sd * b[0] * r, y + b[1] * r)} ${P2(x + sd * e[0] * r, y + e[1] * r)}" ${ks(K, K.lw * 0.35, vein)}/>`;
    });
    /* the dark tip and spots of a cabbage white */
    if (!K.art) {
      /* the tip is a disc cut to the wing's own outline */
      s += `<clipPath id="${cid}"><path d="${fore}"/></clipPath>` + circ(x + sd * 0.98 * r, y - 0.86 * r, r * 0.4, `fill="${ink}" opacity=".78" clip-path="url(#${cid})"`);
      s += circ(x + sd * 0.5 * r, y - 0.42 * r, r * 0.055, `fill="${ink}" opacity=".8"`) + circ(x + sd * 0.4 * r, y + 0.08 * r, r * 0.04, `fill="${ink}" opacity=".7"`);
    } else s += circ(x + sd * 0.5 * r, y - 0.42 * r, r * 0.05, K.st(0.5));
    /* clubbed antennae */
    s += `<path d="M${P2(x + sd * 0.02 * r, y - 0.5 * r)}Q${P2(x + sd * 0.08 * r, y - 0.82 * r)} ${P2(x + sd * 0.27 * r, y - 0.93 * r)}" ${ks(K, K.lw * 0.55, P.line)}/>` + circ(x + sd * 0.28 * r, y - 0.93 * r, r * 0.035, K.dot(P.line));
  });
  s += `<path d="${ellD(x, y + 0.08 * r, 0.045 * r, 0.4 * r)}" ${K.fs(mix(wing, ink, 0.55), 0.5)}/>`;
  s += `<path d="${ellD(x, y - 0.24 * r, 0.07 * r, 0.16 * r)}" ${K.fs(mix(wing, ink, 0.4), 0.5)}/>`;
  return s + circ(x, y - 0.46 * r, r * 0.065, K.fs(mix(wing, ink, 0.5), 0.5));
}
function mothSym(x, y, r, K) {
  const P = K.P, wing = K.tint || WHITE, line = K.art ? P.line : mix(wing, '#7d7488', 0.5);
  let s = halo(x, y, r * 0.98, K);
  [-1, 1].forEach(sd => {
    s += `<path d="${wingD(x, y, r, sd, [[0.06, 0.04], [0.5, 0.08], [0.72, 0.3], [0.6, 0.5], [0.46, 0.68], [0.2, 0.54], [0.06, 0.3]])}" ${K.fs(mix(wing, '#e9e4d6', 0.35), 0.8)}/>`;
    s += `<path d="${wingD(x, y, r, sd, [[0.06, -0.2], [0.34, -0.58], [0.8, -0.58], [0.96, -0.34], [0.92, -0.1], [0.56, 0.1], [0.06, 0.06]])}" ${K.fs(wing, 0.8)}/>`;
    /* wavy cross lines, an eye-spot and the fringe */
    [0.4, 0.66].forEach(t => {
      const a = [x + sd * t * 0.62 * r, y - (0.5 - t * 0.1) * r], b = [x + sd * (t * 0.7 + 0.12) * r, y + (0.08 - t * 0.04) * r];
      s += `<path d="M${P2(...a)}Q${P2((a[0] + b[0]) / 2 + sd * 0.08 * r, (a[1] + b[1]) / 2)} ${P2((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)}T${P2(...b)}" ${ks(K, K.lw * 0.35, line)}/>`;
    });
    s += circ(x + sd * 0.62 * r, y - 0.3 * r, r * 0.07, K.st(0.45, line)) + circ(x + sd * 0.62 * r, y - 0.3 * r, r * 0.025, K.dot(line));
    for (let i = 0; i < 5; i++) s += circ(x + sd * (0.9 - i * 0.03) * r, y + (-0.3 + i * 0.08) * r, r * 0.016, K.dot(line));
    /* feathered antennae */
    const A = [x + sd * 0.03 * r, y - 0.44 * r], B = [x + sd * 0.12 * r, y - 0.74 * r], E = [x + sd * 0.34 * r, y - 0.86 * r];
    s += `<path d="M${P2(...A)}Q${P2(...B)} ${P2(...E)}" ${ks(K, K.lw * 0.5, P.line)}/>`;
    for (let i = 1; i < 9; i++) {
      const t = i / 9, mt = 1 - t, px = mt * mt * A[0] + 2 * mt * t * B[0] + t * t * E[0], py = mt * mt * A[1] + 2 * mt * t * B[1] + t * t * E[1], bl = r * 0.07 * (1 - t * 0.5);
      s += seg(px, py, px + sd * bl * 0.4, py - bl, ks(K, K.lw * 0.3, P.line)) + seg(px, py, px - sd * bl * 0.6, py - bl * 0.7, ks(K, K.lw * 0.3, P.line));
    }
  });
  /* a furry body in rings */
  s += `<path d="${ellD(x, y + 0.02 * r, 0.1 * r, 0.38 * r)}" ${K.fs(mix(wing, '#cfc6b0', 0.5), 0.6)}/>`;
  for (let i = 0; i < 5; i++) { const yy = y + (0.02 + i * 0.07) * r; s += `<path d="M${P2(x - 0.085 * r, yy)}Q${P2(x, yy + 0.035 * r)} ${P2(x + 0.085 * r, yy)}" ${ks(K, K.lw * 0.3, line)}/>`; }
  return s + circ(x, y - 0.4 * r, r * 0.08, K.fs(mix(wing, '#cfc6b0', 0.6), 0.5));
}
/* the shining scarab, Khepri, pushing up the sun */
function scarabSym(x, y, r, K) {
  const P = K.P, id = 'sg' + (++gid), t = K.tint;
  const stops = t ? [mix(t, '#ffffff', 0.45), t, mix(t, '#000000', 0.45)] : ['#3fd1a0', '#1d8a64', '#1f5f86', '#c9a53a'];
  let s = K.art ? '' : `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${stops.map((c, i) => `<stop offset="${f(i / (stops.length - 1))}" stop-color="${c}"/>`).join('')}</linearGradient></defs>`;
  const shell = `url(#${id})`, leg = K.art ? P.line : t ? mix(t, '#000000', 0.55) : '#163b35', R = v => v * r;
  /* the sun disc between the forelegs */
  s += circ(x, y - R(0.8), R(0.15), K.fs(P.sol, 0.7));
  /* six legs, toothed at the front */
  [-1, 1].forEach(sd => {
    [[[0.3, -0.3], [0.56, -0.44], [0.2, -0.76]], [[0.36, 0.0], [0.72, -0.02], [0.86, 0.3]], [[0.34, 0.44], [0.64, 0.56], [0.7, 0.9]]].forEach(pts => {
      s += `<path d="M${pts.map(p => P2(x + sd * R(p[0]), y + R(p[1]))).join('L')}" ${ks(K, R(0.05), leg)} stroke-linecap="round" stroke-linejoin="round"/>`;
    });
    for (let i = 0; i < 3; i++) s += seg(x + sd * R(0.5 - i * 0.1), y - R(0.5 + i * 0.08), x + sd * R(0.58 - i * 0.1), y - R(0.46 + i * 0.08), ks(K, R(0.025), leg));
  });
  const fill = K.art ? `fill="${K.paper}"` : `fill="${shell}"`, edge = `stroke="${P.line}" stroke-width="${f(K.lw * 0.8)}"`;
  /* wing cases, the shield behind the head, and the head with its toothed edge */
  [-1, 1].forEach(sd => {
    s += `<path d="M${P2(x, y - R(0.1))}L${P2(x, y + R(0.8))}C${P2(x + sd * R(0.22), y + R(0.82))} ${P2(x + sd * R(0.44), y + R(0.6))} ${P2(x + sd * R(0.44), y + R(0.3))}C${P2(x + sd * R(0.45), y + R(0.04))} ${P2(x + sd * R(0.36), y - R(0.1))} ${P2(x, y - R(0.1))}Z" ${fill} ${edge}/>`;
    [0.12, 0.24, 0.34].forEach(v => { s += `<path d="M${P2(x + sd * R(v), y - R(0.04))}Q${P2(x + sd * R(v + 0.05), y + R(0.36))} ${P2(x + sd * R(v * 0.7), y + R(0.72))}" fill="none" stroke="${K.art ? P.line : '#0d2b2a'}" stroke-width="${f(K.lw * 0.3)}" opacity=".5"/>`; });
  });
  s += `<path d="M${P2(x - R(0.37), y - R(0.1))}C${P2(x - R(0.43), y - R(0.3))} ${P2(x - R(0.3), y - R(0.45))} ${P2(x, y - R(0.46))}C${P2(x + R(0.3), y - R(0.45))} ${P2(x + R(0.43), y - R(0.3))} ${P2(x + R(0.37), y - R(0.1))}Z" ${fill} ${edge}/>`;
  s += `<path d="M${P2(x - R(0.2), y - R(0.44))}Q${P2(x - R(0.23), y - R(0.6))} ${P2(x - R(0.11), y - R(0.64))}L${P2(x - R(0.06), y - R(0.59))}L${P2(x, y - R(0.66))}L${P2(x + R(0.06), y - R(0.59))}L${P2(x + R(0.11), y - R(0.64))}Q${P2(x + R(0.23), y - R(0.6))} ${P2(x + R(0.2), y - R(0.44))}Z" ${fill} ${edge}/>`;
  /* the shine */
  if (!K.art) {
    [-1, 1].forEach(sd => { s += `<ellipse cx="${f(x + sd * R(0.21))}" cy="${f(y + R(0.2))}" rx="${f(R(0.045))}" ry="${f(R(0.24))}" transform="rotate(${sd * 8} ${P2(x + sd * R(0.21), y + R(0.2))})" fill="#ffffff" opacity=".5"/>`; });
    s += `<ellipse cx="${f(x - R(0.12))}" cy="${f(y - R(0.32))}" rx="${f(R(0.11))}" ry="${f(R(0.035))}" transform="rotate(-14 ${P2(x - R(0.12), y - R(0.32))})" fill="#ffffff" opacity=".45"/>`;
    s += circ(x - R(0.05), y - R(0.86), R(0.04), 'fill="#ffffff" opacity=".6"');
  }
  return s;
}

/* ---------- pictures you upload ---------- */
/* While the picture is shown live it points at a short blob address; an export
   carries the whole picture inside the file instead. */
let EMBED = false;
const imgHref = im => (EMBED || !im.url ? im.data : im.url);
function imgSym(id, x, y, r, K) {
  const im = T.IMGS && T.IMGS[id];
  if (!im) return circ(x, y, r * 0.8, `fill="none" stroke="${K.P.line}" stroke-width="${f(K.lw)}" stroke-dasharray="${f(r * 0.12)} ${f(r * 0.1)}"`);
  const href = imgHref(im);
  if (im.shape === 'plain') {
    return `<image href="${href}" x="${f(x - r)}" y="${f(y - r)}" width="${f(2 * r)}" height="${f(2 * r)}" preserveAspectRatio="xMidYMid meet"/>`;
  }
  const cid = 'ic' + (++gid), ri = r * 0.9;
  return `<clipPath id="${cid}"><circle cx="${f(x)}" cy="${f(y)}" r="${f(ri)}"/></clipPath>` +
    `<image href="${href}" x="${f(x - ri)}" y="${f(y - ri)}" width="${f(2 * ri)}" height="${f(2 * ri)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${cid})"/>` +
    circ(x, y, ri, `fill="none" stroke="${K.tint || K.metal}" stroke-width="${f(Math.max(K.lw * 1.4, r * 0.07))}"`) + circ(x, y, r * 0.98, K.st(0.5));
}

function sym(kind, x, y, r, K) {
  if (!kind) return '';
  if (kind.startsWith('my')) return mySym(kind, x, y, r, K);
  if (kind.startsWith('img')) return imgSym(kind, x, y, r, K);
  if (ARCANA[kind]) return cardSym(kind, x, y, r, K);
  if (PLAIN[kind]) return PLAIN[kind](x, y, r, K);
  if (ZOD[kind]) return zodSym(kind, x, y, r, K);
  switch (kind) {
    case 'sun': return sunSym(x, y, r, K);
    case 'moon': return moonSym(x, y, r, K);
    case 'butterfly': return butterflySym(x, y, r, K);
    case 'moth': return mothSym(x, y, r, K);
    case 'scarab': return scarabSym(x, y, r, K);
    case 'conj': return conjSym(x, y, r, K);
    case 'eclipse': return eclipseSym(x, y, r, K);
    case 'star': return starSym(x, y, r, K);
    case 'shatkona': return shatSym(x, y, r, K);
    case 'sriyantra': return sriSym(x, y, r, K);
    case 'lotus': return lotusSym(x, y, r, K);
    case 'taijitu': return taijituSym(x, y, r, K);
    case 'tomoe': return tomoeSym(x, y, r, K);
    case 'spiral': return spiralSym(x, y, r, K);
    case 'ouroboros': return ouroSym(x, y, r, K);
    case 'seed': return seedSym(x, y, r, K);
    case 'flower': return flowerSym(x, y, r, K);
    case 'vesica': return vesicaSym(x, y, r, K);
    case 'stone': return stoneSym(x, y, r, K);
    case 'kundli': return kundliSym(x, y, r, K);
    case 'triple': return tripleSym(x, y, r, K);
    case 'eye': return eyeSym(x, y, r, K);
    case 'om': return omSym(x, y, r, K);
    case 'trishula': return trishulaSym(x, y, r, K);
    case 'svastika': return svastikaSym(x, y, r, K);
    case 'shankha': return shankhaSym(x, y, r, K);
    case 'chakra': return chakraSym(x, y, r, K);
    case 'damaru': return damaruSym(x, y, r, K);
    case 'lingam': return lingamSym(x, y, r, K);
    case 'tilak': return tilakSym(x, y, r, K);
    case 'kalasha': return kalashaSym(x, y, r, K);
    case 'diya': return diyaSym(x, y, r, K);
    case 'rangoli': return rangoliSym(x, y, r, K);
    case 'fire': case 'water': case 'air': case 'earth': return elemSym(kind)(x, y, r, K);
    case 'elements': return elementsSym(x, y, r, K);
    case 'sulfur': case 'mercury': case 'salt': case 'gold': case 'copper': case 'iron':
    case 'tin': case 'lead': case 'antimony': case 'monas': return alchSym(kind)(x, y, r, K);
    case 'caduceus': return caduceusSym(x, y, r, K);
    case 'opus': return opusSym(x, y, r, K);
    case 'pentagram': return fixedStar(5)(x, y, r, K);
    case 'heptagram': return fixedStar(7)(x, y, r, K);
    case 'ishtar': return ishtarSym(x, y, r, K);
    case 'compass': return compassSym(x, y, r, K);
    default: return '';
  }
}

/* The nine grahas, each with a simple mark. */
function grahaGlyph(i, x, y, r, K) {
  const at = K.fs(K.metal, 0.9);
  switch (i) {
    case 0: return sunSym(x, y, r * 1.1, K, 8);
    case 1: return moonSym(x, y, r * 1.1, K);
    case 2: return poly([polar(x, y, r * 0.8, -PI / 2), polar(x, y, r * 0.8, PI / 6), polar(x, y, r * 0.8, 5 * PI / 6)], K.fs(mix(K.P.sol, '#d2452b', 0.6), 0.9));
    case 3: return seg(x, y + r * 0.8, x, y - r * 0.5, K.st(1.2)) + poly([[x - r * 0.4, y - r * 0.25], [x, y - r * 0.85], [x + r * 0.4, y - r * 0.25]], at);
    case 4: return `<rect x="${f(x - r * 0.8)}" y="${f(y - r * 0.38)}" width="${f(r * 1.6)}" height="${f(r * 0.76)}" ${K.fs(K.P.sol, 0.9)}/>`;
    case 5: return poly([0, 1, 2, 3, 4].map(k => polar(x, y, r * 0.8, -PI / 2 + k * TAU / 5)), K.fs(K.P.luna, 0.9));
    case 6: return `<path d="M${P2(x - r * 0.45, y - r * 0.8)}Q${P2(x + r * 1.1, y)} ${P2(x - r * 0.45, y + r * 0.8)}Z" ${K.fs(mix(K.P.luna, K.P.inner, 0.5), 0.9)}/>`;
    case 7: return serpentHead([x + r * 0.2, y], [x - r, y], r * 0.4, K.metal, K);
    default: return seg(x - r * 0.4, y + r * 0.85, x - r * 0.4, y - r * 0.85, K.st(1.2)) + poly([[x - r * 0.4, y - r * 0.85], [x + r * 0.75, y - r * 0.45], [x - r * 0.4, y - r * 0.05]], at);
  }
}

/* ---------- path sampling (for ornaments along a frame) ---------- */
let sp = null;
function bandPoints(d, gy, margin, spacing, count) {
  if (!sp) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden';
    sp = document.createElementNS(NS, 'path');
    svg.appendChild(sp);
    document.body.appendChild(svg);
  }
  sp.setAttribute('d', d);
  const len = sp.getTotalLength(), N = 240;
  let first = -1, last = -1;
  for (let i = 0; i <= N; i++) {
    if (sp.getPointAtLength(len * i / N).y < gy - margin) { if (first < 0) first = i; last = i; }
  }
  if (first < 0) return [];
  const l0 = len * first / N, l1 = len * last / N;
  const n = count ? count - 1 : Math.max(1, Math.round((l1 - l0) / spacing));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const l = lerp(l0, l1, n ? i / n : 0.5), p = sp.getPointAtLength(l);
    const q = sp.getPointAtLength(Math.min(len, l + 1)), o = sp.getPointAtLength(Math.max(0, l - 1));
    out.push({ x: p.x, y: p.y, a: Math.atan2(q.y - o.y, q.x - o.x) });
  }
  return out;
}

function bandOrnament(kind, d, gy, g, K) {
  const open = d.replace(/Z\s*$/, '');
  const M = g * 0.45;
  let s = '';
  if (kind === 'nagas') {
    const pts = bandPoints(open, gy, M, 5).map(p => [p.x, p.y]);
    const h = Math.floor(pts.length / 2), cut = Math.max(3, Math.round(pts.length * 0.035));
    s += serpent(pts.slice(0, h - cut), g * 0.24, K.P.sol, K);
    s += serpent(pts.slice(h + cut).reverse(), g * 0.24, K.P.luna, K);
    return s;
  }
  if (kind === 'wreath') {
    /* two laurel branches rising from the ground and meeting at the crown */
    const pts = bandPoints(open, gy, M, g * 0.5), xs = pts.map(p => p.x), cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    let top = pts[0];
    pts.forEach((p, i) => {
      if (p.y < top.y) top = p;
      const dir = p.x > cx ? p.a + PI : p.a;
      s += leaf(p.x, p.y, g * 0.42, dir + (i % 2 ? 0.55 : -0.55), g * 0.11, K.fs(green(K), 0.45));
    });
    return s + `<path d="${lemD(top.x, top.y, g * 0.42, g * 0.17)}" ${ks(K, g * 0.1, red(K))}/>`;
  }
  if (kind === 'zodiac' || kind === 'planets' || kind === 'arcana') {
    /* each sign once, evenly round the frame, with small stars between */
    const N = kind === 'zodiac' ? 12 : kind === 'planets' ? 7 : 22, between = kind === 'arcana' ? 1 : 3;
    const pts = bandPoints(open, gy, M, 0, (N - 1) * (between + 1) + 1);
    pts.forEach((p, j) => {
      if (j % (between + 1)) { s += circ(p.x, p.y, g * 0.06, K.dot(K.P.star)); return; }
      const i = j / (between + 1);
      if (kind === 'zodiac') s += uglyph(ZOD[ZOD_ORDER[i]], p.x, p.y, g * 0.4, g * 0.07, K, signCol(ZOD_ORDER[i], K));
      else if (kind === 'planets') s += uglyph(PLANETS[i].d, p.x, p.y, g * 0.4, g * 0.07, K, i === 1 ? K.P.luna : i ? K.metal : K.P.sol, PLANETS[i].s);
      else s += word(T.ROMAN ? T.ROMAN[i] : String(i), p.x, p.y, g * 0.34, ks(K, g * 0.07, K.metal));
    });
    return s;
  }
  const spacing = { elements: 1.25, chakras: 1.05, flames: 0.62, rope: 0.3, meander: 0.9 }[kind] || 1.3;
  const pts = bandPoints(open, gy, M, g * spacing, kind === 'nakshatra' ? 27 : 0);
  pts.forEach((p, i) => {
    const deg = f(p.a * 180 / PI);
    switch (kind) {
      case 'stars': s += `<path d="${starPath(p.x, p.y, g * 0.34, 5, 2)}" ${K.fs(K.metal, 0.5)}/>`; break;
      case 'phases': s += phaseMoon(p.x, p.y, g * 0.3, (i % 8) / 8 + 0.0625, K); break;
      case 'swirls': s += `<path d="${TADPOLE}" transform="translate(${P2(p.x, p.y)}) rotate(${f(+deg + 45)}) scale(${(g * 0.0068).toFixed(4)}) translate(-31 -30)" ${K.fs(i % 2 ? K.P.luna : K.P.sol, 0.55 / (g * 0.0068))}/>`; break;
      case 'lotus': {
        const nx = Math.sin(p.a), ny = -Math.cos(p.a), L = g * 0.42, W = g * 0.32;
        const b1 = [p.x - nx * L + Math.cos(p.a) * W, p.y - ny * L + Math.sin(p.a) * W], b2 = [p.x - nx * L - Math.cos(p.a) * W, p.y - ny * L - Math.sin(p.a) * W];
        const tip = [p.x + nx * L, p.y + ny * L];
        const c1 = [p.x + Math.cos(p.a) * W * 1.1, p.y + Math.sin(p.a) * W * 1.1], c2 = [p.x - Math.cos(p.a) * W * 1.1, p.y - Math.sin(p.a) * W * 1.1];
        s += `<path d="M${P2(b1[0], b1[1])}Q${P2(c1[0], c1[1])} ${P2(tip[0], tip[1])}Q${P2(c2[0], c2[1])} ${P2(b2[0], b2[1])}Z" ${K.fs(i % 2 ? K.metal : mix(K.P.luna, K.metal, 0.4), 0.55)}/>`;
        break;
      }
      case 'nakshatra': s += circ(p.x, p.y, g * (i % 3 ? 0.09 : 0.15), K.dot(K.P.star)) + (i % 3 ? '' : sparkle(p.x, p.y, g * 0.32, K)); break;
      case 'beads': s += circ(p.x, p.y, g * 0.22, K.fs(i % 2 ? K.P.luna : K.P.sol, 0.5)); break;
      case 'pomegranates': s += pomSmall(p.x, p.y + g * 0.06, g * (i % 2 ? 0.17 : 0.22), K, i % 2 ? mix(red(K), K.P.sol, 0.3) : red(K)); break;
      case 'roses': s += i % 2 ? lilyFlower(p.x, p.y, g * 0.36, K) : roseFlower(p.x, p.y, g * 0.3, K, red(K)); break;
      case 'elements': {
        const k = ['fire', 'water', 'air', 'earth'][i % 4];
        s += glyph(elementD(p.x, p.y, g * 0.3, k), g * 0.06, K, ELEMENT_COL[k](K));
        break;
      }
      case 'chakras': {
        const col = T.CHAKRAS ? T.CHAKRAS[i % 7].col : K.metal;
        s += circ(p.x, p.y, g * 0.27, K.fs(col, 0.5)) + circ(p.x, p.y, g * 0.1, K.fs(mix(col, '#ffffff', 0.55), 0.35));
        break;
      }
      case 'flames': {
        const k = g * 0.95, col = i % 2 ? mix(K.P.sol, '#e4572e', 0.55) : K.P.sol;
        s += `<path d="M-.22 .32C-.34 .02-.12-.18 0-.56C.12-.18.34 .02.22 .32Q0 .42-.22 .32Z" transform="translate(${P2(p.x, p.y)}) rotate(${deg}) scale(${k.toFixed(3)})" ${K.fs(col, 0.45 / k)}/>`;
        break;
      }
      case 'rope':
        s += `<ellipse cx="${f(p.x)}" cy="${f(p.y)}" rx="${f(g * 0.34)}" ry="${f(g * 0.12)}" transform="rotate(${f(+deg + 52)} ${P2(p.x, p.y)})" ${K.fs(i % 2 ? K.P.luna : K.P.sol, 0.45)}/>`;
        break;
      case 'meander': {
        const k = g * 0.9;
        s += `<path d="M-.5-.36H.5M-.5 .36H.5M-.38 .36V-.22H.26V.16H-.14V-.04H.08" transform="translate(${P2(p.x, p.y)}) rotate(${deg}) scale(${k.toFixed(3)})" ${K.st(0.5 / k, K.metal)}/>`;
        break;
      }
      default: break;
    }
  });
  return s;
}
const sparkle = (x, y, r, K, op = 1) =>
  `<path d="M${P2(x, y - r)}Q${P2(x, y)} ${P2(x + r, y)}Q${P2(x, y)} ${P2(x, y + r)}Q${P2(x, y)} ${P2(x - r, y)}Q${P2(x, y)} ${P2(x, y - r)}Z" ${K.dot(K.P.star)}${opa(op)}/>`;

/* ---------- layout ---------- */
function place(st, c, gy, a, ratio) {
  const Hd = 2 * a * ratio, g = a * 0.17, nF = st.frames;
  const o = door(st.arch, c, gy, a, Hd, 0), out = door(st.arch, c, gy, a, Hd, nF * g);
  const pw = a * 0.36, gap = a * 0.16;
  const sideMost = st.pillars ? out.w + gap + pw * 1.35 : out.w + 8;
  let top = out.top;
  const keystone = st.lintel === 'keystone' && KEYED.has(st.arch);
  if (keystone) top -= g * 0.55;
  /* text over the arch: rings on a circle through the apex and the shoulders */
  const tx = texts(st), archT = tx.filter(t => t.place === 'arch'), tabT = tx.filter(t => t.place === 'tablet');
  let arch = null, tablet = null;
  if (archT.length) {
    const gap = a * 0.08, yA = top - gap, h = out.s - yA, w = out.w + gap;
    const sz = archT.map(t => a * 0.19 * tsize(t));
    if (h > w * 0.3) {
      /* the first line is the outermost, so the lines read from the top down */
      const R = (w * w + h * h) / (2 * h), rings = [];
      let rb = R;
      for (let i = sz.length - 1; i >= 0; i--) { rb += sz[i] * 0.3; rings[i] = rb; rb += sz[i] * 0.95; }
      arch = { cy: yA + R, rings, sz, items: archT, lim: st.pillars ? out.w : out.w * 1.15 };
      top = yA + R - rb - a * 0.02;
    } else {
      const lines = [];
      let y = yA;
      for (let i = sz.length - 1; i >= 0; i--) { y -= sz[i] * 0.3; lines[i] = y; y -= sz[i] * 0.95; }
      arch = { flat: true, lines, sz, items: archT };
      top = y - a * 0.02;
    }
  }
  let lin = null;
  if (st.lintel === 'navagraha' || st.lintel === 'suits') {
    const n = st.lintel === 'suits' ? 4 : 9, lh = Math.min(out.w * 2 / 9, a * 0.5) * (n === 4 ? 1.3 : 1);
    lin = { y: top - lh - g * 0.3, h: lh, w: lh * n * (n === 4 ? 1.35 : 1), n };
    top = lin.y;
  }
  if (tabT.length) {
    const sz = tabT.map(t => a * 0.16 * tsize(t)), pad = a * 0.07, th = pad * 2 + sz.reduce((m, z) => m + z * 1.22, 0);
    tablet = { y: top - a * 0.1 - th, h: th, pad, sz, items: tabT };
    top = tablet.y;
  }
  const C = crownSpots(listOf(st, 'crown').length, a * 0.56, c, top, o, a);
  return { a, Hd, g, o, out, pw, gap, keystone, lin, crown: C.spots, topMost: C.spots.length ? C.topMost : top, sideMost: Math.max(sideMost, C.side), arch, tablet };
}
/* Up to seven symbols over the door: the first at the centre, the rest fanning out
   along an arc, smaller toward the sides. */
const CROWN_K = [[1], [0.7, 0.7], [0.74, 0.58, 0.58], [0.62, 0.62, 0.5, 0.5], [0.66, 0.54, 0.54, 0.45, 0.45],
  [0.58, 0.58, 0.5, 0.5, 0.42, 0.42], [0.6, 0.52, 0.52, 0.45, 0.45, 0.38, 0.38]];
const CROWN_S = [[0], [-0.5, 0.5], [0, -1, 1], [-0.5, 0.5, -1.5, 1.5], [0, -1, 1, -2, 2],
  [-0.5, 0.5, -1.5, 1.5, -2.5, 2.5], [0, -1, 1, -2, 2, -3, 3]];
function crownSpots(n, cr, c, top, o, a) {
  if (!n) return { spots: [], topMost: top, side: 0 };
  n = Math.min(n, 7);
  const ks = CROWN_K[n - 1].map(k => k * cr), sl = CROWN_S[n - 1];
  const order = sl.map((_, i) => i).sort((i, j) => sl[i] - sl[j]), off = [];
  let acc = 0;
  order.forEach((i, m) => { if (m) acc += (ks[order[m - 1]] + ks[i]) * 1.12; off[i] = acc; });
  const mid = (off[order[0]] + off[order[n - 1]]) / 2, rmax = Math.max(...ks);
  const R = Math.max(o.s - (top - rmax * 1.2), 2.6 * a);
  const arc = i => { const th = (off[i] - mid) / R; return [R * Math.sin(th), R * (1 - Math.cos(th))]; };
  let lift = rmax * 1.2;
  ks.forEach((k, i) => { lift = Math.max(lift, arc(i)[1] + k * 1.15); });
  const cy = top - lift;
  const spots = ks.map((k, i) => { const [dx, dy] = arc(i); return { x: c + dx, y: cy + dy, r: k }; });
  return { spots, topMost: Math.min(...spots.map(p => p.y - p.r * 1.12)), side: Math.max(...spots.map(p => Math.abs(p.x - c) + p.r)) };
}
/* Where the doors meet: with kundalini on, the symbols sit on the chakras, the first
   at the heart; without it they run down the seam. */
const HEART_J = [[3], [4, 2], [3, 5, 1], [4, 2, 5, 1], [3, 4, 2, 5, 1], [4, 2, 5, 1, 6, 0], [3, 4, 2, 5, 1, 6, 0]];
function doorPanels(L) {
  const { o, gy } = L, yt = o.top - 4, v0 = Math.min(0.5, (o.s - yt) / (gy - yt) + 0.03), mid = v0 + (1 - v0) * 0.47;
  return { yt, v0, mid, up: { y: lerp(yt, gy, (v0 + mid) / 2), h: (mid - v0) * (gy - yt) }, lo: { y: lerp(yt, gy, (mid + 0.95) / 2), h: (0.95 - mid) * (gy - yt) } };
}
function heartSpots(n, L, kun, kb, kt, cap) {
  const { o, c, gy, a } = L;
  n = Math.min(n, 7);
  if (!n) return [];
  if (kun) {
    const step = (kb - kt) / 6, r = Math.min(n === 1 ? Math.min(a * 0.42, (kb - kt) * 0.1) : Math.min(a * 0.34, step * 0.44), cap);
    return HEART_J[n - 1].map(j => ({ x: c, y: kb - step * j, r }));
  }
  if (n === 1) return [{ x: c, y: o.cy ?? o.s + (gy - o.s) * 0.36, r: Math.min(a * 0.6, (gy - (o.cy ?? o.s)) * 0.32, cap) }];
  const yTop = o.cy != null ? o.cy - a * 0.55 : o.s - Math.min(a * 0.5, (o.s - o.top) * 0.45), yBot = gy - (gy - o.top) * 0.07;
  const step = (yBot - yTop) / n, r = Math.min(step * 0.42, a * 0.45, cap);
  return Array.from({ length: n }, (_, i) => ({ x: c, y: yTop + step * (i + 0.5), r }));
}
/* On each door: one or two in its panels, more in a column. */
function leafSpots(n, L, side, kun, avoidY) {
  const { o, c, gy } = L, D = doorPanels(L), x = c + side * o.hw * (kun ? 0.63 : 0.56), rmax = o.hw * (kun ? 0.27 : 0.3);
  n = Math.min(n, 7);
  if (!n) return [];
  if (n === 1) {
    const pan = avoidY == null ? D.up : Math.abs(D.up.y - avoidY) >= Math.abs(D.lo.y - avoidY) ? D.up : D.lo;
    return [{ x, y: pan.y, r: Math.min(rmax, pan.h * 0.36) }];
  }
  if (n === 2) return [D.up, D.lo].map(p => ({ x, y: p.y, r: Math.min(rmax, p.h * 0.36) }));
  const y0 = lerp(D.yt, gy, D.v0 + 0.03), y1 = lerp(D.yt, gy, 0.95), step = (y1 - y0) / n, r = Math.min(rmax, step * 0.42);
  return Array.from({ length: n }, (_, i) => ({ x, y: y0 + step * (i + 0.5), r }));
}
function layout(st) {
  const A = T.ASPECTS[st.aspect] || T.ASPECTS.portrait;
  const W = 1000, H = A.h, gy = A.gy, c = W / 2, ratio = T.RATIOS[st.ratio] || PHI;
  let a = 150 * st.size, L = null;
  for (let it = 0; it < 5; it++) {
    L = place(st, c, gy, a, ratio);
    const k = Math.min(1, (gy - 44) / (gy - L.topMost), (W / 2 - 22) / L.sideMost);
    if (k > 0.997) break;
    a *= k * 0.997;
  }
  return Object.assign(L, { W, H, gy, c });
}

/* ---------- scene parts ---------- */
function burst(x, y, r0, r1, n, K, at) {
  let s = '';
  const half = PI / n * 0.5;
  for (let i = 0; i < n; i++) {
    const a = -PI / 2 + i * TAU / n, wavy = isWavy(i, K.p), N = wavy ? 48 : 1, Lp = [], Rp = [];
    for (let j = 0; j <= N; j++) {
      const t = j / N, rr = lerp(r0, r1, t), da = wavy ? half * 0.6 * Math.sin(t * PI * 7) : 0, w = wavy ? half * 0.55 : half * 0.8;
      Lp.push(polar(x, y, rr, a + da - w));
      Rp.push(polar(x, y, rr, a + da + w));
    }
    s += poly(Lp.concat(Rp.reverse()), at);
  }
  return s;
}

/* opt.list: what stands on the pillar, the first on top ('auto' for the sun or moon),
   the rest in medallions down the shaft to the foot. opt.style: 'sunmoon' or 'bj'.
   opt.symK(i) gives the style for each symbol, opt.hit(i, x, y, r) records where it went. */
function pillar(px, pw, yTop, gy, solar, K, serp, opt = {}) {
  const P = K.P, bj = opt.style === 'bj', capH = pw * 0.7, list = opt.list || [], top = list[0], auto = top === 'auto';
  const symK = opt.symK || (() => K), hit = opt.hit || (() => {});
  const col = bj ? (solar ? mix(P.luna, '#ffffff', 0.55) : mix(P.inner, '#000000', 0.35)) : solar ? mix(P.stone, P.sol, 0.32) : mix(P.stone, P.luna, 0.28);
  const shaftTop = yTop + capH, shaftBot = gy - pw * 0.55, topY = yTop - pw * 0.85, rest = list.slice(1);
  let s = `<rect x="${f(px - pw * 0.72)}" y="${f(gy - pw * 0.32)}" width="${f(pw * 1.44)}" height="${f(pw * 0.32)}" ${K.fs(col, 1)}/>` +
    `<rect x="${f(px - pw * 0.6)}" y="${f(gy - pw * 0.55)}" width="${f(pw * 1.2)}" height="${f(pw * 0.23)}" ${K.fs(col, 1)}/>` +
    `<rect x="${f(px - pw / 2)}" y="${f(shaftTop)}" width="${f(pw)}" height="${f(shaftBot - shaftTop)}" ${K.fs(col, 1)}/>`;
  if (bj) {
    /* Boaz and Jachin: black and white, lily-work capitals hung with pomegranates */
    const ink = solar ? mix(P.inner, '#000000', 0.3) : mix(P.luna, '#ffffff', 0.4);
    s += `<path d="M${P2(px - pw * 0.88, yTop + capH * 0.1)}Q${P2(px - pw * 0.78, yTop + capH)} ${P2(px - pw * 0.5, shaftTop)}H${f(px + pw * 0.5)}Q${P2(px + pw * 0.78, yTop + capH)} ${P2(px + pw * 0.88, yTop + capH * 0.1)}Z" ${K.fs(col, 1)}/>`;
    for (let i = 0; i < 5; i++) s += pomSmall(px + (i - 2) * pw * 0.3, yTop + capH * 0.58, pw * 0.1, K, red(K));
    if (auto) [-0.5, 0, 0.5].forEach(a2 => { s += leaf(px, yTop + capH * 0.12, pw * 0.62, -PI / 2 + a2, pw * 0.14, K.fs(mix(P.glow, col, 0.2), 0.6)); });
    if (rest.length < 2) s += word(solar ? 'J' : 'B', px, shaftTop + (shaftBot - shaftTop) * 0.2, pw * 0.56, `fill="none" stroke="${K.art ? P.line : ink}" stroke-width="${f(Math.max(K.lw * 0.8, pw * 0.08))}"`);
  } else if (solar) {
    [-0.25, 0, 0.25].forEach(k => { s += seg(px + k * pw, shaftTop + 6, px + k * pw, shaftBot - 6, K.st(0.6)); });
    s += `<rect x="${f(px - pw * 0.66)}" y="${f(yTop + capH * 0.48)}" width="${f(pw * 1.32)}" height="${f(capH * 0.52)}" ${K.fs(col, 1)}/>` +
      `<rect x="${f(px - pw * 0.82)}" y="${f(yTop)}" width="${f(pw * 1.64)}" height="${f(capH * 0.48)}" ${K.fs(col, 1)}/>`;
    if (auto) { const k0 = symK(0); s += sunSym(px, yTop - pw * 0.82, pw * 0.8, k0, 12); hit(0, px, yTop - pw * 0.82, pw * 0.8); }
  } else {
    for (let y = shaftTop + pw * 0.45; y < shaftBot - pw * 0.2; y += pw * 0.55) {
      s += `<path d="M${P2(px - pw / 2, y)}Q${P2(px, y + pw * 0.22)} ${P2(px + pw / 2, y)}" ${K.st(0.6)}/>`;
    }
    s += `<path d="M${P2(px - pw * 0.5, shaftTop)}C${P2(px - pw * 0.5, yTop + capH * 0.45)} ${P2(px - pw * 0.9, yTop + capH * 0.35)} ${P2(px - pw * 0.9, yTop + capH * 0.12)}H${f(px + pw * 0.9)}C${P2(px + pw * 0.9, yTop + capH * 0.35)} ${P2(px + pw * 0.5, yTop + capH * 0.45)} ${P2(px + pw * 0.5, shaftTop)}Z" ${K.fs(col, 1)}/>` +
      `<rect x="${f(px - pw * 0.8)}" y="${f(yTop - capH * 0.06)}" width="${f(pw * 1.6)}" height="${f(capH * 0.2)}" rx="${f(capH * 0.1)}" ${K.fs(col, 1)}/>`;
    if (auto) {
      const k0 = symK(0);
      s += crescent(px, yTop - pw * 0.78, pw * 0.62, 0, -pw * 0.24, pw * 0.54, k0.fs(k0.P.luna, 1.1)) +
        circ(px, yTop - pw * 0.98, pw * 0.26, k0.fs(mix(k0.P.luna, k0.P.glow, 0.5), 0.8));
      hit(0, px, yTop - pw * 0.82, pw * 0.75);
    }
  }
  if (bj && auto) hit(0, px, yTop + capH * 0.1, pw * 0.6);
  if (rest.length) {
    /* one goes at the foot; more run down the shaft from under the capital */
    const foot = shaftBot - pw * 0.66, y0 = shaftTop + pw * 0.62, n = rest.length;
    const step = n > 1 ? (foot - y0) / (n - 1) : 0, R = n > 1 ? Math.min(pw * 0.5, step * 0.47) : pw * 0.5;
    rest.forEach((id, j) => {
      const y = n > 1 ? y0 + step * j : foot, kk = symK(j + 1);
      s += circ(px, y, R, K.fs(mix(col, P.inner, 0.35), 0.9)) + sym(id, px, y, R * 0.8, kk);
      hit(j + 1, px, y, R);
    });
  }
  if (top && !auto) { s += sym(top, px, topY, pw * 0.8, symK(0)); hit(0, px, topY, pw * 0.8); }
  if (serp) {
    const turns = 3.25, y0 = shaftBot - pw * 0.1, y1 = shaftTop + pw * 0.2, w = pw * 0.12, rad = pw / 2 + w * 0.6, N = 160;
    let run = [];
    const runs = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, ph = TAU * turns * (t - 1);
      if (Math.cos(ph) > -0.05) run.push([px + rad * Math.sin(ph) * (solar ? 1 : -1), lerp(y0, y1, t) + Math.cos(ph) * pw * 0.12]);
      else if (run.length) { runs.push(run); run = []; }
    }
    if (run.length) runs.push(run);
    const scol = solar ? P.sol : P.luna;
    runs.forEach((r, k) => {
      if (r.length < 3) return;
      const last = k === runs.length - 1;
      s += ribbon(r, t => w * (k === 0 ? Math.min(1, 0.2 + t * 1.6) : 1), K.fs(scol, 0.7));
      if (last) s += serpentHead(r[r.length - 1], r[r.length - 3], w, scol, K);
    });
  }
  return s;
}

function kundalini(c, yb, yt, A, w, K) {
  const N = 120, k = 6;
  let s = '';
  [-1, 1].forEach(side => {
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N * 1.1;
      pts.push([c + side * A * Math.sin(PI * k * t), yb - (yb - yt) * t]);
    }
    const solar = (side < 0) === K.sunLeft;
    s += serpent(pts, w, solar ? K.P.sol : K.P.luna, K);
  });
  for (let j = 0; j <= 6; j++) {
    const y = yb - (yb - yt) * j / 6;
    s += j === 6 ? lotusRing(c, y, w * 0.8, w * 3.2, 12, K, K.P.glow, 0, 0.5) + circ(c, y, w * 0.9, K.fs(K.metal, 0.6))
      : circ(c, y, w * 1.25, K.fs(K.metal, 0.7)) + circ(c, y, w * 0.4, K.dot(K.P.line));
  }
  return s;
}

/* The lintel: the nine grahas, or the four suits of the Magician's table. */
const SUITS = ['wands', 'cups', 'swords', 'pentacles'];
function lintelRow(lin, c, K) {
  const x0 = c - lin.w / 2, step = lin.w / lin.n;
  let s = `<rect x="${f(x0 - lin.h * 0.2)}" y="${f(lin.y)}" width="${f(lin.w + lin.h * 0.4)}" height="${f(lin.h)}" ${K.fs(mix(K.P.stone, K.P.line, 0.08), 1.1)}/>`;
  for (let i = 0; i < lin.n; i++) {
    const x = x0 + step * (i + 0.5), y = lin.y + lin.h / 2;
    s += circ(x, y, lin.h * 0.41, K.fs(mix(K.P.stone, K.P.inner, 0.45), 0.8));
    s += lin.n === 4 ? PLAIN[SUITS[i]](x, y, lin.h * 0.36, K) : grahaGlyph(i, x, y, lin.h * 0.27, K);
  }
  return s;
}

function floorGrid(c, yf, H, W, vy, cell, K, dark, light) {
  const rows = 9, ys = [];
  for (let j = 0; j <= rows; j++) ys.push(yf + (H - yf) * (j / rows) ** 1.7);
  const X = (k, y) => c + (k * cell) * (y - vy) / (H - vy);
  const kmax = Math.ceil((W / 2) / cell * (H - vy) / (yf - vy)) + 1;
  let s = K.art ? '' : `<rect x="0" y="${f(yf)}" width="${W}" height="${f(H - yf)}" fill="${light}"/>`;
  for (let j = 0; j < rows; j++) {
    for (let k = -kmax; k < kmax; k++) {
      if ((j + k) % 2 === 0) continue;
      const y0 = ys[j], y1 = ys[j + 1];
      s += poly([[X(k, y0), y0], [X(k + 1, y0), y0], [X(k + 1, y1), y1], [X(k, y1), y1]], K.art ? K.st(0.5) : `fill="${dark}"`);
    }
  }
  return s;
}

function beyondFill(kind, L, K, st, u) {
  const { o, c, gy, a } = L, P = K.P;
  const x0 = c - o.w - 6, w = o.w * 2 + 12, y0 = o.top - 6, h = gy - y0;
  const r = rng(st.seed * 13 + 5);
  const rect = (fill, yy = y0, hh = h) => `<rect x="${f(x0)}" y="${f(yy)}" width="${f(w)}" height="${f(hh)}" fill="${fill}"/>`;
  const starsIn = (n, yMax) => {
    let s = '';
    for (let i = 0; i < n; i++) {
      const x = x0 + r() * w, y = y0 + r() * (yMax - y0), m = r() ** 4;
      s += m > 0.5 ? sparkle(x, y, 3 + m * 6, K) : circ(x, y, 0.7 + m * 2.4, K.dot(P.star) + opa(0.5 + m * 0.5));
    }
    return s;
  };
  if (kind === 'void') return rect(K.art ? K.paper : '#000000');
  if (kind === 'image') {
    const im = T.IMGS && T.IMGS[st.beyondImg];
    if (im) return rect(K.art ? K.paper : P.inner) + `<image href="${imgHref(im)}" x="${f(x0)}" y="${f(y0)}" width="${f(w)}" height="${f(h)}" preserveAspectRatio="xMidYMid slice"/>`;
    kind = 'stars';
  }
  if (kind === 'veil') {
    const yv = gy - h * 0.17, cloth = mix(P.stone, P.sol, 0.22), N = 9;
    let s = rect(K.art ? K.paper : mix(P.inner, P.luna, 0.28), yv - 12, gy - yv + 12);
    for (let k = 1; k < 5; k++) {
      const yy = yv + (gy - yv) * k / 5;
      let d = `M${P2(x0, yy)}`;
      for (let i = 0; i < 12; i++) d += `q${f(w / 24)} ${f(-4)} ${f(w / 12)} 0`;
      s += `<path d="${d}" ${K.st(0.6, P.luna)} opacity=".7"/>`;
    }
    let hem = `M${P2(x0, y0)}H${f(x0 + w)}V${f(yv)}`;
    for (let i = 0; i < N; i++) hem += `Q${P2(x0 + w - (i + 0.5) * w / N, yv + 14)} ${P2(x0 + w - (i + 1) * w / N, yv)}`;
    s += `<path d="${hem}Z" ${K.fs(cloth, 1)}/>`;
    for (let i = 1; i < 8; i++) s += seg(x0 + w * i / 8, y0, x0 + w * i / 8, yv, K.st(0.4)) + '';
    const step = a * 0.3;
    for (let j = 0, yy = y0 + step * 0.8; yy < yv - step * 0.3; j++, yy += step) {
      for (let xx = x0 + (j % 2 ? step / 2 : 0); xx < x0 + w; xx += step) {
        s += (Math.round((xx - x0) / step) + j) % 2 ? pomSmall(xx, yy, a * 0.045, K, red(K))
          : [-0.6, 0, 0.6].map(t => leaf(xx, yy + a * 0.05, a * 0.11, -PI / 2 + t, a * 0.025, K.fs(green(K), 0.35))).join('');
      }
    }
    return s;
  }
  if (kind === 'light') return rect(K.art ? K.paper : `url(#${u}lt)`) + sparkle(c, gy - (gy - o.top) * 0.42, a * 0.18, K);
  if (kind === 'infinite') {
    const vx = c, vy = gy - (gy - o.top) * 0.45;
    let s = rect(K.art ? K.paper : P.inner);
    for (let k = 1; k <= 9; k++) {
      const sc = 0.8 ** k, fill = K.art ? 'none' : (k % 2 ? mix(P.inner, P.stone, 0.5 * (1 - k / 11)) : P.inner);
      s += `<path d="${o.d}" transform="translate(${P2(vx * (1 - sc), vy * (1 - sc))}) scale(${sc.toFixed(4)})" fill="${fill}" stroke="${P.line}" stroke-width="${(K.lw * 0.9 / sc).toFixed(2)}"${opa(1 - k * 0.07)}/>`;
    }
    return s + circ(vx, vy, a * 0.05, K.dot(P.glow));
  }
  if (kind === 'river') {
    const yH = y0 + h * 0.56, lunar = st.polarity >= 0.5;
    const lx = c + o.w * 0.32, ly = yH - h * 0.17, lr = a * 0.11;
    let s = rect(K.art ? K.paper : `url(#${u}rs)`);
    s += starsIn(26, yH - h * 0.05);
    s += lunar ? circ(lx, ly, lr * 1.7, `fill="${P.luna}" opacity=".18"`) + phaseMoon(lx, ly, lr, 0.5, K) : sunSym(lx, ly, lr * 1.6, K, 12);
    const pk = [c - o.w * 0.08, yH - h * 0.12];
    s += poly([[x0, yH], [c - o.w * 0.75, yH - h * 0.035], pk, [c + o.w * 0.45, yH - h * 0.05], [x0 + w, yH - h * 0.01], [x0 + w, yH]], K.fs(mix(P.inner, P.stone, 0.6), 0.6));
    s += poly([[pk[0] - h * 0.035, pk[1] + h * 0.03], pk, [pk[0] + h * 0.03, pk[1] + h * 0.025]], K.art ? K.st(0.5) : `fill="${P.luna}" opacity=".7"`);
    s += K.art ? seg(x0, yH, x0 + w, yH, K.st(0.6)) : rect(mix(P.inner, P.stone, 0.35), yH, gy - yH);
    const N = 60, Lp = [], Rp = [], vx = c - o.w * 0.1;
    for (let i = 0; i <= N; i++) {
      const t = i / N, yy = yH + (gy - yH) * (1 - t) ** 2;
      const xx = lerp(c, vx, t) + o.w * 0.5 * (1 - t) ** 1.2 * Math.sin(t * PI * 3 + 0.4), ww = o.w * 0.95 * (1 - t) ** 2 + 1.2;
      Lp.push([xx - ww, yy]);
      Rp.push([xx + ww, yy]);
    }
    const rv = pathD(Lp.concat(Rp.reverse()));
    s += `<path d="${rv}" ${K.art ? K.st(0.8) : `fill="${mix(P.glow, P.luna, 0.45)}" fill-opacity=".85" stroke="${P.line}" stroke-opacity=".5" stroke-width="${f(K.lw * 0.6)}"`}/>`;
    s += `<clipPath id="${u}rv"><path d="${rv}"/></clipPath><g clip-path="url(#${u}rv)">`;
    for (let k = 0; k < 12; k++) {
      const yy = yH + (gy - yH) * (k / 12) ** 1.5 + 2, hl = 3 + k * k * 0.6;
      s += seg(lx - hl, yy, lx + hl, yy, K.st(0.9, lunar ? P.glow : P.sol) + ' opacity=".7"');
    }
    return s + '</g>';
  }
  return (K.art ? rect(K.paper) : rect(P.inner) + `<ellipse cx="${f(c)}" cy="${f(gy)}" rx="${f(o.w * 1.3)}" ry="${f(h * 0.5)}" fill="url(#${u}hz)"/>`) + starsIn(70, gy);
}

function leavesPart(st, L, K, u, overlay) {
  const { o, c, gy, a } = L, P = K.P, hw = o.hw;
  const th = st.open * 1.35, cw = Math.cos(th), sn = Math.sin(th);
  const yt = o.top - 4, dl = (gy - yt) * 0.07 * sn, ym = (yt + gy) / 2, sy = 1 - 1.5 * dl / (gy - yt);
  const v0 = Math.min(0.5, (o.s - yt) / (gy - yt) + 0.03);
  let s = '';
  [-1, 1].forEach(side => {
    const xh = c + side * hw, xf = xh - side * hw * cw;
    const M = (uu, v) => [lerp(xh, xf, uu), lerp(yt + dl * uu, gy - dl * 0.5 * uu, v)];
    const quad = (u0, u1, va, vb) => [M(u0, va), M(u1, va), M(u1, vb), M(u0, vb)];
    const fill = mix(P.leaf, '#000000', 0.4 * sn);
    s += poly(quad(0, 1, 0, 1), K.fs(fill, 1));
    if (st.leaves === 'plain') s += poly(quad(0.07, 0.93, 0.02, 0.97), K.st(0.6));
    if (st.leaves === 'panels') {
      const mid = v0 + (1 - v0) * 0.47;
      s += poly(quad(0.14, 0.86, v0 + 0.02, mid - 0.02), K.st(0.7)) + poly(quad(0.14, 0.86, mid + 0.03, 0.95), K.st(0.7));
      s += poly(quad(0.2, 0.8, v0 + 0.045, mid - 0.045), K.st(0.4)) + poly(quad(0.2, 0.8, mid + 0.055, 0.925), K.st(0.4));
    }
    if (st.leaves === 'studs') {
      for (let v = v0 + 0.04; v < 0.97; v += 0.075) {
        [0.2, 0.5, 0.8].forEach(uu => { const [x, y] = M(uu, v); s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(a * 0.024 * cw + 0.5)}" ry="${f(a * 0.024)}" ${K.fs(K.metal, 0.5)}/>`; });
      }
    }
    if (overlay) {
      const e = xh * (1 - cw), fy = ym * (1 - sy) + 0.2 * dl;
      s += `<g transform="matrix(${cw.toFixed(4)} 0 0 ${sy.toFixed(4)} ${f(e)} ${f(fy)})"><g clip-path="url(#${u}${side < 0 ? 'hl' : 'hr'})">${overlay}</g></g>`;
    }
  });
  return s;
}

/* Rings behind the door, one inside the next. */
const ALCH_RING = ['fire', 'water', 'air', 'earth', 'sulfur', 'mercury', 'salt', 'gold', 'copper', 'iron', 'tin', 'lead'];
function ringsPart(list, L, K) {
  const { o, c, gy, W } = L, cy = (o.top + gy) / 2, R0 = Math.min(W * 0.48, cy - 24), P = K.P;
  let s = '';
  list.slice(0, 3).forEach((kind, j) => {
    const R1 = R0 - j * 46, R2 = R1 - 34, Rm = (R1 + R2) / 2;
    if (R2 < 60) return;
    const N = { rashi: 12, nakshatra: 27, planets: 7, arcana: 22, alchemy: 12, chakras: 7, degrees: 36 }[kind] || 12;
    /* the zodiac starts at the left, the eastern horizon of a chart, and runs anticlockwise */
    const ang = i => (kind === 'rashi' ? PI - i * TAU / N : -PI / 2 + i * TAU / N);
    s += circ(c, cy, R1, K.st(0.8)) + circ(c, cy, R2, K.st(0.8));
    if (kind === 'degrees') {
      let d = '';
      for (let i = 0; i < 360; i++) {
        const a = -PI / 2 + i * TAU / 360, len = i % 10 === 0 ? 16 : i % 5 === 0 ? 10 : 5, [x1, y1] = polar(c, cy, R2, a), [x2, y2] = polar(c, cy, R2 + len, a);
        d += `M${P2(x1, y1)}L${P2(x2, y2)}`;
      }
      s += `<path d="${d}" ${K.st(0.35)}/>` + circ(c, cy, R1 - 6, K.st(0.4));
      for (let i = 0; i < 4; i++) { const [x, y] = polar(c, cy, R1 - 8, -PI / 2 + i * PI / 2); s += `<path d="${starPath(x, y, 5, 4, 1)}" ${K.fs(K.metal, 0.3)}/>`; }
      return;
    }
    s += circ(c, cy, R2 - 10, K.st(0.4));
    for (let i = 0; i < N; i++) {
      const a0 = ang(i), am = kind === 'rashi' ? a0 - PI / N : a0 + PI / N, [x1, y1] = polar(c, cy, R2, a0), [x2, y2] = polar(c, cy, R1, a0), [mx, my] = polar(c, cy, Rm, am);
      s += seg(x1, y1, x2, y2, K.st(0.7));
      switch (kind) {
        case 'rashi': s += uglyph(ZOD[ZOD_ORDER[i]], mx, my, 14, 1.6, K, signCol(ZOD_ORDER[i], K)); break;
        case 'nakshatra': s += sparkle(mx, my, 8, K); break;
        case 'planets': s += uglyph(PLANETS[i].d, mx, my, 15, 1.6, K, i === 1 ? P.luna : i ? K.metal : P.sol, PLANETS[i].s); break;
        case 'arcana': s += word(T.ROMAN ? T.ROMAN[i] : String(i), mx, my, 10, ks(K, 1.4, K.metal)); break;
        case 'alchemy': {
          const k = ALCH_RING[i];
          s += ELEMENT_COL[k] ? glyph(elementD(mx, my, 9, k), 1.4, K, ELEMENT_COL[k](K)) : glyph(ALCH[k](mx, my, 15), 1.4, K);
          break;
        }
        case 'chakras': {
          const col = T.CHAKRAS ? T.CHAKRAS[i].col : K.metal;
          s += lotusRing(mx, my, 5, 13, 8, K, col, 0, 0.3) + circ(mx, my, 5.5, K.fs(col, 0.4));
          break;
        }
        default: break;
      }
    }
  });
  return s ? `<g opacity=".8">${s}</g>` : '';
}

/* Rays from behind the door, in one of several styles. */
function raysPart(st, L, K, art) {
  const { o, out, c, a, W, H } = L, n = st.rays, style = st.rayStyle || 'auto';
  const ry = KEYED.has(st.arch) ? (out.top + o.s) / 2 : (o.cy ?? o.s), far = Math.hypot(W, H), near = a * 0.5;
  const RK = K.colorless ? K : tintK(K, st.colors && st.colors.rays), fill = art ? RK.st(0.45) : `fill="${RK.metal}"`;
  const reach = Math.max(out.w * 2.3, a * 3.6), half = PI / n * 0.5;
  const g = (body, op) => `<g${art ? '' : ` opacity="${op}"`}>${body}</g>`;
  let s = '';
  switch (style) {
    case 'straight': case 'wavy': return g(burst(c, ry, near, far, n, Object.assign({}, RK, { p: style === 'wavy' ? 1 : 0 }), fill), 0.22);
    case 'sunburst':
      for (let i = 0; i < n; i++) {
        const an = -PI / 2 + i * TAU / n, w = PI / n;
        s += poly([[c, ry], polar(c, ry, far, an - w / 2), polar(c, ry, far, an + w / 2)], art ? RK.st(0.4) : `fill="${i % 2 ? RK.P.luna : RK.metal}"`);
      }
      return g(s, 0.16);
    case 'dagger':
      for (let i = 0; i < n; i++) {
        const an = -PI / 2 + i * TAU / n, L1 = i % 2 ? reach * 0.68 : reach, w = half * (i % 2 ? 1.1 : 1.6);
        s += poly([polar(c, ry, near, an - w), polar(c, ry, L1, an), polar(c, ry, near, an + w)], fill);
      }
      return g(s, 0.4);
    case 'flame':
      for (let i = 0; i < n; i++) {
        const an = -PI / 2 + i * TAU / n, L1 = reach * (i % 2 ? 0.8 : 1), N = 30, Lp = [], Rp = [];
        for (let j = 0; j <= N; j++) {
          const t = j / N, rr = lerp(near, L1, t), w = half * 0.95 * (1 - t) ** 0.9 * (1 + 0.35 * Math.sin(t * PI)), da = half * 0.7 * Math.sin(t * PI * 1.6) * t;
          Lp.push(polar(c, ry, rr, an + da - w));
          Rp.push(polar(c, ry, rr, an + da + w));
        }
        s += poly(Lp.concat(Rp.reverse()), art ? RK.st(0.45) : `fill="${i % 2 ? mix(RK.metal, '#e4572e', 0.45) : RK.metal}"`);
      }
      return g(s, 0.34);
    case 'twin':
      for (let i = 0; i < n; i++) {
        const an = -PI / 2 + i * TAU / n;
        [-0.3, 0.3].forEach(k => { const [x1, y1] = polar(c, ry, near, an + half * k), [x2, y2] = polar(c, ry, far, an + half * k * 0.5); s += seg(x1, y1, x2, y2, RK.st(0.7, RK.metal)); });
      }
      return g(s, 0.45);
    case 'dotted':
      for (let i = 0; i < n; i++) {
        const an = -PI / 2 + i * TAU / n;
        for (let r = near * 1.2, k = 0; r < far && k < 40; r *= 1.16, k++) { const [x, y] = polar(c, ry, r, an); s += circ(x, y, 1.2 + r * 0.012, art ? RK.st(0.4) : `fill="${RK.metal}"`); }
      }
      return g(s, 0.5);
    case 'starry':
      for (let i = 0; i < n; i++) {
        const an = -PI / 2 + i * TAU / n, L1 = reach * (i % 2 ? 0.78 : 1), [x1, y1] = polar(c, ry, near, an), [x2, y2] = polar(c, ry, L1, an), z = i % 2 ? 6 : 9;
        s += seg(x1, y1, x2, y2, RK.st(0.5, RK.metal)) +
          `<path d="M${P2(x2, y2 - z)}Q${P2(x2, y2)} ${P2(x2 + z, y2)}Q${P2(x2, y2)} ${P2(x2, y2 + z)}Q${P2(x2, y2)} ${P2(x2 - z, y2)}Q${P2(x2, y2)} ${P2(x2, y2 - z)}Z" ${art ? RK.st(0.4) : `fill="${RK.metal}"`}/>`;
      }
      return g(s, 0.6);
    default: return g(burst(c, ry, near, far, n, RK, fill), 0.22);
  }
}

function guidesPart(st, L, P) {
  const G = st.guides || {}, { W, H, gy, c, a, o, out } = L, col = P.guide;
  const at = (w = 1, dash = '') => `fill="none" stroke="${col}" stroke-width="${f(1.7 * w)}"${dash ? ` stroke-dasharray="${dash}"` : ''}`;
  let s = `<g opacity="${st.guideAlpha}">`;
  if (G.thirds) {
    s += seg(W / 3, 0, W / 3, H, at(0.8)) + seg(2 * W / 3, 0, 2 * W / 3, H, at(0.8)) + seg(0, H / 3, W, H / 3, at(0.8)) +
      seg(0, 2 * H / 3, W, 2 * H / 3, at(0.8)) + seg(0, 0, W, H, at(0.6, '4 6')) + seg(W, 0, 0, H, at(0.6, '4 6'));
  }
  if (G.lattice) {
    const R = Math.max(42, a / 2), dy = R * R3 / 2, j0 = -Math.ceil(o.s / dy) - 1, j1 = Math.ceil((H - o.s) / dy) + 1;
    let d = '';
    for (let j = j0; j <= j1; j++) {
      const y = o.s + j * dy, off = (j & 1) ? R / 2 : 0;
      for (let k = -Math.ceil(W / 2 / R) - 1; k <= Math.ceil(W / 2 / R) + 1; k++) {
        const x = c + k * R + off;
        d += `M${P2(x - R, y)}a${f(R)} ${f(R)} 0 1 0 ${f(2 * R)} 0a${f(R)} ${f(R)} 0 1 0 ${f(-2 * R)} 0`;
      }
    }
    s += `<path d="${d}" ${at(0.55)} opacity=".7"/>`;
  }
  if (G.golden) {
    let x = c - a, y = gy - 2 * a * PHI, w = 2 * a, h = 2 * a * PHI;
    let d = `M${P2(x, y)}h${f(w)}v${f(h)}h${f(-w)}Z`, arc = `M${P2(x, y + h)}`;
    for (let i = 0; i < 10; i++) {
      const m = i % 4;
      if (m === 0) { const q = w, sy = y + h - q; d += `M${P2(x, sy)}h${f(q)}`; arc += `A${f(q)} ${f(q)} 0 0 0 ${P2(x + q, sy)}`; h -= q; }
      else if (m === 1) { const q = h, sx = x + w - q; d += `M${P2(sx, y)}v${f(q)}`; arc += `A${f(q)} ${f(q)} 0 0 0 ${P2(sx, y)}`; w -= q; }
      else if (m === 2) { const q = w; d += `M${P2(x, y + q)}h${f(q)}`; arc += `A${f(q)} ${f(q)} 0 0 0 ${P2(x, y + q)}`; y += q; h -= q; }
      else { const q = h; d += `M${P2(x + q, y)}v${f(q)}`; arc += `A${f(q)} ${f(q)} 0 0 0 ${P2(x + q, y + q)}`; x += q; w -= q; }
    }
    s += `<path d="${d}" ${at(0.8)}/><path d="${arc}" ${at(1.4)}/>`;
  }
  if (G.vesica) {
    const ys = o.s;
    s += circ(c - a, ys, 2 * a, at(0.8, '10 6')) + circ(c + a, ys, 2 * a, at(0.8, '10 6')) + circ(c, ys, a, at(0.8, '3 5')) +
      `<path d="M${P2(c - a, ys)}L${P2(c, ys - a * R3)}L${P2(c + a, ys)}Z" ${at(0.9)}/>` + circ(c - a, ys, 4, `fill="${col}"`) + circ(c + a, ys, 4, `fill="${col}"`);
  }
  if (G.axis) {
    s += seg(c, 0, c, H, at(1, '12 8')) + seg(0, gy, W, gy, at(1)) + seg(c - out.w - 60, o.s, c + out.w + 60, o.s, at(0.9, '6 6')) +
      seg(c - out.w - 40, o.top, c + out.w + 40, o.top, at(0.7, '3 6')) + circ(c, (o.top + gy) / 2, 6, at(1));
  }
  return s + '</g>';
}

/* ---------- text on the door ----------
   Letters become outlines (opentype.js) whenever the font covers them, so
   text exports as real shapes. Scripts the browser must shape itself, such
   as Devanagari, fall back to SVG text in the same font. */
const texts = st => (st.texts || []).filter(t => t && typeof t.text === 'string' && t.text.trim());
const tsize = t => clamp(+t.size || 1, 0.4, 2);
const xmlEsc = str => str.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const OUTLINE_OK = cp => cp < 0x590 || (cp >= 0x1D00 && cp <= 0x1EFF) || (cp >= 0x2000 && cp <= 0x2BFF) || (cp >= 0xFB00 && cp <= 0xFB06);
const COMPLEX = /[\u0590-\u08FF\u0900-\u0DFF\u0E00-\u109F]/;
const GOPT = { hinting: false, drawSVG: false, drawLayers: false };
function fontRec(id) {
  const F = T.Fonts;
  if (!F) return null;
  return F.get(id) || (F.known(id) && !F.failed(id) ? null : F.get('cinzel'));
}
function canOutline(F, str) {
  if (!F || !F.font) return false;
  for (const ch of str) {
    if (/\s/.test(ch)) continue;
    if (!OUTLINE_OK(ch.codePointAt(0)) || !F.font.hasChar(ch)) return false;
  }
  return true;
}
const familyOf = F => `'${F.family}','thr-tiro',serif`;
let mctx = null;
function measure(str, family, size, ls) {
  if (!mctx) mctx = document.createElement('canvas').getContext('2d');
  mctx.font = `${size}px ${family}`;
  return mctx.measureText(str).width + ls * size * Math.max(0, Array.from(str).length - 1);
}
/* A line of text at one size: glyph outlines, or browser text as the fallback. */
function runOf(t, F, size) {
  const str = t.text.replace(/\s+/g, ' ').trim(), ls = clamp(t.spacing ?? 0.1, 0, 1);
  if (canOutline(F, str)) {
    const gl = [], font = F.font;
    const end = font.forEachGlyph(str, 0, 0, size, { kerning: true, letterSpacing: ls }, (g, gx) => {
      gl.push({ g, x: gx, adv: (g.advanceWidth || 0) * size / font.unitsPerEm });
    });
    return { mode: 'path', str, size, ls, gl, font, w: gl.length ? end - ls * size : 0 };
  }
  /* Indic letters look small beside Latin capitals at the same size */
  const cx = COMPLEX.test(str), lsx = cx ? 0 : ls, family = familyOf(F), z = cx ? size * 1.2 : size;
  return { mode: 'text', str, size: z, ls: lsx, family, w: measure(str, family, z, lsx) };
}
function fitRun(t, size, maxW) {
  const F = fontRec(t.font);
  if (!F) return null;
  const run = runOf(t, F, size);
  return run.w > maxW && run.w > 0 ? runOf(t, F, size * maxW / run.w) : run;
}
function cmdsD(cmds, tf) {
  let d = '';
  for (const c of cmds) {
    if (c.type === 'Z') { d += 'Z'; continue; }
    const p = tf(c.x, c.y);
    if (c.type === 'M' || c.type === 'L') d += c.type + P2(p[0], p[1]);
    else if (c.type === 'Q') { const q = tf(c.x1, c.y1); d += 'Q' + P2(q[0], q[1]) + ' ' + P2(p[0], p[1]); }
    else if (c.type === 'C') { const q = tf(c.x1, c.y1), r2 = tf(c.x2, c.y2); d += 'C' + P2(q[0], q[1]) + ' ' + P2(r2[0], r2[1]) + ' ' + P2(p[0], p[1]); }
  }
  return d;
}
function textPaint(style, K, size) {
  const P = K.P, edge = Math.max(0.5, Math.min(K.lw * 0.8, size * 0.05));
  if (style === 'ink') return `fill="${P.line}"`;
  if (style === 'outline' || K.art) return `fill="${K.art ? K.paper : 'none'}" stroke="${P.line}" stroke-width="${f(edge)}"`;
  return `fill="${K.metal}" stroke="${P.line}" stroke-width="${f(edge * 2)}" paint-order="stroke"`;
}
/* Draw a run centred on cx with its baseline at y. */
function drawRun(run, cx, y, K, style) {
  if (!run || !run.str) return '';
  const paint = textPaint(style, K, run.size);
  if (run.mode === 'path') {
    const x0 = cx - run.w / 2;
    let d = '';
    run.gl.forEach(({ g, x }) => { d += cmdsD(g.getPath(0, 0, run.size, GOPT, run.font).commands, (u, v) => [x0 + x + u, y + v]); });
    return d ? `<path d="${d}" ${paint}/>` : '';
  }
  return `<text x="${f(cx + run.ls * run.size / 2)}" y="${f(y)}" text-anchor="middle" font-family="${run.family}" font-size="${f(run.size)}"${run.ls ? ` letter-spacing="${f(run.ls * run.size)}"` : ''} ${paint}>${xmlEsc(run.str)}</text>`;
}
/* Text centred at the top of a circle, reading clockwise, letters upright to the curve. */
const ARC_SPAN = 1.2;
function arcText(t, size, cx, cy, R, K, id, lim) {
  const span = Math.min(ARC_SPAN, Math.asin(Math.min(1, lim / R))), run = fitRun(t, size, R * 2 * span);
  if (!run || !run.str) return '';
  const paint = textPaint(t.style, K, run.size);
  if (run.mode === 'path') {
    let d = '';
    const half = run.w / 2;
    run.gl.forEach(({ g, x, adv }) => {
      const phi = -PI / 2 + (x + adv / 2 - half) / R, rot = phi + PI / 2, cs = Math.cos(rot), sn = Math.sin(rot);
      const px = cx + R * Math.cos(phi), py = cy + R * Math.sin(phi);
      d += cmdsD(g.getPath(0, 0, run.size, GOPT, run.font).commands, (u, v) => { const uu = u - adv / 2; return [px + uu * cs - v * sn, py + uu * sn + v * cs]; });
    });
    return d ? `<path d="${d}" ${paint}/>` : '';
  }
  const p0 = polar(cx, cy, R, -PI / 2 - span - 0.4), p1 = polar(cx, cy, R, -PI / 2 + span + 0.4);
  return `<path id="${id}" d="M${P2(p0[0], p0[1])}A${f(R)} ${f(R)} 0 0 1 ${P2(p1[0], p1[1])}" fill="none"/>` +
    `<text font-family="${run.family}" font-size="${f(run.size)}"${run.ls ? ` letter-spacing="${f(run.ls * run.size)}"` : ''} ${paint}><textPath href="#${id}" startOffset="50%" text-anchor="middle">${xmlEsc(run.str)}</textPath></text>`;
}
/* A Roman tablet with dovetail handles (tabula ansata) to carry an inscription. */
function plate(cx, y, w, h, K) {
  const x0 = cx - w / 2, x1 = cx + w / 2, e = h * 0.42, at = K.fs(mix(K.P.stone, K.P.line, 0.1), 1);
  return poly([[x0, y + h * 0.18], [x0 - e, y + h / 2], [x0, y + h * 0.82]], at) + poly([[x1, y + h * 0.18], [x1 + e, y + h / 2], [x1, y + h * 0.82]], at) +
    `<rect x="${f(x0)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" ${at}/>` +
    `<rect x="${f(x0 + 4)}" y="${f(y + 4)}" width="${f(w - 8)}" height="${f(h - 8)}" ${K.st(0.5)}/>`;
}
/* Lines of text on a tablet whose top is at y. */
function plateText(items, sz, pad, cx, y, h, maxW, K) {
  const runs = items.map((t, i) => fitRun(t, sz[i], maxW));
  const w = Math.max(a0w(runs), sz[0] * 2) + pad * 3;
  let s = plate(cx, y, w, h, K), yy = y + pad;
  runs.forEach((run, i) => { yy += sz[i] * 0.9; s += drawRun(run, cx, yy, K, items[i].style); yy += sz[i] * 0.32; });
  return s;
}
const a0w = runs => runs.reduce((m, r) => Math.max(m, r ? r.w : 0), 0);
function pillarParts(str) {
  if (str.includes('/')) { const i = str.indexOf('/'); return [str.slice(0, i).trim(), str.slice(i + 1).trim()]; }
  const w = str.trim().split(/\s+/);
  if (w.length > 1) { const h = Math.ceil(w.length / 2); return [w.slice(0, h).join(' '), w.slice(h).join(' ')]; }
  return [str.trim(), str.trim()];
}
const graphemes = str => (typeof Intl !== 'undefined' && Intl.Segmenter
  ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(str), x => x.segment) : Array.from(str));
/* Letters stacked one under another, centred between y0 and y1. */
function columnText(t, part, size0, px, y0, y1, K) {
  const F = fontRec(t.font);
  if (!F || !part) return '';
  const ch = graphemes(part), lead = 1.08 + clamp(t.spacing ?? 0.1, 0, 1);
  let size = size0;
  if (ch.length * size * lead > y1 - y0) size = (y1 - y0) / (ch.length * lead);
  const step = size * lead, ys = (y0 + y1) / 2 - ch.length * step / 2 + size * 0.86;
  let s = '';
  ch.forEach((c, i) => { if (c.trim()) s += drawRun(runOf({ text: c, spacing: 0 }, F, size), px, ys + i * step, K, t.style); });
  return s;
}
/* Which fonts the design's text needs: all to load, and those drawn as browser
   text (whose files must be inlined in exported pictures). */
T.textNeeds = st => {
  const load = new Set(), browser = new Set();
  texts(st).forEach(t => {
    const id = T.Fonts && T.Fonts.known(t.font) ? t.font : 'cinzel', F = T.Fonts && T.Fonts.get(id);
    load.add(id);
    const str = t.text.replace(/\s+/g, ' ').trim();
    if (/[^\u0000-\u058F\u1D00-\u1EFF\u2000-\u2BFF\uFB00-\uFB06]/.test(str)) load.add('tiro');
    if (F && !canOutline(F, str)) { browser.add(id); browser.add('tiro'); }
  });
  return { load: [...load], browser: [...browser] };
};

/* ---------- the whole scene ---------- */
let uid = 0;
function palette(id) { return T.PALETTES.find(p => p.id === id) || T.PALETTES[0]; }
/* The design's palette with any colours the user changed. */
const HEX = /^#[0-9a-f]{6}$/i;
function paletteOf(st) {
  const P = Object.assign({}, palette(st.palette)), cu = st.custom || {};
  const hex = k => { const v = T.tintHex ? T.tintHex(cu[k]) : cu[k]; return v && HEX.test(v) ? v : null; };
  if (hex('sky')) { P.skySol = hex('sky'); P.skyLuna = mix(hex('sky'), '#000000', P.art ? 0 : 0.55); }
  ['stone', 'leaf', 'sol', 'luna', 'line'].forEach(k => { if (hex(k)) P[k] = hex(k); });
  if (hex('sol') || hex('luna')) P.glow = mix(P.sol, '#ffffff', 0.7);
  return P;
}
/* Every place's list, as the renderer reads it. */
const listOf = (st, k) => (Array.isArray(st[k]) ? st[k] : []).filter(Boolean).slice(0, 7);

T.render = (st, opt = {}) => {
  EMBED = !!opt.embed;
  const L = layout(st), P = paletteOf(st), art = !!(st.art || P.art);
  const sky = P.art ? P.skySol : mix(P.skySol, P.skyLuna, st.polarity);
  const K = makeK(P, { art, lw: 2.3 * st.weight, p: st.polarity, n: st.points, sunLeft: st.sunLeft, paper: sky });
  const { W, H, gy, c, a, Hd, g, o, out } = L, nF = st.frames, u = 't' + (++uid);
  const tx = texts(st);
  /* each placed symbol may have its own colour; hits records where it went (for touch) */
  const tintOf = (k, i) => (opt.noTint ? null : (st.tints && st.tints[k] && st.tints[k][i]) || st.symTint);
  const symK = (k, i) => tintK(K, tintOf(k, i));
  const hits = opt.hits || null, hit = (k, i, x, y, r, sq = 1) => { if (hits) hits.push({ k, i, x, y, r, sq }); };
  const half = (side) => `<rect x="${side < 0 ? -10 : c}" y="-10" width="${f(c + 10)}" height="${H + 20}"/>`;
  let defs = `<clipPath id="${u}op"><path d="${o.d}"/></clipPath><clipPath id="${u}gr"><rect x="-10" y="-10" width="${W + 20}" height="${f(gy + 10)}"/></clipPath>` +
    `<clipPath id="${u}hl">${half(-1)}</clipPath><clipPath id="${u}hr">${half(1)}</clipPath>` +
    `<linearGradient id="${u}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.glow}" stop-opacity="0"/><stop offset="1" stop-color="${mix(P.glow, P.sol, 0.5)}" stop-opacity="${(0.3 - 0.22 * st.polarity).toFixed(2)}"/></linearGradient>` +
    `<radialGradient id="${u}lt"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="${P.glow}"/><stop offset="1" stop-color="${mix(P.glow, K.metal, 0.55)}"/></radialGradient>` +
    `<radialGradient id="${u}hz"><stop offset="0" stop-color="${P.glow}" stop-opacity=".35"/><stop offset="1" stop-color="${P.glow}" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="${u}rs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.inner}"/><stop offset="1" stop-color="${mix(P.inner, st.polarity < 0.5 ? P.sol : P.glow, 0.4)}"/></linearGradient>`;

  let s = `<rect width="${W}" height="${H}" fill="${sky}"/>`;
  if (!art) s += `<rect width="${W}" height="${f(gy)}" fill="url(#${u}sk)"/>`;
  /* a picture of your own for the sky, laid over the colour (not in line art) */
  const skyIm = !art && st.skyImg && T.IMGS && T.IMGS[st.skyImg];
  if (skyIm) s += `<image href="${imgHref(skyIm)}" x="0" y="0" width="${W}" height="${f(gy)}" preserveAspectRatio="xMidYMid slice" opacity="${f(st.skyImgAlpha == null ? 0.85 : st.skyImgAlpha)}"/>`;

  /* Milky Way: the river of the sky */
  if (st.milky) {
    const r = rng(st.seed * 17 + 9), B = t => {
      const p0 = [-60, H * 0.07], p1 = [W * 0.35, H * 0.2], p2 = [W * 0.62, H * 0.0], p3 = [W + 60, H * 0.3], m = 1 - t;
      return [0, 1].map(k => m * m * m * p0[k] + 3 * m * m * t * p1[k] + 3 * m * t * t * p2[k] + t * t * t * p3[k]);
    };
    const pts = Array.from({ length: 61 }, (_, i) => B(i / 60)), d = pathD(pts, false);
    if (!art) {
      s += `<path d="${d}" fill="none" stroke="${P.star}" stroke-opacity=".06" stroke-width="190"/><path d="${d}" fill="none" stroke="${P.star}" stroke-opacity=".08" stroke-width="80"/>` +
        `<path d="${d}" fill="none" stroke="${sky}" stroke-opacity=".5" stroke-width="14" transform="translate(0 14)"/>`;
    }
    for (let i = 0; i < 340; i++) {
      const t = r(), p = B(t), q = B(Math.min(1, t + 0.01)), nx = -(q[1] - p[1]), ny = q[0] - p[0], m = Math.hypot(nx, ny) || 1;
      const gz = Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(TAU * r()) * 42;
      s += circ(p[0] + nx / m * gz, p[1] + ny / m * gz, 0.5 + r() * 1.3, K.dot(P.star) + opa(0.35 + r() * 0.5));
    }
  }

  /* stars and constellations */
  const rs = rng(st.seed * 31 + 1), n = Math.round(st.stars * 260), big = [];
  for (let i = 0; i < 260; i++) {
    const x = rs() * W, y = rs() * (gy - 8), m = rs() ** 5, q = rs();
    if (i >= n) continue;
    const r = 0.7 + m * 3.4;
    s += r > 2.5 && q < 0.6 ? sparkle(x, y, r * 2.6, K) : circ(x, y, r, K.dot(P.star) + opa(0.45 + m * 0.55));
    if (r > 1.5) big.push([x, y]);
  }
  if (st.constellations && big.length > 3) {
    const used = new Set();
    let d = '';
    for (let ch = 0; ch < 7; ch++) {
      let i = Math.floor(rs() * big.length);
      if (used.has(i)) continue;
      used.add(i);
      d += `M${P2(big[i][0], big[i][1])}`;
      for (let l = 0; l < 4; l++) {
        let best = -1, bd = 170;
        big.forEach((b, j) => { const dd = Math.hypot(b[0] - big[i][0], b[1] - big[i][1]); if (!used.has(j) && dd < bd && dd > 25) { bd = dd; best = j; } });
        if (best < 0) break;
        used.add(best); i = best;
        d += `L${P2(big[i][0], big[i][1])}`;
      }
    }
    s += `<path d="${d}" fill="none" stroke="${P.star}" stroke-opacity=".45" stroke-width="${f(K.lw * 0.45)}"/>`;
  }

  /* rings behind the door */
  const rings = Array.isArray(st.wheel) ? st.wheel : st.wheel && st.wheel !== 'none' ? [st.wheel] : [];
  if (rings.length) s += ringsPart(rings, L, opt.noTint ? K : tintK(K, st.colors && st.colors.ring, true));

  /* sun and moon in the sky */
  if (st.luminaries) {
    const sx = st.sunLeft ? W * 0.14 : W * 0.86, lr = W * 0.072, ly = lr + 26;
    s += sunSym(sx, ly, lr, K) + circ(W - sx, ly, lr * 0.95, `fill="${P.luna}" opacity="${art ? 0 : 0.1}"`) + moonSym(W - sx, ly, lr * 0.95, K);
  }

  /* arc of moon phases */
  if (st.phases) {
    /* high enough to clear every symbol over the door, even at the ends of the arc */
    const R = 430, sag = dx => R - Math.sqrt(Math.max(0, R * R - dx * dx));
    const yTop = Math.max(34, Math.min(L.topMost - 46, ...L.crown.map(p => p.y - p.r * 1.12 - 22 - sag(Math.min(R * 0.6, Math.abs(p.x - c))))));
    const cy = yTop + R;
    for (let i = 0; i < 9; i++) {
      const ang = -PI / 2 + (i - 4) * 0.155, [x, y] = polar(c, cy, R, ang);
      s += phaseMoon(x, y, 17, i / 8, K);
    }
  }

  /* rays from behind the door */
  if (st.rays > 0) s += raysPart(st, L, opt.noTint ? Object.assign({}, K, { colorless: true }) : K, art);

  /* ground, floor and steps */
  const nS = st.steps, sh = nS ? Math.min(a * 0.16, (H - gy - 26) / (nS + 1.2)) : 0, yf = gy + nS * sh;
  s += `<rect x="0" y="${f(gy)}" width="${W}" height="${f(H - gy)}" fill="${art ? sky : mix(P.stone, '#000000', 0.35)}"/>`;
  if (st.floor) s += floorGrid(c, yf, H, W, gy - Hd * 0.55, a * 0.62, K, mix(sky, '#000000', 0.55), mix(P.line, sky, 0.2));
  for (let i = nS - 1; i >= 0; i--) {
    const y = gy + i * sh, hs = out.w + a * 0.14 + (i + 1) * sh * 1.4;
    s += `<rect x="${f(c - hs)}" y="${f(y)}" width="${f(2 * hs)}" height="${f(sh)}" ${K.fs(mix(P.stone, P.line, 0.1 + i * 0.03), 0.9)}/>`;
  }
  s += seg(0, gy, W, gy, K.st(1));
  /* symbols on the ground before the door, seen in perspective */
  const below = listOf(st, 'below');
  if (below.length === 1) {
    /* one alone is drawn large, like a rangoli at the entrance */
    const depth = H - yf, k = 0.36, gr = Math.min(a * 1.25, W * 0.4, depth * 0.44 / k), gyc = yf + depth * 0.5;
    if (gr > 20) { s += `<g transform="translate(${P2(c, gyc)}) scale(1 ${k})">${sym(below[0], 0, 0, gr, symK('below', 0))}</g>`; hit('below', 0, c, gyc, gr, k); }
  } else if (below.length) {
    /* more are inlaid in a row of stone discs */
    const n = below.length, sq = 0.42, avail = H - yf, sl = CROWN_S[n - 1];
    const r = Math.min(clamp(avail * 0.62, 14, a * 0.5) * (n > 3 ? 0.82 : 1), W * 0.86 / (n * 2.5)), y = yf + avail * 0.47;
    below.forEach((id, i) => {
      const x = c + sl[i] * r * 2.5;
      s += `<g transform="matrix(1 0 0 ${sq} 0 ${f(y * (1 - sq))})">` + circ(x, y, r * 1.14, K.fs(mix(P.stone, P.line, 0.14), 1)) + sym(id, x, y, r, symK('below', i)) + '</g>';
      hit('below', i, x, y, r * 1.1, sq);
    });
  }

  /* pillars */
  if (st.pillars) {
    const off = out.w + L.gap + L.pw / 2, yTop = Math.min(o.s, gy - (gy - out.top) * 0.62) - a * 0.1;
    [-1, 1].forEach(side => {
      const solar = (side < 0) === st.sunLeft, k = side < 0 ? 'pillarL' : 'pillarR', px = c + side * off;
      s += pillar(px, L.pw, yTop, gy, solar, K, st.serpents === 'pillars', {
        style: st.pillarStyle, list: listOf(st, k), symK: i => symK(k, i), hit: (i, x, y, r) => hit(k, i, x, y, r) });
    });
  }

  /* text on the steps and down the pillars */
  tx.filter(t => t.place === 'step').forEach((t, k) => {
    if (nS > 0) {
      const i = Math.min(k, nS - 1), y = gy + i * sh, hs = out.w + a * 0.14 + (i + 1) * sh * 1.4, z = Math.min(sh * 0.74 * tsize(t), sh * 0.86);
      s += drawRun(fitRun(t, z, hs * 1.84), c, y + sh * 0.5 + z * 0.36, K, t.style);
    } else if (k === 0) {
      /* no steps: a threshold stone to carry it */
      const z = a * 0.12 * tsize(t), run = fitRun(t, z, out.w * 2.2), hs = Math.max(out.w + a * 0.1, (run ? run.w : 0) / 2 + z), th = z * 1.5;
      s += `<rect x="${f(c - hs)}" y="${f(gy)}" width="${f(2 * hs)}" height="${f(th)}" ${K.fs(mix(P.stone, P.line, 0.12), 0.9)}/>` + drawRun(run, c, gy + th * 0.5 + z * 0.36, K, t.style);
    }
  });
  if (st.pillars) {
    const off = out.w + L.gap + L.pw / 2, yTop = Math.min(o.s, gy - (gy - out.top) * 0.62) - a * 0.1;
    const y0 = yTop + L.pw * 0.85, y1 = gy - L.pw * 0.7;
    tx.filter(t => t.place === 'pillars').forEach(t => {
      const [lp, rp] = pillarParts(t.text.replace(/\s+/g, ' ').trim());
      s += columnText(t, lp, L.pw * 0.62 * tsize(t), c - off, y0, y1, K) + columnText(t, rp, L.pw * 0.62 * tsize(t), c + off, y0, y1, K);
    });
  }

  /* frames */
  s += `<g clip-path="url(#${u}gr)">`;
  for (let k = 1; k <= nF; k++) {
    const dk = door(st.arch, c, gy, a, Hd, k * g).d, dp = door(st.arch, c, gy, a, Hd, (k - 1) * g).d;
    s += `<path d="${dk}${dp}" fill-rule="evenodd" fill="${art ? sky : k % 2 ? P.stone : mix(P.stone, P.line, 0.09)}"/>`;
  }
  for (let k = nF; k >= 1; k--) s += `<path d="${door(st.arch, c, gy, a, Hd, k * g).d}" ${K.st(k === nF ? 1.3 : 0.8)}/>`;
  if (nF > 0 && st.band !== 'none') s += bandOrnament(st.band, door(st.arch, c, gy, a, Hd, (nF - 0.5) * g).d, gy, g, opt.noTint ? K : tintK(K, st.colors && st.colors.band));
  s += '</g>';
  if (L.keystone) {
    const kt = L.out.top - g * 0.55, kb = o.top + g * 0.15, wb = g * 0.75, wt = g * 1.25;
    s += poly([[c - wb, kb], [c + wb, kb], [c + wt, kt], [c - wt, kt]], K.fs(mix(P.stone, P.line, 0.16), 1)) + circ(c, (kt + kb) / 2, g * 0.18, K.dot(K.metal));
  }
  if (L.lin) s += lintelRow(L.lin, c, K);

  /* beyond, doors and what is drawn on them */
  let ov = '';
  const kun = st.serpents === 'kundalini', kb = gy - a * 0.12, kt = o.top + (gy - o.top) * 0.17;
  /* where a door symbol lands once the leaves have swung (for touch) */
  const th = st.open * 1.35, cw = Math.cos(th), sn = Math.sin(th), yt0 = o.top - 4, dl = (gy - yt0) * 0.07 * sn, ym0 = (yt0 + gy) / 2, sy = 1 - 1.5 * dl / (gy - yt0);
  const onLeaf = (k, i, x, y, r, side) => {
    if (st.leaves === 'none') { hit(k, i, x, y, r); return; }
    const xh = c + side * o.hw, e = xh * (1 - cw), fy = ym0 * (1 - sy) + 0.2 * dl;
    hit(k, i, cw * x + e, sy * y + fy, r * Math.max(cw, 0.4));
  };
  const hearts = listOf(st, 'heart'), lefts = listOf(st, 'leafL'), rights = listOf(st, 'leafR');
  const hSpots = heartSpots(hearts.length, L, kun, kb, kt, Infinity), lSpots = [];
  if (st.leaves !== 'none') {
    /* a lone symbol on each door goes in the panel farther from the centre symbol */
    const avoid = hSpots.length === 1 ? hSpots[0].y : kun ? (kb + kt) / 2 : null;
    [['leafL', lefts, -1], ['leafR', rights, 1]].forEach(([k, list, sd]) => {
      leafSpots(list.length, L, sd, kun, avoid).forEach((p, i) => { lSpots.push(p); ov += sym(list[i], p.x, p.y, p.r, symK(k, i)); onLeaf(k, i, p.x, p.y, p.r, sd); });
    });
  }
  /* the centre symbols give way to those on the doors */
  hSpots.forEach(h => { lSpots.forEach(p => { h.r = Math.min(h.r, Math.max(o.hw * 0.22, Math.hypot(p.x - h.x, p.y - h.y) - p.r - o.hw * 0.04)); }); });
  if (kun) ov += kundalini(c, kb, kt, o.hw * 0.34, a * 0.045, K);
  hSpots.forEach((p, i) => { ov += sym(hearts[i], p.x, p.y, p.r, symK('heart', i)); onLeaf('heart', i, p.x - p.r / 2, p.y, p.r / 2, -1); onLeaf('heart', i, p.x + p.r / 2, p.y, p.r / 2, 1); });
  const doorT = tx.filter(t => t.place === 'doors');
  if (doorT.length) {
    /* on the rail between the panels */
    const yt = o.top - 4, v0 = Math.min(0.5, (o.s - yt) / (gy - yt) + 0.03), mid = v0 + (1 - v0) * 0.47;
    let y = lerp(yt, gy, mid);
    doorT.forEach((t, i) => { const z = a * 0.15 * tsize(t); if (i) y += z * 1.25; ov += drawRun(fitRun(t, z, o.hw * 1.72), c, y + z * 0.36, K, t.style); });
  }
  s += `<g clip-path="url(#${u}op)">` + beyondFill(st.beyond, L, K, st, u);
  s += st.leaves === 'none' ? ov : leavesPart(st, L, K, u, ov);
  s += '</g>' + `<path d="${o.d}" ${K.st(1.4)}/>`;

  /* text over the arch and on the tablet */
  if (L.arch) {
    L.arch.items.forEach((t, i) => {
      s += L.arch.flat ? drawRun(fitRun(t, L.arch.sz[i], out.w * 2.6), c, L.arch.lines[i], K, t.style)
        : arcText(t, L.arch.sz[i], c, L.arch.cy, L.arch.rings[i], K, `${u}ta${i}`, L.arch.lim);
    });
  }
  if (L.tablet) s += plateText(L.tablet.items, L.tablet.sz, L.tablet.pad, c, L.tablet.y, L.tablet.h, Math.min(W - 220, Math.max(out.w * 2.4, a * 3)), K);

  /* crown: up to seven symbols over the door */
  listOf(st, 'crown').forEach((id, i) => { const p = L.crown[i]; if (p) { s += sym(id, p.x, p.y, p.r, symK('crown', i)); hit('crown', i, p.x, p.y, p.r); } });

  /* caption on a tablet at the foot of the picture */
  const capT = tx.filter(t => t.place === 'caption');
  if (capT.length) {
    const sz = capT.map(t => a * 0.17 * tsize(t)), pad = a * 0.07, bh = pad * 2 + sz.reduce((m, z) => m + z * 1.22, 0);
    s += plateText(capT, sz, pad, c, H - 16 - bh, bh, W - 220, K);
  }

  s += guidesPart(st, L, P);
  if (opt.fontCSS) defs += `<style>${opt.fontCSS}</style>`;
  const size = opt.size ? ` width="${opt.size[0]}" height="${opt.size[1]}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"${size} preserveAspectRatio="xMidYMid meet" stroke-linejoin="round" stroke-linecap="round"><defs>${defs}</defs>${s}</svg>`;
};

T.size = st => { const A = T.ASPECTS[st.aspect] || T.ASPECTS.portrait; return [1000, A.h]; };

/* Small icons for the option chips. */
const ICON_P = { line: '#efe6d6', sol: '#e8b04a', luna: '#c9ccd6', stone: '#3b3645', leaf: '#2b2733', inner: '#15131a', glow: '#fff6dc', star: '#fff6dc', skySol: '#15131a' };
T.archIcon = shape => {
  const o = door(shape, 50, 94, 22, 22 * 2 * PHI), fr = door(shape, 50, 94, 22, 22 * 2 * PHI, 7);
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${fr.d}${o.d}" fill-rule="evenodd" fill="#3b3645" stroke="#efe6d6" stroke-width="2.2" stroke-linejoin="round"/><path d="${o.d}" fill="#0c1230" stroke="#e8b04a" stroke-width="2.2"/></svg>`;
};
T.symIcon = (kind, n = 7, tint = null) => {
  if (kind === 'auto') {
    const K = tintK(makeK(ICON_P, { lw: 2.2, p: 0.5, n, sunLeft: true }), tint);
    return `<svg viewBox="0 0 100 100" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">${sunSym(30, 50, 26, K, 10)}${moonSym(72, 50, 26, K)}</svg>`;
  }
  if (kind === 'none') return '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="30" fill="none" stroke="#7d7488" stroke-width="3" stroke-dasharray="6 7"/></svg>';
  const fine = kind === 'sriyantra' || kind === 'flower' || ARCANA[kind];
  const K = tintK(makeK(ICON_P, { lw: fine ? 1.2 : 2.2, p: 0.5, n, sunLeft: true }), tint);
  return `<svg viewBox="0 0 100 100" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">${sym(kind, 50, 50, 43, K)}</svg>`;
};
/* One symbol on its own, in a design's palette and its own colour (for previews). */
T.symbolSVG = (kind, st, tint = null) => {
  const P = paletteOf(st), art = !!(st.art || P.art), sky = P.art ? P.skySol : mix(P.skySol, P.skyLuna, st.polarity);
  const K = tintK(makeK(P, { art, lw: 2.3, p: st.polarity, n: st.points, sunLeft: st.sunLeft, paper: sky }), tint);
  const body = kind === 'auto' ? sunSym(62, 100, 50, K, 12) + moonSym(142, 100, 50, K) : sym(kind, 100, 100, 84, K);
  return `<svg viewBox="0 0 200 200" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round"><rect width="200" height="200" fill="${sky}"/>${body}</svg>`;
};
/* The style the design draws symbols in, for the symbol editor. */
T.symStyle = st => {
  const P = paletteOf(st), art = !!(st.art || P.art), sky = P.art ? P.skySol : mix(P.skySol, P.skyLuna, st.polarity);
  return { K: makeK(P, { art, lw: 2.3 * (st.weight || 1), p: st.polarity, n: st.points, sunLeft: st.sunLeft, paper: sky }), sky };
};
T.shapeD = shapeD;
T.CROWN_S = CROWN_S;
T.HEART_J = HEART_J;
T.ZOD_ORDER = ZOD_ORDER;
T.spiralPts = spiralPts;
T.isClosed = isClosed;
T.mix = mix;
T.rng = rng;
})();
