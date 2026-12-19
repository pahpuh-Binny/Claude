/* VizMaxx: renderer, analysis, colour engine and UI. Plain script so it also runs from file://. */
{
'use strict';
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isHex = v => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const SH = window.VZ_SHADERS, VZA = window.VZA;

/* =====================================================================
   Data
   ===================================================================== */
const SCENES = ['Plasma flow', 'Hyper tunnel', 'Kaleido bloom', 'Julia trip', 'Vortex spiral', 'Star warp', 'Liquid dream',
  'Sonic rings', 'Hex pulse', 'Camera prism', 'Neon scope', 'Mandala', 'Fractal fold'];
const SCENE_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '', '', ''];

const PALETTES = {
  'Acid sunset': ['#ff006e', '#fb5607', '#ffbe0b', '#3a86ff', '#8338ec'],
  'Neon reef': ['#00f5d4', '#00bbf9', '#9b5de5', '#f15bb5', '#fee440'],
  'Lava lamp': ['#2b0000', '#ff2200', '#ff9900', '#ffee88', '#c2003a'],
  'Deep space': ['#05001a', '#2b0f54', '#ab1f65', '#ff4f69', '#ffd9a0'],
  'Toxic': ['#002200', '#39ff14', '#ccff00', '#00ffcc', '#004433'],
  'Ice fire': ['#00e5ff', '#f0ffff', '#ff2a00', '#3a0000', '#0038ff'],
  'Spectrum': ['#ff0040', '#ffd000', '#00ff6a', '#00a2ff', '#b300ff'],
  'Vapor': ['#ff71ce', '#01cdfe', '#05ffa1', '#b967ff', '#fffb96'],
  'Candy': ['#ff99c8', '#fcf6bd', '#d0f4de', '#a9def9', '#e4c1f9'],
  'Blood moon': ['#000000', '#3d0000', '#b0000f', '#ff3b1f', '#ffd1a9'],
  'Aurora': ['#011627', '#2ec4b6', '#5bff89', '#a16eff', '#0b2a4a'],
  'Gold rush': ['#1b1200', '#7a4f00', '#ffb300', '#fff3c4', '#a35d00'],
  'Ultraviolet': ['#10002b', '#5a189a', '#9d4edd', '#e0aaff', '#ff006e'],
  'Sherbet': ['#ff4d6d', '#ff8fa3', '#ffd6a5', '#caffbf', '#9bf6ff'],
  'Jungle': ['#0b3d20', '#2d6a4f', '#95d5b2', '#ffb703', '#fb8500'],
  'Mono glow': ['#000000', '#444444', '#ffffff', '#888888', '#111111']
};
const CEQ_SETS = {
  Rainbow: ['#ff1744', '#ff6d00', '#ffc400', '#c6ff00', '#00e676', '#1de9b6', '#00b0ff', '#2979ff', '#651fff', '#d500f9'],
  Fire: ['#5c0000', '#8a0000', '#b30000', '#e60000', '#ff3300', '#ff6600', '#ff9900', '#ffcc00', '#ffee66', '#ffffcc'],
  Ocean: ['#001845', '#002d72', '#023e8a', '#0077b6', '#0096c7', '#00b4d8', '#48cae4', '#90e0ef', '#ade8f4', '#e0fbfc'],
  Neon: ['#ff00a0', '#ff00ff', '#a000ff', '#5000ff', '#0050ff', '#00c8ff', '#00ffd0', '#00ff50', '#c8ff00', '#ffff00'],
  Pastel: ['#ffadad', '#ffd6a5', '#fdffb6', '#caffbf', '#9bf6ff', '#a0c4ff', '#bdb2ff', '#ffc6ff', '#fffffc', '#ffd1dc']
};
const EQ_LABELS = ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];
const EQ_PRESETS = {
  'Flat': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Bass boost': [8, 7, 5, 3, 1, 0, 0, 0, 0, 0],
  'Club': [0, 0, 4, 3, 3, 3, 2, 0, 0, 0],
  'Dance': [7, 5, 2, 0, 0, -2, -3, -3, 0, 0],
  'Rock': [5, 3, -2, -4, -1, 2, 4, 5, 5, 5],
  'Pop': [-1, 2, 4, 5, 3, 0, -1, -1, -1, -1],
  'Vocal': [-2, -3, -3, 1, 4, 4, 3, 1, 0, -2],
  'Treble boost': [0, 0, 0, 0, 0, 1, 3, 6, 8, 9],
  'Loudness': [6, 4, 0, 0, -2, 0, -1, -3, 5, 1],
  'Classical': [0, 0, 0, 0, 0, 0, -4, -4, -4, -6],
  'Small speakers': [3, 6, 3, -2, -1, 1, 3, 6, 8, 9]
};

const DEF = {
  scene: 1, speed: 1, react: 1, punch: 0.6, rotSpeed: 0.1, sym: 0, zoom: 1, warp: 0.3, detail: 1,
  palette: 'Acid sunset', stops: PALETTES['Acid sunset'].slice(), colorMode: 'gradient', monoColor: '#00e5ff',
  spread: 1, hueCycle: 0.04, hueReact: 'beat', hueAmt: 0.5, sat: 1.15, postHue: 0,
  ceq: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], ceqColors: CEQ_SETS.Rainbow.slice(),
  eqOn: true, eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], preamp: 0,
  fb: 0.78, fbMode: 'smoke', fbZoom: 1.025, fbRot: 0.01, fbSway: 0.3, fbHue: 0.02,
  glow: 0.4, chroma: 0.7, flash: 0.5, mirror: 'off', pixel: 1, poster: 0, invert: 0, scan: 0, grain: 0.05, vig: 0.5, bright: 1, contrast: 1.05,
  ov: 'bars', ovPos: 'bottom', ovColor: 'palette', ovAlpha: 0.85, ovCount: 48, ovSize: 1, ovGlow: 0.6, ovLed: true, ovPeaks: true, particles: true, partAmt: 1,
  drive: 'auto', sens: 1, agc: true, smooth: 0.6, beatSens: 1,
  camMode: 'mix', camMix: 0.35, camKal: false, camMirror: true,
  auto: false, autoWhat: 'presets', autoSec: 25, autoBeat: false,
  skin: 'chrome', panelAlpha: 0.9, autoHide: true, quality: 0.7,
  volume: 0.8, shuffle: false, repeat: 'all', preset: 0
};
const LOOK_KEYS = ['scene', 'speed', 'react', 'punch', 'rotSpeed', 'sym', 'zoom', 'warp', 'detail', 'palette', 'stops', 'colorMode', 'monoColor',
  'spread', 'hueCycle', 'hueReact', 'hueAmt', 'sat', 'postHue', 'ceqColors', 'fb', 'fbMode', 'fbZoom', 'fbRot', 'fbSway', 'fbHue',
  'glow', 'chroma', 'flash', 'mirror', 'pixel', 'poster', 'invert', 'scan', 'grain', 'vig', 'bright', 'contrast',
  'ov', 'ovPos', 'ovColor', 'ovAlpha', 'ovCount', 'ovSize', 'ovGlow', 'ovLed', 'ovPeaks', 'particles', 'partAmt', 'camMode', 'camMix', 'camKal'];

const PRESETS = [
  { n: 'Acid tunnel', s: { scene: 1, palette: 'Acid sunset' } },
  { n: 'Neon mandala', s: { scene: 11, palette: 'Neon reef', sym: 8, fb: 0.75, fbZoom: 1.01, glow: 0.9, ov: 'circle', spread: 1.5, rotSpeed: 0.15 } },
  { n: 'Liquid dream', s: { scene: 6, palette: 'Aurora', fb: 0.9, fbZoom: 1.004, fbHue: 0.03, fbMode: 'melt', warp: 0.6, ov: 'none', speed: 0.7, hueReact: 'bass', hueAmt: 0.3 } },
  { n: 'Cosmic warp', s: { scene: 5, palette: 'Deep space', fb: 0.93, fbZoom: 1.06, fbMode: 'glow', glow: 0.8, chroma: 1, ov: 'none', partAmt: 1.6 } },
  { n: 'Kaleido mind', s: { scene: 2, palette: 'Vapor', sym: 10, warp: 0.7, fb: 0.7, rotSpeed: 0.25, ov: 'mirror', spread: 1.3 } },
  { n: 'Julia fever', s: { scene: 3, palette: 'Lava lamp', fb: 0.55, fbZoom: 1.01, spread: 1.2, hueCycle: 0.08, ov: 'scope' } },
  { n: 'Sonic rings', s: { scene: 7, palette: 'Ice fire', fb: 0.8, fbZoom: 0.985, ov: 'radial', glow: 0.7 } },
  { n: 'Hive mind', s: { scene: 8, palette: 'Toxic', fb: 0.6, fbZoom: 1.02, ov: 'scope', scan: 0.3 } },
  { n: 'Mirror self', s: { scene: 9, palette: 'Candy', sym: 6, camMode: 'colorize', camMix: 0.6, camKal: true, fb: 0.7, fbZoom: 1.01, ov: 'none' } },
  { n: 'Retro deck', s: { scene: 0, palette: 'Gold rush', pixel: 6, poster: 6, scan: 0.6, fb: 0.4, fbZoom: 1.01, grain: 0.15, glow: 0.2, chroma: 0.2 } },
  { n: 'Fractal fold', s: { scene: 12, palette: 'Blood moon', fb: 0.8, fbZoom: 1.01, glow: 1, chroma: 0.6, ov: 'none' } },
  { n: 'Scope ghost', s: { scene: 10, palette: 'Spectrum', fb: 0.92, fbZoom: 0.985, fbRot: -0.01, fbHue: 0.05, glow: 1.1, ov: 'none' } },
  { n: 'Spiral out', s: { scene: 4, palette: 'Spectrum', fb: 0.88, fbRot: 0.03, fbZoom: 1.03, ov: 'circle', hueCycle: 0.15 } },
  { n: 'Neon edges', s: { scene: 6, palette: 'Neon reef', camMode: 'edges', camMix: 0.9, fb: 0.85, fbZoom: 1.01, fbHue: 0.04, ov: 'none' } },
  { n: 'Plasma prism', s: { scene: 0, palette: 'Neon reef', sym: 12, mirror: 'kal', spread: 2.2, fb: 0.7, fbZoom: 1.02, ov: 'dots', glow: 0.6, hueCycle: 0.08 } },
  { n: 'Waterfall dreams', s: { scene: 2, palette: 'Sherbet', sym: 4, ov: 'waterfall', fb: 0.8, fbZoom: 1.01 } },
  { n: 'Colour EQ storm', s: { scene: 7, colorMode: 'coloreq', sym: 6, fb: 0.86, fbZoom: 1.03, ov: 'bars', ovColor: 'coloreq', glow: 0.8 } }
];

/* UI schema: one entry per tab. Rows with k are bound to S[k]. */
const TABS = [
  { id: 'scene', name: 'Scene', rows: [
    { t: 'scenes' },
    { t: 'h', l: 'Motion' },
    { k: 'speed', l: 'Motion speed', min: 0, max: 4, st: 0.01, f: 'x' },
    { k: 'react', l: 'Reactivity to sound', min: 0, max: 3, st: 0.01, f: 'x' },
    { k: 'punch', l: 'Beat punch', min: 0, max: 2, st: 0.01, f: 'x' },
    { k: 'rotSpeed', l: 'Spin', min: -2, max: 2, st: 0.01 },
    { t: 'h', l: 'Shape' },
    { k: 'sym', l: 'Kaleidoscope mirrors', min: 0, max: 24, st: 1, f: 'sym' },
    { k: 'zoom', l: 'Zoom', min: 0.2, max: 4, st: 0.01, f: 'x' },
    { k: 'warp', l: 'Warp', min: 0, max: 2, st: 0.01 },
    { k: 'detail', l: 'Detail', min: 0.2, max: 3, st: 0.01 },
    { t: 'btns', b: [['center', 'Re-centre'], ['chaos', 'Chaos'], ['fresh', 'Clear trails']] }
  ] },
  { id: 'color', name: 'Colour', rows: [
    { t: 'palettes' },
    { k: 'colorMode', l: 'Colour source', t: 'sel', o: [['gradient', 'Gradient palette'], ['coloreq', 'Colour equalizer'], ['rainbow', 'Rainbow spin'], ['camera', 'Camera or art colours'], ['mono', 'Single colour']] },
    { t: 'stops' },
    { k: 'monoColor', l: 'Single colour', t: 'color' },
    { k: 'spread', l: 'Colour spread', min: 0, max: 4, st: 0.01, f: 'x' },
    { k: 'hueCycle', l: 'Colour cycle speed', min: -1, max: 1, st: 0.005 },
    { k: 'hueReact', l: 'Colours jump with', t: 'sel', o: [['none', 'Nothing'], ['beat', 'Beats'], ['bass', 'Bass'], ['mid', 'Mids'], ['treb', 'Treble'], ['level', 'Loudness'], ['pitch', 'Pitch'], ['motion', 'Camera motion']] },
    { k: 'hueAmt', l: 'Jump amount', min: 0, max: 2, st: 0.01, f: 'x' },
    { k: 'sat', l: 'Saturation', min: 0, max: 3, st: 0.01, f: 'x' },
    { k: 'postHue', l: 'Hue rotate', min: -3.14, max: 3.14, st: 0.01, f: 'deg' }
  ] },
  { id: 'ceq', name: 'Colour EQ', rows: [{ t: 'ceq' }] },
  { id: 'eq', name: 'Audio EQ', rows: [{ t: 'eq' }] },
  { id: 'trails', name: 'Trails', rows: [
    { t: 'note', l: 'Trails feed each frame back into the next, zoomed and twisted. This is where most of the trippiness comes from.' },
    { k: 'fb', l: 'Trail length', min: 0, max: 0.99, st: 0.01, f: 'pct' },
    { k: 'fbMode', l: 'Trail blend', t: 'sel', o: [['smoke', 'Smoke: brightest wins'], ['glow', 'Glow: adds up'], ['melt', 'Melt: soft mix']] },
    { k: 'fbZoom', l: 'Trail zoom', min: 0.9, max: 1.15, st: 0.001, f: 'x3' },
    { k: 'fbRot', l: 'Trail twist', min: -0.1, max: 0.1, st: 0.001, f: 'n3' },
    { k: 'fbSway', l: 'Trail wobble', min: 0, max: 3, st: 0.01 },
    { k: 'fbHue', l: 'Trail colour drift', min: -0.2, max: 0.2, st: 0.001, f: 'n3' }
  ] },
  { id: 'fx', name: 'Effects', rows: [
    { k: 'glow', l: 'Glow', min: 0, max: 2, st: 0.01 },
    { k: 'chroma', l: 'Chromatic split', min: 0, max: 3, st: 0.01 },
    { k: 'flash', l: 'Beat flash', min: 0, max: 2, st: 0.01 },
    { k: 'mirror', l: 'Screen mirror', t: 'sel', o: [['off', 'Off'], ['x', 'Left and right'], ['y', 'Top and bottom'], ['xy', 'Four-way'], ['kal', 'Prism, eight-way']] },
    { k: 'pixel', l: 'Pixelate', min: 1, max: 24, st: 1, f: 'pxl' },
    { k: 'poster', l: 'Posterize', min: 0, max: 16, st: 1, f: 'post' },
    { k: 'invert', l: 'Invert', min: 0, max: 1, st: 0.01, f: 'pct' },
    { k: 'scan', l: 'Scanlines', min: 0, max: 1, st: 0.01, f: 'pct' },
    { k: 'grain', l: 'Film grain', min: 0, max: 1, st: 0.01, f: 'pct' },
    { k: 'vig', l: 'Vignette', min: 0, max: 1, st: 0.01, f: 'pct' },
    { k: 'bright', l: 'Brightness', min: 0.2, max: 2.5, st: 0.01, f: 'x' },
    { k: 'contrast', l: 'Contrast', min: 0.3, max: 2.5, st: 0.01, f: 'x' }
  ] },
  { id: 'overlay', name: 'Visualizer', rows: [
    { k: 'ov', l: 'Classic visualizer', t: 'sel', o: [['none', 'None'], ['bars', 'Spectrum bars'], ['mirror', 'Mirror bars'], ['dots', 'Dot matrix'], ['circle', 'Circle spectrum'], ['scope', 'Oscilloscope'], ['radial', 'Radial wave'], ['waterfall', 'Waterfall']] },
    { k: 'ovPos', l: 'Position', t: 'sel', o: [['bottom', 'Bottom'], ['center', 'Centre'], ['top', 'Top']] },
    { k: 'ovColor', l: 'Colours', t: 'sel', o: [['palette', 'Follow the palette'], ['coloreq', 'Colour EQ bands'], ['white', 'White'], ['acc', 'Skin accent']] },
    { k: 'ovAlpha', l: 'Opacity', min: 0, max: 1, st: 0.01, f: 'pct' },
    { k: 'ovCount', l: 'Bars', min: 8, max: 128, st: 1 },
    { k: 'ovSize', l: 'Size', min: 0.2, max: 2.5, st: 0.01, f: 'x' },
    { k: 'ovGlow', l: 'Glow', min: 0, max: 2, st: 0.01 },
    { k: 'ovLed', l: 'LED segments', t: 'chk' },
    { k: 'ovPeaks', l: 'Falling peaks', t: 'chk' },
    { k: 'particles', l: 'Beat particles', t: 'chk' },
    { k: 'partAmt', l: 'Particle amount', min: 0, max: 3, st: 0.01, f: 'x' }
  ] },
  { id: 'input', name: 'Input', rows: [
    { t: 'inputs' },
    { k: 'drive', l: 'Visuals react to', t: 'sel', o: [['auto', 'Auto: sound, else camera'], ['audio', 'Sound only'], ['camera', 'Camera motion only'], ['both', 'Sound and camera motion']] },
    { k: 'sens', l: 'Sensitivity', min: 0.1, max: 4, st: 0.01, f: 'x' },
    { k: 'agc', l: 'Auto level, keeps quiet music lively', t: 'chk' },
    { k: 'smooth', l: 'Smoothing', min: 0, max: 0.95, st: 0.01, f: 'pct' },
    { k: 'beatSens', l: 'Beat sensitivity', min: 0, max: 2, st: 0.01, f: 'x' },
    { t: 'h', l: 'Camera, video and art layer' },
    { k: 'camMode', l: 'Layer blend', t: 'sel', o: [['mix', 'Mix'], ['screen', 'Screen'], ['colorize', 'Colourize, thermal'], ['multiply', 'Multiply'], ['edges', 'Neon edges'], ['diff', 'Difference']] },
    { k: 'camMix', l: 'Layer amount', min: 0, max: 1, st: 0.01, f: 'pct' },
    { k: 'camKal', l: 'Send the layer through the kaleidoscope', t: 'chk' },
    { k: 'camMirror', l: 'Mirror the camera like a selfie', t: 'chk' }
  ] },
  { id: 'presets', name: 'Presets', rows: [
    { t: 'presets' },
    { t: 'h', l: 'Autopilot' },
    { k: 'auto', l: 'Autopilot', t: 'chk' },
    { k: 'autoWhat', l: 'Autopilot changes', t: 'sel', o: [['presets', 'Presets in order'], ['shuffle', 'Random presets'], ['chaos', 'Chaos, brand-new looks']] },
    { k: 'autoSec', l: 'Change every', min: 5, max: 120, st: 1, f: 'sec' },
    { k: 'autoBeat', l: 'Wait for a beat to change', t: 'chk' },
    { t: 'save' }
  ] },
  { id: 'setup', name: 'Setup', rows: [
    { k: 'skin', l: 'Player skin', t: 'sel', o: [['chrome', 'Chrome'], ['vapor', 'Vapor'], ['lime', 'Terminal'], ['gold', 'Gold deck'], ['crimson', 'Crimson'], ['glass', 'Glass']] },
    { k: 'panelAlpha', l: 'Panel opacity', min: 0.15, max: 1, st: 0.01, f: 'pct' },
    { k: 'autoHide', l: 'Hide controls when the mouse rests', t: 'chk' },
    { k: 'quality', l: 'Render quality', min: 0.25, max: 1, st: 0.05, f: 'pct' },
    { t: 'btns', b: [['help', 'Keyboard shortcuts'], ['reset', 'Reset everything']] },
    { t: 'about' }
  ] }
];
const ROWS = {};
const OPTS = {};
for (const tab of TABS) for (const r of tab.rows) if (r.k) { ROWS[r.k] = r; if (r.o) OPTS[r.k] = new Set(r.o.map(o => o[0])); }
OPTS.repeat = new Set(['all', 'one', 'off']);

/* =====================================================================
   Settings
   ===================================================================== */
function validVal(k, v) {
  const d = DEF[k];
  if (Array.isArray(d)) {
    if (!Array.isArray(v)) return false;
    if (k === 'stops') return v.length >= 2 && v.length <= 8 && v.every(isHex);
    if (v.length !== d.length) return false;
    return typeof d[0] === 'string' ? v.every(isHex) : v.every(Number.isFinite);
  }
  if (typeof d === 'number') return Number.isFinite(v);
  if (typeof d === 'boolean') return typeof v === 'boolean';
  if (typeof v !== 'string') return false;
  if (d[0] === '#') return isHex(v);
  if (OPTS[k]) return OPTS[k].has(v);
  return v.length < 80;
}
function merge(dst, src, keys) {
  if (!src || typeof src !== 'object') return dst;
  for (const k of keys || Object.keys(src)) {
    if (!(k in DEF) || !(k in src) || !validVal(k, src[k])) continue;
    dst[k] = Array.isArray(src[k]) ? src[k].slice() : src[k];
  }
  return dst;
}
const copyDef = () => merge({}, DEF);
const S = copyDef();
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('vizmaxx.' + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('vizmaxx.' + k, JSON.stringify(v)); } catch (e) { /* storage off */ } }
};
merge(S, store.get('settings'));
let userPresets = (store.get('presets') || []).filter(p => p && typeof p.n === 'string' && p.s && typeof p.s === 'object');
let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => store.set('settings', S), 300);
}

/* =====================================================================
   Toast
   ===================================================================== */
let toastTimer = 0;
function toast(msg, ms = 2800) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}

/* =====================================================================
   WebGL
   ===================================================================== */
const glc = $('gl'), ovc = $('ov');
const gl = glc.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
if (!gl) {
  document.body.insertAdjacentHTML('beforeend', '<p style="position:fixed;inset:auto 0 45% 0;text-align:center;color:#fff;font:18px system-ui">This browser has no WebGL2, which VizMaxx needs. Try a current Chrome, Edge, Firefox or Safari.</p>');
  throw new Error('WebGL2 unavailable');
}
let halfFloat = !!gl.getExtension('EXT_color_buffer_float');

function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function program(fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, SH.VERT));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'p');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}
const PS = program(SH.SCENE), PP = program(SH.POST);
const f1 = (P, n, v) => gl.uniform1f(P.u[n], v);
const i1 = (P, n, v) => gl.uniform1i(P.u[n], v);
const f2 = (P, n, a, b) => gl.uniform2f(P.u[n], a, b);

const vao = gl.createVertexArray();
gl.bindVertexArray(vao);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

function mkTex(wrap = gl.CLAMP_TO_EDGE) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
const SPEC8 = new Uint8Array(512);
const tSpec = mkTex();
gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 2, 0, gl.RED, gl.UNSIGNED_BYTE, SPEC8);
const PAL8 = new Uint8Array(1024);
const tPal = mkTex(gl.REPEAT);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, PAL8);
const tCam = mkTex();
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));

let fbo = [], ftex = [], fbW = 0, fbH = 0, cur = 0;
function makeFBOs(w, h) {
  ftex.forEach(t => gl.deleteTexture(t));
  fbo.forEach(f => gl.deleteFramebuffer(f));
  ftex = []; fbo = [];
  for (let i = 0; i < 2; i++) {
    const t = mkTex();
    if (halfFloat) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    ftex.push(t); fbo.push(f);
    if (halfFloat && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      halfFloat = false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return makeFBOs(w, h);
    }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  fbW = w; fbH = h;
}
function clearTrails() {
  for (const f of fbo) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

let dpr = 1, W = 0, H = 0;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(2, Math.floor(innerWidth * dpr)), h = Math.max(2, Math.floor(innerHeight * dpr));
  if (glc.width !== w || glc.height !== h) { glc.width = w; glc.height = h; ovc.width = w; ovc.height = h; }
  W = w; H = h;
  const rw = Math.max(64, Math.floor(w * S.quality)), rh = Math.max(64, Math.floor(h * S.quality));
  if (rw !== fbW || rh !== fbH) makeFBOs(rw, rh);
}

/* =====================================================================
   Visual source (camera, video file or picture)
   ===================================================================== */
const camEl = $('cam'), vidEl = $('vid'), audEl = $('aud');
let VS = null; // {kind:'cam'|'video'|'art', el, w, h, stream, dirty}
let camStream = null, camDevices = [], camIndex = 0;

function setVisual(v) {
  VS = v;
  if (v) { v.w = v.w || 2; v.h = v.h || 2; }
  camStops = null;
}
function uploadCam() {
  if (!VS) return;
  const el = VS.el;
  if (VS.kind === 'art') { if (!VS.dirty) return; VS.dirty = false; }
  else if (el.readyState < 2) return;
  const w = VS.kind === 'art' ? el.naturalWidth : el.videoWidth, h = VS.kind === 'art' ? el.naturalHeight : el.videoHeight;
  if (!w || !h) return;
  VS.w = w; VS.h = h;
  gl.bindTexture(gl.TEXTURE_2D, tCam);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, el); } catch (e) { /* frame not ready */ }
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
}

const permPolicy = document.permissionsPolicy || document.featurePolicy;
const allows = f => !!navigator.mediaDevices && !!navigator.mediaDevices.getUserMedia && (!permPolicy || !permPolicy.allowsFeature || permPolicy.allowsFeature(f));
const CAN = { cam: allows('camera'), mic: allows('microphone') };
// Inside the VizMaxx Android app, the page gets a native bridge.
const ANDROID = window.VizMaxxAndroid || null;
const HAS_SYS = (() => { try { return !!(ANDROID && ANDROID.hasSystemAudio()); } catch (e) { return false; } })();
const BLOCKED_MSG = 'This view blocks the camera and microphone. Music, video, picture files and the demo all work here. For live mic and camera, open the VizMaxx files in their own browser tab.';
function mediaError(e, what) {
  if (e && e.name === 'NotAllowedError') toast(`${what} permission was refused. Allow it from the browser's address bar, then try again.`, 5000);
  else if (e && e.name === 'NotFoundError') toast(`No ${what.toLowerCase()} was found on this device.`, 4000);
  else toast(BLOCKED_MSG, 6000);
}

let camFirst = true;
async function startCam(deviceId) {
  if (!CAN.cam) { toast(BLOCKED_MSG, 6000); return; }
  try {
    const video = deviceId ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } } : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } };
    const stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
    stopCam(true);
    camStream = stream;
    camEl.srcObject = stream;
    await camEl.play().catch(() => {});
    setVisual({ kind: 'cam', el: camEl });
    if (VZA.kind === 'file' && curEl() === vidEl) { /* keep the video's sound, show the camera */ }
    try { camDevices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch (e) { camDevices = []; }
    if (camFirst) {
      camFirst = false;
      if (S.drive === 'audio') S.drive = 'auto';
      loadPreset(PRESETS.findIndex(p => p.n === 'Mirror self'));
      toast('Camera on, in the Mirror self preset. With no sound playing, your movement drives the visuals. Try Neon edges too.', 5500);
    } else toast('Camera on');
  } catch (e) { mediaError(e, 'Camera'); }
  updateStatus();
}
function stopCam(silent) {
  if (camStream) camStream.getTracks().forEach(t => t.stop());
  camStream = null;
  camEl.srcObject = null;
  if (VS && VS.kind === 'cam') setVisual(null);
  if (!silent) updateStatus();
}
async function flipCam() {
  if (!camStream) return startCam();
  if (camDevices.length < 2) { toast('Only one camera found'); return; }
  camIndex = (camIndex + 1) % camDevices.length;
  await startCam(camDevices[camIndex].deviceId);
}
function loadArt(file) {
  const img = new Image();
  img.onload = () => {
    if (VS && VS.kind === 'art' && VS.url) URL.revokeObjectURL(VS.url);
    if (camStream) stopCam(true);
    setVisual({ kind: 'art', el: img, dirty: true, url: img.src, name: file.name });
    camAnalyze(true);
    if (S.camMix < 0.3) S.camMix = 0.5;
    if (S.scene !== 9) S.scene = 9;
    toast('Picture loaded into the Camera prism scene. Try the Colour tab’s “Camera or art colours”, or the Input tab’s blends.', 5000);
    refreshPane();
    updateStatus();
  };
  img.onerror = () => toast('That picture could not be opened');
  img.src = URL.createObjectURL(file);
}

/* =====================================================================
   Analysis: sound, camera motion, beats
   ===================================================================== */
const FFT = new Uint8Array(1024), WAV = new Uint8Array(2048);
const LOG = new Float32Array(256), WAVE = new Float32Array(256);
const A = { bass: 0, mid: 0, treb: 0, level: 0, beat: 0, centroid: 0, motion: 0, bands: new Float32Array(10), bpm: 0 };
const AG = { bass: 0.2, mid: 0.2, treb: 0.2, level: 0.1, motion: 0.05, bands: 0.2 };
let logMap = null, logRate = 0;
function buildLogMap() {
  const sr = VZA.kind === 'system' ? sysRate : VZA.ctx ? VZA.ctx.sampleRate : 48000;
  if (logMap && sr === logRate) return;
  logRate = sr;
  const binHz = sr / 2048;
  logMap = [];
  for (let i = 0; i <= 256; i++) logMap.push(20 * Math.pow(1000, i / 256) / binHz);
}
function fillLog() {
  buildLogMap();
  for (let i = 0; i < 256; i++) {
    const a = logMap[i], b = logMap[i + 1];
    let v = 0;
    if (b - a < 1) {
      const k = Math.min(1022, Math.floor(a)), f = a - k;
      v = FFT[k] * (1 - f) + FFT[k + 1] * f;
    } else {
      for (let k = Math.floor(a), e = Math.min(1024, Math.ceil(b)); k < e; k++) v = Math.max(v, FFT[k]);
    }
    LOG[i] = v / 255;
  }
  for (let i = 0; i < 256; i++) WAVE[i] = WAV[i * 8] / 255;
}
const fIdx = f => Math.round(256 * Math.log(f / 20) / Math.log(1000));
function avgLog(f0, f1) {
  const a = clamp(fIdx(f0), 0, 255), b = clamp(fIdx(f1), a + 1, 256);
  let s = 0;
  for (let i = a; i < b; i++) s += LOG[i];
  return s / (b - a);
}
function agc(key, v, dt) {
  if (!S.agc) return clamp(v * S.sens * 1.3, 0, 2.5);
  AG[key] = Math.max(v, AG[key] - dt * 0.06, key === 'motion' ? 0.02 : 0.08);
  const floor = AG[key] * 0.35;
  return clamp((v - floor) / (AG[key] - floor + 1e-4), 0, 1.25) * S.sens;
}
function ghost(t) {
  const kick = Math.exp(-((t * 2.0667) % 1) * 5);
  const sway = 0.5 + 0.5 * Math.sin(t * 0.37);
  for (let i = 0; i < 1024; i++) {
    const v = 0.95 * Math.exp(-i / 10) * (0.35 + 0.65 * kick)
      + 0.5 * Math.exp(-i / 80) * (0.55 + 0.45 * Math.sin(t * 1.7 + i * 0.05)) * (0.6 + sway * 0.4)
      + 0.3 * Math.exp(-i / 380) * (0.5 + 0.5 * Math.sin(t * 3.1 - i * 0.013));
    FFT[i] = clamp(v * 230, 0, 255);
  }
  for (let i = 0; i < 2048; i++) WAV[i] = 128 + 70 * kick * Math.sin(i * 0.04 + t * 4) + 25 * Math.sin(i * 0.23 - t * 7) * sway;
}

/* phone audio (Android app): raw samples from the bridge, analysed here like an AnalyserNode would */
let sysRate = 48000, sysEqTick = 0, sysQuiet = 0, sysHinted = false;
const SYSN = 2048;
const sysRe = new Float32Array(SYSN), sysIm = new Float32Array(SYSN), sysX = new Float32Array(SYSN);
const sysSm = new Float32Array(SYSN / 2), sysEq = new Float32Array(SYSN / 2).fill(1);
const sysWin = new Map(), sysRev = new Map();
function blackman(n) {
  let w = sysWin.get(n);
  if (!w) {
    w = new Float32Array(n);
    for (let i = 0; i < n; i++) w[i] = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / n) + 0.08 * Math.cos(4 * Math.PI * i / n);
    sysWin.set(n, w);
  }
  return w;
}
function fft(re, im, n) {
  let rev = sysRev.get(n);
  if (!rev) {
    rev = new Uint16Array(n);
    const bits = Math.log2(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
    sysRev.set(n, rev);
  }
  for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= n; size <<= 1) {
    const h = size >> 1, step = -2 * Math.PI / size;
    for (let k = 0; k < h; k++) {
      const wr = Math.cos(step * k), wi = Math.sin(step * k);
      for (let i = k; i < n; i += size) {
        const j = i + h;
        const tr = re[j] * wr - im[j] * wi, ti = re[j] * wi + im[j] * wr;
        re[j] = re[i] - tr; im[j] = im[i] - ti;
        re[i] += tr; im[i] += ti;
      }
    }
  }
}
function sysFrame(dt) {
  let s = '';
  try { s = ANDROID.systemAudioFrame(); } catch (e) { s = ''; }
  const semi = s.indexOf(';');
  let bin = '';
  if (semi > 0) { try { bin = atob(s.slice(semi + 1)); } catch (e) { bin = ''; } }
  const len = bin.length >> 1;
  let n = SYSN;
  while (n > len && n > 256) n >>= 1;
  if (len < n) { sysSm.fill(0); FFT.fill(0); WAV.fill(128); return; }
  const rate = +s.slice(0, semi) || 48000;
  if (rate !== sysRate) { sysRate = rate; logMap = null; sysEqTick = 0; }
  const off = len - n, w = blackman(n);
  let rms = 0;
  for (let i = 0; i < n; i++) {
    const p = (off + i) * 2;
    let v = bin.charCodeAt(p) | (bin.charCodeAt(p + 1) << 8);
    if (v >= 32768) v -= 65536;
    const x = v / 32768;
    sysX[i] = x; rms += x * x;
    sysRe[i] = x * w[i]; sysIm[i] = 0;
  }
  rms = Math.sqrt(rms / n);
  fft(sysRe, sysIm, n);
  // the audio equalizer and preamp shape what the visuals hear, as they do for files
  if (--sysEqTick <= 0) {
    sysEqTick = 30;
    try {
      const fr = new Float32Array(SYSN / 2);
      for (let k = 0; k < fr.length; k++) fr[k] = Math.max(1, k * sysRate / SYSN);
      const mag = VZA.response(fr), pre = Math.pow(10, S.preamp / 20);
      for (let k = 0; k < fr.length; k++) sysEq[k] = mag[k] * pre;
    } catch (e) { sysEq.fill(1); }
  }
  // spread n/2 bins over the 1024-bin layout the rest of the analysis expects (bin = rate / 2048)
  const half = n >> 1, scale = n / SYSN;
  for (let k = 0; k < SYSN / 2; k++) {
    const j = Math.min(half - 1, Math.floor(k * scale));
    const m = Math.hypot(sysRe[j], sysIm[j]) / n;
    sysSm[k] = sysSm[k] * 0.72 + m * 0.28;
    const db = 20 * Math.log10(sysSm[k] * sysEq[k] + 1e-12);
    FFT[k] = clamp((db + 100) / 70 * 255, 0, 255);
  }
  for (let i = 0; i < 2048; i++) WAV[i] = clamp(128 + sysX[Math.floor(i * n / 2048)] * 128, 0, 255);
  // a gentle hint when nothing is coming through
  sysQuiet = rms < 0.002 ? sysQuiet + dt : 0;
  if (sysQuiet > 12 && !sysHinted) {
    sysHinted = true;
    toast('No sound from the phone yet. Start music in another app. A few apps do not let other apps hear them; for those, use the mic.', 7000);
  }
}

/* camera analysis: 48x36 thumbnail -> motion, per-column spectrum, palette */
const CA = document.createElement('canvas');
CA.width = 48; CA.height = 36;
const cax = CA.getContext('2d', { willReadFrequently: true });
let prevL = null, camStops = null, camTick = 0;
const colMotion = new Float32Array(48), colLuma = new Float32Array(48);
let camMotionRaw = 0, camColorful = 0;
function camAnalyze(forcePalette) {
  if (!VS) return;
  const el = VS.el;
  if (VS.kind !== 'art' && el.readyState < 2) return;
  try { cax.drawImage(el, 0, 0, 48, 36); } catch (e) { return; }
  let d;
  try { d = cax.getImageData(0, 0, 48, 36).data; } catch (e) { return; }
  const L = new Float32Array(48 * 36);
  let m = 0, sat = 0;
  colMotion.fill(0); colLuma.fill(0);
  for (let i = 0, p = 0; i < L.length; i++, p += 4) {
    const r = d[p], g = d[p + 1], b = d[p + 2];
    const l = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
    L[i] = l;
    const x = i % 48;
    colLuma[x] += l / 36;
    sat += (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    if (prevL) { const dm = Math.abs(l - prevL[i]); m += dm; colMotion[x] += dm / 36; }
  }
  prevL = L;
  camMotionRaw = VS.kind === 'art' ? 0 : m / L.length;
  camColorful = sat / L.length;
  if (forcePalette || camTick % 4 === 0) {
    const px = [];
    for (let p = 0; p < d.length; p += 4 * 7) px.push([d[p] / 255, d[p + 1] / 255, d[p + 2] / 255]);
    px.sort((a, b) => (a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11) - (b[0] * 0.3 + b[1] * 0.59 + b[2] * 0.11));
    const st = [];
    for (let k = 0; k < 8; k++) {
      const c = px[Math.floor((k + 0.5) / 8 * px.length)];
      const avg = (c[0] + c[1] + c[2]) / 3;
      st.push(c.map(x => clamp(avg + (x - avg) * 1.7, 0, 1)));
    }
    camStops = st.concat(st.slice(1, 7).reverse());
  }
}

let beatAvg = 0, lastBeat = 0, prevE = 0;
const beatTimes = [];
function analyze(dt, t) {
  const sysOn = VZA.kind === 'system';
  const audioOn = sysOn || (!!VZA.kind && !!VZA.analyser);
  const camLive = !!VS && (VS.kind === 'cam' || VS.kind === 'video');
  let useA, useC;
  switch (S.drive) {
    case 'audio': useA = true; useC = false; break;
    case 'camera': useC = camLive; useA = !camLive; break;
    case 'both': useA = true; useC = camLive; break;
    default: useA = audioOn || !camLive; useC = !audioOn && camLive;
  }
  if (VS) { camTick++; if (VS.kind === 'art' ? !camStops : camTick % 2 === 0) camAnalyze(VS.kind === 'art'); }

  let bass = 0, mid = 0, treb = 0, level = 0, e = 0, motion = 0;
  if (useA) {
    if (sysOn) sysFrame(dt);
    else if (audioOn) { VZA.analyser.getByteFrequencyData(FFT); VZA.analyser.getByteTimeDomainData(WAV); }
    else ghost(t);
    fillLog();
    const rb = avgLog(30, 150), rm = avgLog(150, 2000), rt = avgLog(2000, 12000);
    let rms = 0;
    for (let i = 0; i < 2048; i += 4) { const w = (WAV[i] - 128) / 128; rms += w * w; }
    rms = Math.sqrt(rms / 512);
    bass = agc('bass', rb, dt); mid = agc('mid', rm, dt); treb = agc('treb', rt, dt); level = agc('level', rms, dt);
    e = rb;
    let num = 0, den = 0;
    for (let i = 0; i < 256; i++) { num += i * LOG[i]; den += LOG[i]; }
    A.centroid += ((den > 0 ? num / den / 256 : 0) - A.centroid) * 0.1;
    // colour EQ bands share one auto level so their relative loudness survives
    const raw = VZA.EQF.map(f => avgLog(f / 1.41, f * 1.41));
    const mx = Math.max(...raw);
    AG.bands = Math.max(mx, AG.bands - dt * 0.06, 0.08);
    for (let i = 0; i < 10; i++) {
      const v = S.agc ? clamp((raw[i] - AG.bands * 0.3) / (AG.bands * 0.7 + 1e-4), 0, 1) : clamp(raw[i] * 1.3, 0, 1);
      A.bands[i] += (v * S.sens - A.bands[i]) * (v > A.bands[i] ? 0.5 : 0.15);
    }
  }
  if (useC) {
    motion = agc('motion', camMotionRaw, dt);
    if (!useA) {
      for (let i = 0; i < 256; i++) {
        const x = i / 256 * 47, k = Math.floor(x), f = x - k;
        LOG[i] = clamp((colMotion[k] * (1 - f) + colMotion[Math.min(47, k + 1)] * f) * 9 * S.sens, 0, 1);
        WAVE[i] = colLuma[Math.min(47, Math.floor(i / 256 * 48))];
      }
      let ml = 0;
      for (let i = 0; i < 48; i++) ml += colLuma[i] / 48;
      for (let i = 0; i < 2048; i++) WAV[i] = clamp(128 + (WAVE[i >> 3] - ml) * 380, 0, 255);
      for (let i = 0; i < 10; i++) A.bands[i] += (LOG[Math.min(255, i * 26 + 10)] - A.bands[i]) * 0.3;
      bass = motion; mid = motion * 0.7 + camColorful * 0.5; treb = camColorful * S.sens; level = motion;
      e = camMotionRaw * 4;
    } else {
      bass = Math.max(bass, motion); level = Math.max(level, motion * 0.8);
    }
  }
  A.motion += (motion - A.motion) * 0.2;

  const k = 1 - Math.pow(S.smooth, dt * 60 * 0.5);
  const sm = (a, b) => a + (b - a) * (b > a ? Math.min(1, k * 2.2) : k);
  A.bass = sm(A.bass, bass); A.mid = sm(A.mid, mid); A.treb = sm(A.treb, treb); A.level = sm(A.level, level);

  // beats: an energy spike well above the recent average
  const a = 1 - Math.pow(0.965, dt * 60);
  const thresh = 1.55 - (S.beatSens - 1) * 0.3;
  const now = t;
  if (e > beatAvg * thresh && e > prevE && e > 0.06 && now - lastBeat > 0.24) onBeat(now);
  beatAvg += (e - beatAvg) * a;
  prevE = e;
  A.beat *= Math.exp(-dt * 6);

  for (let i = 0; i < 256; i++) {
    SPEC8[i] = clamp(LOG[i] * 255 * (S.agc ? 1.1 : S.sens), 0, 255);
    SPEC8[256 + i] = clamp(WAVE[i] * 255, 0, 255);
  }
}
function onBeat(now) {
  const gap = now - lastBeat;
  lastBeat = now;
  A.beat = 1;
  if (gap > 0.27 && gap < 1.5) {
    beatTimes.push(gap);
    if (beatTimes.length > 16) beatTimes.shift();
    const s = beatTimes.slice().sort((x, y) => x - y);
    let bpm = 60 / s[s.length >> 1];
    while (bpm < 75) bpm *= 2;
    while (bpm > 180) bpm /= 2;
    A.bpm += (bpm - A.bpm) * (A.bpm ? 0.3 : 1);
  }
  if (S.hueReact === 'beat') hueKickT += S.hueAmt * (0.12 + Math.random() * 0.2);
  if (S.particles) burst(Math.round(24 * S.partAmt * (0.6 + A.bass)));
  beatCount++;
  if (S.auto && S.autoBeat && autoT > S.autoSec && beatCount % 4 === 0) autopilotStep();
}

/* =====================================================================
   Colour engine
   ===================================================================== */
const PAL = new Float32Array(768), PALT = new Float32Array(768);
const hexCache = new Map();
function hex2rgb(h) {
  let c = hexCache.get(h);
  if (!c) { const n = parseInt(h.slice(1), 16); c = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; hexCache.set(h, c); }
  return c;
}
function hsv(h, s, v) {
  const f = n => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5), f(3), f(1)];
}
const RAINBOW = Array.from({ length: 12 }, (_, i) => hsv(i / 12, 1, 1));
function fillGrad(out, cols) {
  const n = cols.length;
  for (let i = 0; i < 256; i++) {
    const x = i / 256 * n, k = Math.floor(x), f = x - k, s = f * f * (3 - 2 * f);
    const a = cols[k % n], b = cols[(k + 1) % n];
    out[i * 3] = a[0] + (b[0] - a[0]) * s;
    out[i * 3 + 1] = a[1] + (b[1] - a[1]) * s;
    out[i * 3 + 2] = a[2] + (b[2] - a[2]) * s;
  }
}
function targetCols() {
  switch (S.colorMode) {
    case 'coloreq': return S.ceqColors.map((c, i) => { const g = clamp(0.1 + A.bands[i] * S.ceq[i] * 1.5, 0, 1.4); return hex2rgb(c).map(x => x * g); });
    case 'rainbow': return RAINBOW;
    case 'camera': if (camStops) return camStops; break;
    case 'mono': { const c = hex2rgb(S.monoColor); return [[0, 0, 0], c, [1, 1, 1], c]; }
  }
  return S.stops.map(hex2rgb);
}
let palInit = false;
function updatePalette(dt) {
  fillGrad(PALT, targetCols());
  const k = palInit ? 1 - Math.exp(-dt * (S.colorMode === 'coloreq' ? 18 : 5)) : 1;
  palInit = true;
  for (let i = 0; i < 768; i++) PAL[i] += (PALT[i] - PAL[i]) * k;
  for (let i = 0; i < 256; i++) {
    PAL8[i * 4] = clamp(PAL[i * 3] * 255, 0, 255);
    PAL8[i * 4 + 1] = clamp(PAL[i * 3 + 1] * 255, 0, 255);
    PAL8[i * 4 + 2] = clamp(PAL[i * 3 + 2] * 255, 0, 255);
    PAL8[i * 4 + 3] = 255;
  }
}
function palAt(x, minB = 0.2) {
  const i = Math.floor((((x % 1) + 1) % 1) * 255) * 3;
  const r = PAL[i], g = PAL[i + 1], b = PAL[i + 2];
  const m = Math.max(r, g, b, 1e-3), boost = m < minB ? minB / m : 1;
  return `rgb(${clamp(r * boost * 255, 0, 255) | 0},${clamp(g * boost * 255, 0, 255) | 0},${clamp(b * boost * 255, 0, 255) | 0})`;
}

/* =====================================================================
   Overlay: classic visualizers and particles (2D canvas)
   ===================================================================== */
const oc = ovc.getContext('2d');
let peaks = new Float32Array(128), accent = '#00e5ff';
const parts = [];
const wf = document.createElement('canvas');
wf.width = 256; wf.height = 120;
const wfx = wf.getContext('2d');
const wfRow = wfx.createImageData(256, 1);

function ovColor(x, i) {
  switch (S.ovColor) {
    case 'white': return '#ffffff';
    case 'acc': return accent;
    case 'coloreq': {
      const b = Math.min(9, Math.floor(x * 10));
      const c = hex2rgb(S.ceqColors[b]), g = clamp(0.35 + A.bands[b] * S.ceq[b], 0.25, 1.3);
      return `rgb(${clamp(c[0] * g * 255, 0, 255) | 0},${clamp(c[1] * g * 255, 0, 255) | 0},${clamp(c[2] * g * 255, 0, 255) | 0})`;
    }
    default: return palAt(x * 0.85 + hue, 0.45);
  }
}
function binVals(n) {
  const out = new Float32Array(n), start = 15, span = 232;
  for (let i = 0; i < n; i++) {
    const a = start + Math.floor(i / n * span), b = Math.max(a + 1, start + Math.floor((i + 1) / n * span));
    let s = 0;
    for (let k = a; k < b; k++) s = Math.max(s, LOG[k]);
    out[i] = clamp((s - 0.12) / 0.88 * (S.agc ? 1.15 : S.sens) * (0.75 + i / n * 0.9), 0, 1);
  }
  return out;
}
function centerPx() { return [W / 2 + center[0] * H, H / 2 - center[1] * H]; }
function burst(n) {
  if (n <= 0) return;
  const [cx, cy] = centerPx();
  for (let i = 0; i < n && parts.length < 1500; i++) {
    const a = Math.random() * Math.PI * 2, sp = (80 + Math.random() * 420) * dpr * (0.7 + A.bass * 0.6);
    parts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, c: palAt(Math.random() + hue, 0.6), s: (1.2 + Math.random() * 2.8) * dpr });
  }
}
function drawOverlay(dt) {
  oc.clearRect(0, 0, W, H);
  const mode = S.ov, z = S.ovSize;
  oc.save();
  oc.globalAlpha = S.ovAlpha;
  oc.globalCompositeOperation = 'lighter';
  oc.shadowBlur = S.ovGlow * 16 * dpr;
  const pos = S.ovPos;
  if (mode === 'bars' || mode === 'mirror' || mode === 'dots') {
    const n = S.ovCount | 0;
    if (peaks.length !== n) peaks = new Float32Array(n);
    const area = H * 0.3 * z;
    const vals = binVals(mode === 'mirror' ? Math.ceil(n / 2) : n);
    const slot = W / n, bw = Math.max(1, slot * 0.78);
    const seg = 7 * dpr * Math.max(0.5, z), gap = 2 * dpr;
    for (let i = 0; i < n; i++) {
      let vi = i;
      if (mode === 'mirror') { const h2 = n / 2; vi = Math.floor(i < h2 ? h2 - 1 - i : i - h2); vi = Math.min(vals.length - 1, vi); }
      const v = vals[vi];
      const h = v * area;
      peaks[i] = Math.max(h, peaks[i] - dt * area * 0.9);
      const x = i * slot + (slot - bw) / 2;
      const col = ovColor(mode === 'mirror' ? vi / vals.length : i / n, vi);
      oc.fillStyle = col; oc.shadowColor = col;
      const draw = (y0, dir) => {
        oc.beginPath();
        if (mode === 'dots') {
          const r = Math.min(bw, seg) * 0.45;
          for (let y = 0; y < h; y += seg + gap) { oc.moveTo(x + bw / 2 + r, y0 + dir * (y + r)); oc.arc(x + bw / 2, y0 + dir * (y + r), r, 0, Math.PI * 2); }
        } else if (S.ovLed) {
          for (let y = 0; y < h; y += seg + gap) oc.rect(x, dir > 0 ? y0 + y : y0 - y - Math.min(seg, h - y), bw, Math.min(seg, h - y));
        } else oc.rect(x, dir > 0 ? y0 : y0 - h, bw, h);
        oc.fill();
        if (S.ovPeaks && peaks[i] > 2) oc.fillRect(x, dir > 0 ? y0 + peaks[i] + gap : y0 - peaks[i] - 3 * dpr - gap, bw, 3 * dpr);
      };
      if (pos === 'center') { draw(H / 2, -1); draw(H / 2, 1); }
      else if (pos === 'top') draw(0, 1);
      else draw(H, -1);
    }
  } else if (mode === 'circle') {
    const n = S.ovCount | 0, vals = binVals(Math.ceil(n / 2));
    const [cx, cy] = pos === 'center' ? centerPx() : [W / 2, pos === 'top' ? H * 0.3 : H * 0.7];
    const R = Math.min(W, H) * 0.14 * z * (1 + A.bass * 0.18);
    oc.lineCap = 'round';
    oc.lineWidth = Math.max(2 * dpr, Math.PI * 2 * R / n * 0.55);
    for (let i = 0; i < n; i++) {
      const vi = Math.min(vals.length - 1, i < n / 2 ? i : n - 1 - i);
      const v = vals[vi], a = i / n * Math.PI * 2 + rotAcc * 0.5 - Math.PI / 2;
      const col = ovColor(vi / vals.length, vi);
      oc.strokeStyle = col; oc.shadowColor = col;
      oc.beginPath();
      oc.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      oc.lineTo(cx + Math.cos(a) * (R + 4 * dpr + v * R * 1.3), cy + Math.sin(a) * (R + 4 * dpr + v * R * 1.3));
      oc.stroke();
    }
  } else if (mode === 'scope' || mode === 'radial') {
    const g = oc.createLinearGradient(0, 0, W, 0);
    for (let s = 0; s <= 6; s++) g.addColorStop(s / 6, ovColor(s / 6, 0));
    oc.strokeStyle = g; oc.shadowColor = ovColor(0.5, 0);
    oc.lineWidth = 2.5 * dpr * z;
    oc.lineJoin = 'round';
    const amp = S.agc ? 1.4 : S.sens;
    if (mode === 'scope') {
      const base = pos === 'top' ? H * 0.2 : pos === 'center' ? H / 2 : H * 0.8;
      oc.beginPath();
      for (let i = 0; i < 512; i++) {
        const x = i / 511 * W, y = base + (WAV[i * 4] - 128) / 128 * H * 0.22 * z * amp;
        i ? oc.lineTo(x, y) : oc.moveTo(x, y);
      }
      oc.stroke();
    } else {
      const [cx, cy] = pos === 'center' ? centerPx() : [W / 2, pos === 'top' ? H * 0.3 : H * 0.68];
      const R = Math.min(W, H) * 0.18 * z;
      for (let loop = 0; loop < 2; loop++) {
        oc.beginPath();
        for (let i = 0; i <= 256; i++) {
          const a = i / 256 * Math.PI * 2 + rotAcc * (loop ? -0.3 : 0.3);
          const w = (WAV[(i % 256) * 8] - 128) / 128 * amp;
          const r = R * (1 + loop * 0.25) + w * R * 0.55;
          const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
          i ? oc.lineTo(x, y) : oc.moveTo(x, y);
        }
        oc.stroke();
      }
    }
  } else if (mode === 'waterfall') {
    wfx.drawImage(wf, 0, -1);
    const px = wfRow.data;
    for (let i = 0; i < 256; i++) {
      const v = clamp((LOG[i] - 0.1) * 1.3, 0, 1);
      const j = Math.floor(((v * 0.8 + hue) % 1 + 1) % 1 * 255) * 3;
      px[i * 4] = PAL[j] * 255 * v; px[i * 4 + 1] = PAL[j + 1] * 255 * v; px[i * 4 + 2] = PAL[j + 2] * 255 * v;
      px[i * 4 + 3] = 255 * Math.min(1, v * 1.6);
    }
    wfx.putImageData(wfRow, 0, wf.height - 1);
    const h = H * 0.32 * z, y = pos === 'top' ? 0 : pos === 'center' ? (H - h) / 2 : H - h;
    oc.shadowBlur = 0;
    oc.imageSmoothingEnabled = true;
    if (pos === 'top') { oc.save(); oc.translate(0, h); oc.scale(1, -1); oc.drawImage(wf, 0, 0, W, h); oc.restore(); }
    else oc.drawImage(wf, 0, y, W, h);
  }
  // particles
  oc.shadowBlur = 0;
  if (S.particles && A.level > 0.55) burst(Math.round(A.level * S.partAmt * 2));
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= Math.pow(0.35, dt); p.vy *= Math.pow(0.35, dt);
    p.life -= dt * 0.7;
    if (p.life <= 0 || p.x < -20 || p.y < -20 || p.x > W + 20 || p.y > H + 20) { parts.splice(i, 1); continue; }
    oc.globalAlpha = S.ovAlpha * p.life;
    oc.fillStyle = p.c;
    oc.beginPath();
    oc.arc(p.x, p.y, p.s * (0.5 + p.life), 0, Math.PI * 2);
    oc.fill();
  }
  oc.restore();
}

/* mini spectrum in the deck */
const mini = $('mini'), mx = mini.getContext('2d');
const miniPk = new Float32Array(20);
function sizeMini() {
  const r = mini.getBoundingClientRect();
  mini.width = Math.max(40, Math.round(r.width * dpr)); mini.height = Math.max(20, Math.round(r.height * dpr));
}
let lcdColor = '#6cff8a';
function drawMini(dt) {
  const w = mini.width, h = mini.height, n = 20;
  mx.clearRect(0, 0, w, h);
  const vals = binVals(n), slot = w / n, seg = 3 * dpr;
  mx.fillStyle = lcdColor;
  for (let i = 0; i < n; i++) {
    const v = vals[i] * h;
    miniPk[i] = Math.max(v, miniPk[i] - dt * h * 0.8);
    for (let y = 0; y < v; y += seg + dpr) mx.fillRect(i * slot + 1, h - y - seg, slot - 2 * dpr, seg);
    mx.globalAlpha = 0.6;
    mx.fillRect(i * slot + 1, h - miniPk[i] - 2 * dpr, slot - 2 * dpr, 1.5 * dpr);
    mx.globalAlpha = 1;
  }
}

/* =====================================================================
   Render loop
   ===================================================================== */
const MIRRORS = ['off', 'x', 'y', 'xy', 'kal'];
const CAMMODES = ['mix', 'screen', 'colorize', 'multiply', 'edges', 'diff'];
const FBMODES = { smoke: 0, glow: 1, melt: 2 };
let T = 0, rotAcc = 0, hueBase = 0, hueKick = 0, hueKickT = 0, hue = 0, morph = 0;
let center = [0, 0], centerT = [0, 0];
let autoT = 0, beatCount = 0, last = performance.now(), fpsN = 0, fpsT = 0, fps = 0, lcdT = 0;
let shotPending = false, rec = null;
const vuL = $('vuL'), vuR = $('vuR');

function render() {
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[cur]);
  gl.viewport(0, 0, fbW, fbH);
  gl.useProgram(PS.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tSpec);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 2, gl.RED, gl.UNSIGNED_BYTE, SPEC8);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tCam);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, ftex[1 - cur]);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tPal);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, PAL8);
  const P = PS, r = S.react;
  i1(P, 'uSpec', 0); i1(P, 'uCam', 1); i1(P, 'uPrev', 2); i1(P, 'uPal', 3);
  f2(P, 'uRes', fbW, fbH);
  f1(P, 'uTime', T);
  f1(P, 'uBass', Math.min(3, A.bass * r)); f1(P, 'uMid', Math.min(3, A.mid * r)); f1(P, 'uTreb', Math.min(3, A.treb * r));
  f1(P, 'uLevel', Math.min(3, A.level * r)); f1(P, 'uBeat', A.beat * Math.min(1.5, r));
  i1(P, 'uScene', S.scene);
  f1(P, 'uSym', S.sym); f1(P, 'uZoom', S.zoom); f1(P, 'uRot', rotAcc); f1(P, 'uWarp', S.warp); f1(P, 'uDetail', S.detail);
  f1(P, 'uSpread', S.spread); f1(P, 'uHue', hue); f1(P, 'uPunch', S.punch);
  f1(P, 'uFb', Math.max(S.fb, morph * 0.95)); i1(P, 'uFbMode', FBMODES[S.fbMode] || 0);
  f1(P, 'uFbZoom', S.fbZoom); f1(P, 'uFbRot', S.fbRot); f1(P, 'uFbSway', S.fbSway); f1(P, 'uFbHue', S.fbHue);
  f2(P, 'uCenter', center[0], center[1]);
  const hasCam = VS && VS.w > 2 ? 1 : 0;
  f1(P, 'uHasCam', hasCam); f1(P, 'uCamMix', S.camMix);
  f1(P, 'uCamMirror', VS && VS.kind === 'cam' && S.camMirror ? 1 : 0); f1(P, 'uCamKal', S.camKal ? 1 : 0);
  f1(P, 'uCamAspect', hasCam ? VS.w / VS.h : 16 / 9); i1(P, 'uCamMode', Math.max(0, CAMMODES.indexOf(S.camMode)));
  f2(P, 'uCamTexel', hasCam ? 1 / VS.w : 0.001, hasCam ? 1 / VS.h : 0.001);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, W, H);
  gl.useProgram(PP.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ftex[cur]);
  const Q = PP;
  i1(Q, 'uTex', 0);
  f2(Q, 'uRes', W, H); f1(Q, 'uTime', T); f1(Q, 'uBeat', A.beat * Math.min(1.5, r));
  f1(Q, 'uChroma', S.chroma); f1(Q, 'uGlow', S.glow); f1(Q, 'uPixel', S.pixel > 1 ? S.pixel * dpr : 1);
  f1(Q, 'uPoster', S.poster); f1(Q, 'uInvert', S.invert); f1(Q, 'uScan', S.scan); f1(Q, 'uGrain', S.grain);
  f1(Q, 'uVig', S.vig); f1(Q, 'uBright', S.bright); f1(Q, 'uContrast', S.contrast); f1(Q, 'uSat', S.sat);
  f1(Q, 'uHue', S.postHue); f1(Q, 'uFlash', S.flash); i1(Q, 'uMirror', Math.max(0, MIRRORS.indexOf(S.mirror)));
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  cur = 1 - cur;
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000));
  last = now;
  resize();
  analyze(dt, now / 1000);
  // colour offsets
  hueBase += dt * S.hueCycle;
  hueKick += (hueKickT - hueKick) * (1 - Math.exp(-dt * 6));
  const hr = { bass: A.bass, mid: A.mid, treb: A.treb, level: A.level, pitch: A.centroid * 3, motion: A.motion }[S.hueReact] || 0;
  hue = hueBase + hueKick + hr * S.hueAmt * 0.35;
  updatePalette(dt);
  // motion
  T += dt * S.speed * (1 + A.level * S.react * 0.8);
  rotAcc += dt * S.rotSpeed * (1 + A.bass * S.react * 0.6);
  center[0] += (centerT[0] - center[0]) * (1 - Math.exp(-dt * 8));
  center[1] += (centerT[1] - center[1]) * (1 - Math.exp(-dt * 8));
  morph = Math.max(0, morph - dt / 1.4);
  if (S.auto) { autoT += dt; if (!S.autoBeat && autoT > S.autoSec) autopilotStep(); if (S.autoBeat && autoT > S.autoSec + 6) autopilotStep(); }
  uploadCam();
  render();
  drawOverlay(dt);
  if (shotPending) { shotPending = false; snapshotNow(); }
  if (rec) { rec.x.drawImage(glc, 0, 0, rec.c.width, rec.c.height); rec.x.drawImage(ovc, 0, 0, rec.c.width, rec.c.height); }
  drawMini(dt);
  fpsN++; fpsT += dt;
  if (fpsT > 0.5) { fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
  lcdT += dt;
  if (lcdT > 0.2) { lcdT = 0; updateLCD(); }
  vuL.style.transform = `scaleX(${clamp(A.level * 0.8, 0, 1)})`;
  vuR.style.transform = `scaleX(${clamp(A.bass * 0.8, 0, 1)})`;
  if (paneId === 'ceq') for (let i = 0; i < 10; i++) { const m = $('cm' + i); if (m) m.style.height = clamp(A.bands[i] * S.ceq[i] * 50, 0, 97) + '%'; }
}

/* =====================================================================
   Looks: presets, chaos, autopilot
   ===================================================================== */
function applyLook(src, name) {
  const look = merge({}, DEF, LOOK_KEYS);
  if (typeof src.palette === 'string' && Object.prototype.hasOwnProperty.call(PALETTES, src.palette) && !src.stops) look.stops = PALETTES[src.palette].slice();
  merge(look, src, LOOK_KEYS);
  Object.assign(S, look);
  morph = 1;
  $('tPreset').textContent = name;
  refreshPane();
  save();
}
function loadPreset(i) {
  const n = PRESETS.length;
  S.preset = ((i % n) + n) % n;
  applyLook(PRESETS[S.preset].s, PRESETS[S.preset].n);
}
let chaosN = 0;
function chaos() {
  const r = Math.random, pick = a => a[Math.floor(r() * a.length)];
  const pal = pick(Object.keys(PALETTES).filter(p => p !== 'Mono glow'));
  let scene = Math.floor(r() * SCENES.length);
  if (scene === 9 && !VS) scene = 2;
  applyLook({
    scene, palette: pal, sym: pick([0, 0, 0, 3, 4, 5, 6, 8, 10, 12, 16]), zoom: +(0.6 + r() * 1.4).toFixed(2),
    rotSpeed: +((r() - 0.5) * 0.8).toFixed(2), warp: +(r() * 1.2).toFixed(2), detail: +(0.5 + r() * 1.8).toFixed(2),
    spread: +(0.4 + r() * 2).toFixed(2), hueCycle: +((r() - 0.5) * 0.3).toFixed(3), hueReact: pick(['beat', 'beat', 'bass', 'level', 'treb', 'mid', 'pitch']), hueAmt: +(r() * 0.9).toFixed(2),
    fb: +(0.5 + r() * 0.45).toFixed(2), fbZoom: +(0.98 + r() * 0.08).toFixed(3), fbRot: +((r() - 0.5) * 0.06).toFixed(3), fbSway: +(r() * 1.5).toFixed(2),
    fbHue: +((r() - 0.5) * 0.08).toFixed(3), fbMode: pick(['smoke', 'smoke', 'glow', 'melt']), glow: +(r() * 1.2).toFixed(2), chroma: +(r() * 1.2).toFixed(2),
    mirror: pick(['off', 'off', 'off', 'x', 'xy', 'kal']), pixel: r() < 0.1 ? 2 + Math.floor(r() * 8) : 1, poster: r() < 0.1 ? 3 + Math.floor(r() * 6) : 0,
    invert: r() < 0.05 ? 1 : 0, scan: r() < 0.15 ? 0.5 : 0, ov: pick(['none', 'none', 'bars', 'mirror', 'circle', 'scope', 'radial', 'dots', 'waterfall']),
    ovColor: pick(['palette', 'palette', 'coloreq', 'white']), particles: r() < 0.7, colorMode: r() < 0.15 ? 'coloreq' : r() < 0.1 ? 'rainbow' : 'gradient'
  }, 'Chaos #' + (++chaosN));
}
function autopilotStep() {
  autoT = 0;
  if (S.autoWhat === 'chaos') chaos();
  else if (S.autoWhat === 'shuffle') { let i; do { i = Math.floor(Math.random() * PRESETS.length); } while (i === S.preset && PRESETS.length > 1); loadPreset(i); }
  else loadPreset(S.preset + 1);
}
function lookCode() {
  const look = merge({}, S, LOOK_KEYS);
  return 'VZX1:' + btoa(unescape(encodeURIComponent(JSON.stringify(look))));
}
function readCode(code) {
  const m = String(code).trim().match(/^VZX1:([A-Za-z0-9+/=]+)$/);
  if (!m) throw new Error('bad');
  return JSON.parse(decodeURIComponent(escape(atob(m[1]))));
}

/* =====================================================================
   Playlist and transport
   ===================================================================== */
const PL = { list: [], idx: -1 };
const curEl = () => (PL.list[PL.idx] && PL.list[PL.idx].video ? vidEl : audEl);
function addFiles(files) {
  const before = PL.list.length;
  let art = null;
  for (const f of files) {
    if (/^image\//.test(f.type)) { art = f; continue; }
    if (!/^(audio|video)\//.test(f.type) && !/\.(mp3|wav|ogg|oga|flac|m4a|aac|opus|webm|mp4|mov|mkv)$/i.test(f.name)) continue;
    PL.list.push({ name: f.name.replace(/\.[^.]+$/, ''), url: URL.createObjectURL(f), video: /^video\//.test(f.type) || /\.(mp4|mov|mkv)$/i.test(f.name) });
  }
  if (art) loadArt(art);
  renderPlaylist();
  if (PL.list.length > before) {
    if (VZA.kind !== 'file' || curEl().paused) playIdx(before);
    toast(`${PL.list.length - before} added to the playlist`);
  } else if (!art) toast('Those files are not music, video or pictures this browser can play');
}
function playIdx(i, auto = false) {
  if (!PL.list.length) return;
  PL.idx = ((i % PL.list.length) + PL.list.length) % PL.list.length;
  const t = PL.list[PL.idx], el = t.video ? vidEl : audEl, other = t.video ? audEl : vidEl;
  other.pause();
  VZA.useElement(el);
  VZA.setVolume(S.volume);
  el.src = t.url;
  el.play().catch(() => toast('This file could not be played'));
  const keepVisual = auto && VS && (VS.kind === 'cam' || VS.kind === 'art');
  if (t.video && !keepVisual) { stopCam(true); setVisual({ kind: 'video', el: vidEl }); if (S.camMix < 0.3) S.camMix = 0.6; }
  else if (VS && VS.kind === 'video') setVisual(null);
  setTitle(t.name);
  renderPlaylist();
  updateStatus();
}
function nextTrack(dir = 1, auto = false) {
  if (!PL.list.length) { toast('The playlist is empty. Add music or video with Files.'); return; }
  if (auto && S.repeat === 'one') return playIdx(PL.idx, true);
  if (S.shuffle && PL.list.length > 1) { let i; do { i = Math.floor(Math.random() * PL.list.length); } while (i === PL.idx); return playIdx(i, auto); }
  if (auto && S.repeat === 'off' && PL.idx + dir >= PL.list.length) { stopAll(); return; }
  playIdx(PL.idx + dir, auto);
}
for (const el of [audEl, vidEl]) el.addEventListener('ended', () => nextTrack(1, true));
function startDemo() {
  VZA.useDemo();
  audEl.pause(); vidEl.pause();
  if (VS && VS.kind === 'video') setVisual(null);
  setTitle('VizMaxx demo groove · 124 BPM · synthesised live');
  updateStatus();
}
async function startMic() {
  if (!CAN.mic) { toast(BLOCKED_MSG, 6000); return; }
  try {
    await VZA.useMic();
    audEl.pause(); vidEl.pause();
    setTitle('Live microphone · make some noise');
    toast('Mic on. It is analysed only and never played back.');
  } catch (e) { mediaError(e, 'Microphone'); }
  updateStatus();
}
let sysPending = 0;
function startSys() {
  if (!HAS_SYS) { toast('Phone audio works in the VizMaxx Android app.', 4000); return; }
  if (sysPending && performance.now() - sysPending < 15000) return; // the consent screen is already up
  sysPending = performance.now();
  toast('Android will ask to record or share your screen. VizMaxx uses only the sound, never the picture.', 7000);
  try { ANDROID.startSystemAudio(); } catch (e) { sysPending = 0; toast('Phone audio could not start.'); }
}
// the Android app reports how phone audio is going
window.vzSys = (state, detail) => {
  sysPending = 0;
  if (state === 'on') {
    if (VZA.kind !== 'system') VZA.useExternal('system', () => { try { ANDROID.stopSystemAudio(); } catch (e) { /* app gone */ } });
    audEl.pause(); vidEl.pause();
    if (VS && VS.kind === 'video') setVisual(null);
    sysQuiet = 0; sysHinted = false; sysEqTick = 0;
    setTitle("Phone audio · play music in any app and it drives the trip");
    toast('Phone audio is on. Play music in any app, then come back. Stop it here or from the notification.', 6000);
  } else if (state === 'off' || state === 'error') {
    if (VZA.kind === 'system') { VZA.release(); setTitle('Ghost signal: pick a source to start the trip'); }
    if (state === 'error') toast(detail === 'mix' ? 'This phone does not let apps listen to its sound output. Use the mic instead.' : 'Phone audio could not start. Try again, or use the mic.', 6000);
  } else if (state === 'denied') {
    toast(detail === 'mic' ? 'Phone audio needs the microphone/audio permission. Allow it in Android settings, then try again.' : 'Sharing was cancelled, so phone audio is off. VizMaxx would only use the sound.', 6000);
  }
  updateStatus();
};
function stopAll() {
  if (VZA.kind === 'file') { const el = curEl(); el.pause(); el.currentTime = 0; }
  VZA.stop();
  if (VS && VS.kind === 'video') setVisual(null);
  setTitle('Ghost signal: pick a source to start the trip');
  updateStatus();
}
function isPlaying() {
  const k = VZA.kind;
  if (k === 'file') return !curEl().paused;
  if (k === 'demo') return VZA.running;
  return k === 'mic' || k === 'system';
}
function playPause() {
  const k = VZA.kind;
  if (k === 'file') { const el = curEl(); if (el.paused) { VZA.resume(); el.play().catch(() => {}); } else el.pause(); }
  else if (k === 'demo') { if (VZA.running) VZA.suspend(); else VZA.resume(); }
  else if (k === 'mic' || k === 'system') stopAll();
  else if (PL.list.length) playIdx(Math.max(0, PL.idx));
  else startDemo();
  setTimeout(updateStatus, 60);
}
function setTitle(s) {
  const t = $('tTitle');
  if (t.textContent === s) return;
  t.textContent = s;
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
}
function renderPlaylist() {
  const ol = $('tracks');
  if (!PL.list.length) { ol.innerHTML = '<li class="empty">No tracks yet. Add files or drop them here.</li>'; return; }
  ol.innerHTML = PL.list.map((t, i) => `<li data-i="${i}"${i === PL.idx ? ' class="on"' : ''}><span>${esc(t.name)}</span><button data-del="${i}" aria-label="Remove ${esc(t.name)}">✕</button></li>`).join('');
}
$('tracks').addEventListener('click', e => {
  const d = e.target.closest('[data-del]');
  if (d) {
    const i = +d.dataset.del;
    const [t] = PL.list.splice(i, 1);
    if (i === PL.idx) { stopAll(); PL.idx = -1; } else if (i < PL.idx) PL.idx--;
    URL.revokeObjectURL(t.url);
    renderPlaylist();
    return;
  }
  const li = e.target.closest('[data-i]');
  if (li) playIdx(+li.dataset.i);
});
$('bClear').onclick = () => { if (VZA.kind === 'file') stopAll(); PL.list.forEach(t => URL.revokeObjectURL(t.url)); PL.list = []; PL.idx = -1; renderPlaylist(); };

const fmtTime = s => { s = Math.max(0, Math.floor(s || 0)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
let seeking = false;
function updateLCD() {
  const k = VZA.kind;
  let time = 0, dur = 0;
  if (k === 'file') { const el = curEl(); time = el.currentTime; dur = el.duration || 0; }
  else if (k) time = (performance.now() - VZA.started) / 1000;
  $('tTime').textContent = fmtTime(time);
  const seek = $('seek');
  if (!seeking) { seek.value = dur ? Math.round(time / dur * 1000) : 0; setFill(seek); }
  seek.disabled = !dur;
  const vidPlaying = k === 'file' && curEl() === vidEl;
  const aSrc = k === 'file' ? (vidPlaying ? 'VIDEO' : 'MUSIC') : k === 'mic' ? 'MIC' : k === 'system' ? 'PHONE' : k === 'demo' ? 'DEMO' : '';
  const vSrc = VS ? (VS.kind === 'art' ? 'ART' : VS.kind === 'cam' ? 'CAM' : vidPlaying ? '' : 'VIDEO') : '';
  $('tSrc').textContent = [aSrc, vSrc].filter(Boolean).join('+') || 'GHOST';
  $('tBpm').textContent = A.bpm ? Math.round(A.bpm) + ' BPM' : '--- BPM';
  $('tFps').textContent = fps + ' FPS';
  const playing = isPlaying();
  const use = $('bPlay').querySelector('use');
  const want = playing ? '#i-pause' : '#i-play';
  if (use.getAttribute('href') !== want) use.setAttribute('href', want);
  if (rec) $('recLbl').textContent = fmtTime((performance.now() - rec.t0) / 1000);
}
function updateStatus() {
  const k = VZA.kind;
  const on = { mic: k === 'mic', sys: k === 'system', cam: !!VS && VS.kind === 'cam', file: k === 'file', art: !!VS && VS.kind === 'art', demo: k === 'demo' };
  document.querySelectorAll('.src').forEach(b => { b.classList.toggle('on', !!on[b.dataset.src]); b.setAttribute('aria-pressed', on[b.dataset.src] ? 'true' : 'false'); });
  $('bShuf').setAttribute('aria-pressed', S.shuffle ? 'true' : 'false');
  $('bRep').setAttribute('aria-pressed', S.repeat !== 'off' ? 'true' : 'false');
  $('bRep').dataset.mode = S.repeat;
  $('bRep').title = 'Repeat: ' + { all: 'whole playlist', one: 'this track', off: 'off' }[S.repeat];
  if (paneId === 'input') refreshPane();
  updateLCD();
}

/* =====================================================================
   Snapshot and recording
   ===================================================================== */
let downloads = null;
try { if (window.claude && window.claude.use) window.claude.use('downloads').then(d => { downloads = d; }).catch(() => {}); } catch (e) { /* not in Claude */ }
const blobB64 = b => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).slice(String(r.result).indexOf(',') + 1));
  r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});
async function saveAndroid(name, blob) {
  const id = ANDROID.beginSave(name, blob.type || 'application/octet-stream');
  if (!id) throw new Error('no space');
  try {
    const CH = 512 * 1024;
    for (let o = 0; o < blob.size; o += CH) {
      if (!ANDROID.writeChunk(id, await blobB64(blob.slice(o, o + CH)))) throw new Error('write failed');
    }
    const where = ANDROID.finishSave(id);
    if (!where) throw new Error('finish failed');
    return where;
  } catch (e) { try { ANDROID.abortSave(id); } catch (e2) { /* gone */ } throw e; }
}
async function saveBlob(name, blob) {
  if (ANDROID && ANDROID.beginSave) {
    try { toast('Saved to ' + await saveAndroid(name, blob), 3500); } catch (e) { toast('Could not save ' + name + '. Is the phone storage full?', 5000); }
    return;
  }
  if (downloads) {
    try { await downloads.save({ filename: name, data: blob }); toast('Saved ' + name); return; }
    catch (e) { if (e && e.code === 'declined') { toast('Save cancelled'); return; } }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Saved ' + name);
}
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
function snapshotNow() {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.drawImage(glc, 0, 0);
  x.drawImage(ovc, 0, 0);
  c.toBlob(b => b && saveBlob(`vizmaxx-${stamp()}.png`, b), 'image/png');
}
function toggleRec() {
  if (rec) { rec.mr.stop(); return; }
  if (!window.MediaRecorder) { toast('This browser cannot record video'); return; }
  const c = document.createElement('canvas');
  const sc = Math.min(1, 1920 / W);
  c.width = Math.round(W * sc / 2) * 2; c.height = Math.round(H * sc / 2) * 2;
  const x = c.getContext('2d');
  const stream = c.captureStream(30);
  if (VZA.kind) { try { VZA.recStream().getAudioTracks().forEach(t => stream.addTrack(t)); } catch (e) { /* no audio */ } }
  const types = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  const mimeType = types.find(t => MediaRecorder.isTypeSupported(t)) || '';
  let mr;
  try { mr = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 8e6 } : undefined); } catch (e) { toast('Recording is not available here'); return; }
  const chunks = [];
  mr.ondataavailable = e => e.data.size && chunks.push(e.data);
  mr.onstop = () => {
    const type = mr.mimeType || mimeType || 'video/webm';
    const blob = new Blob(chunks, { type });
    rec = null;
    $('bRec').classList.remove('recording');
    $('recLbl').textContent = 'Rec';
    saveBlob(`vizmaxx-${stamp()}.${/mp4/.test(type) ? 'mp4' : 'webm'}`, blob);
  };
  mr.start(500);
  rec = { mr, c, x, t0: performance.now() };
  $('bRec').classList.add('recording');
  toast('Recording. Press Rec again to stop and save.');
}

/* =====================================================================
   Control room UI
   ===================================================================== */
let paneId = 'scene';
const FMT = {
  x: v => (+v).toFixed(2) + '×', x3: v => (+v).toFixed(3) + '×', n3: v => (+v).toFixed(3), pct: v => Math.round(v * 100) + '%',
  sym: v => v < 2 ? 'Off' : v, deg: v => Math.round(v * 180 / Math.PI) + '°', pxl: v => v <= 1 ? 'Off' : v + ' px',
  post: v => v < 2 ? 'Off' : v + ' levels', sec: v => v + ' s'
};
function fmtVal(r, v) {
  if (r.f) return FMT[r.f](v);
  return r.st >= 1 ? String(Math.round(v)) : (+v).toFixed(2);
}
function setFill(el) {
  const min = +el.min || 0, max = +el.max || 100;
  el.style.setProperty('--f', ((el.value - min) / (max - min) * 100) + '%');
}
const section = l => `<h3 class="sec">${l}</h3>`;
function rowHTML(r) {
  if (r.t === 'h') return section(r.l);
  if (r.t === 'note') return `<p class="exp">${r.l}</p>`;
  if (r.t === 'btns') return `<div class="btnrow">${r.b.map(([a, l]) => `<button class="btn" data-act="${a}">${l}</button>`).join('')}</div>`;
  if (r.t && CUSTOM[r.t]) return CUSTOM[r.t]();
  const k = r.k, v = S[k];
  if (r.t === 'sel') return `<label class="ctl"><span class="nm">${r.l}</span><select id="c-${k}" data-k="${k}">${r.o.map(([val, l]) => `<option value="${val}"${val === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  if (r.t === 'chk') return `<label class="ctl chk"><span class="nm">${r.l}</span><input type="checkbox" id="c-${k}" data-k="${k}"${v ? ' checked' : ''}></label>`;
  if (r.t === 'color') return `<label class="ctl"><span class="nm">${r.l}</span><input type="color" id="c-${k}" data-k="${k}" value="${v}"></label>`;
  return `<label class="ctl"><span class="nm">${r.l}</span><output id="o-${k}">${fmtVal(r, v)}</output><input type="range" id="c-${k}" data-k="${k}" min="${r.min}" max="${r.max}" step="${r.st}" value="${v}"></label>`;
}
const vslider = (attrs, val, min, max, st, label, extra = '') =>
  `<div class="vs">${extra}<input type="range" ${attrs} min="${min}" max="${max}" step="${st}" value="${val}" aria-label="${label}"></div>`;
const CUSTOM = {
  scenes: () => `<div class="grid">${SCENES.map((n, i) => `<button class="chip${S.scene === i ? ' on' : ''}" data-scene="${i}"><kbd>${SCENE_KEYS[i]}</kbd>${n}</button>`).join('')}</div>`,
  palettes: () => `<div class="pals">${Object.entries(PALETTES).map(([n, c]) => `<button class="pal${S.palette === n && S.colorMode === 'gradient' ? ' on' : ''}" data-pal="${n}"><i style="background:linear-gradient(90deg,${c.join(',')},${c[0]})"></i><span>${n}</span></button>`).join('')}</div>`,
  stops: () => `<div class="ctl"><span class="nm">Edit the gradient</span><span></span><div class="stops" style="grid-column:1/-1;margin-top:6px">${S.stops.map((c, i) => `<input type="color" data-stop="${i}" value="${c}" aria-label="Gradient colour ${i + 1}">`).join('')}</div></div>`,
  ceq: () => `
    <p class="exp">Every band of the music paints its own colour. A band glows as brightly as that part of the sound plays, times its slider, so turning a band down drops its colour from the visuals.</p>
    <label class="ctl chk"><span class="nm">Paint the visuals with the colour EQ</span><input type="checkbox" data-ceqon${S.colorMode === 'coloreq' ? ' checked' : ''}></label>
    <div class="eqb">${S.ceq.map((v, i) => `<div class="band">${vslider(`data-ceq="${i}"`, v, 0, 2, 0.01, EQ_LABELS[i] + ' Hz colour level', `<i class="meter" id="cm${i}" style="--c:${S.ceqColors[i]}"></i>`)}<span class="bl">${EQ_LABELS[i]}</span><input type="color" data-ceqc="${i}" value="${S.ceqColors[i]}" aria-label="${EQ_LABELS[i]} Hz colour"></div>`).join('')}</div>
    <h3 class="sec">Band colours</h3>
    <div class="btnrow">${Object.keys(CEQ_SETS).map(n => `<button class="btn" data-ceqset="${n}">${n}</button>`).join('')}<button class="btn" data-act="ceqfrompal">From palette</button><button class="btn" data-act="ceqrand">Random</button></div>
    <h3 class="sec">Levels</h3>
    <div class="btnrow"><button class="btn" data-act="ceqflat">All 100%</button><button class="btn" data-act="ceqbass">Bass heavy</button><button class="btn" data-act="ceqhigh">Sparkle</button><button class="btn" data-act="ceqvee">Smile</button></div>
    <h3 class="sec">Visualizer</h3>
    <div class="btnrow"><button class="btn${S.ovColor === 'coloreq' ? ' on' : ''}" data-act="ceqbars">Colour the visualizer bars by band</button></div>`,
  eq: () => `
    <label class="ctl chk"><span class="nm">Equalizer on</span><input type="checkbox" id="c-eqOn" data-k="eqOn"${S.eqOn ? ' checked' : ''}></label>
    <canvas id="eqCurve" class="curve" aria-label="Equalizer response curve"></canvas>
    <div class="eqb">
      <div class="band pre">${vslider('data-pre', S.preamp, -12, 12, 0.5, 'Preamp', '<i class="zero"></i>')}<span class="bl">Pre</span><output id="eqo-p">${fmtDb(S.preamp)}</output></div>
      ${S.eq.map((v, i) => `<div class="band">${vslider(`data-eq="${i}"`, v, -12, 12, 0.5, EQ_LABELS[i] + ' Hz', '<i class="zero"></i>')}<span class="bl">${EQ_LABELS[i]}</span><output id="eqo-${i}">${fmtDb(v)}</output></div>`).join('')}
    </div>
    <h3 class="sec">Presets</h3>
    <div class="btnrow">${Object.keys(EQ_PRESETS).map(n => `<button class="btn" data-eqp="${n}">${n}</button>`).join('')}</div>
    <p class="exp">Shapes the sound you hear from files and the demo, and what the visuals react to. The mic goes through it too, so you can make the visuals follow just the bass or just the vocals.</p>`,
  inputs: () => {
    const k = VZA.kind, vk = VS && VS.kind;
    return `<div class="btnrow">
      ${HAS_SYS ? `<button class="btn${k === 'system' ? ' hot' : ''}" data-in="sys">${k === 'system' ? 'Stop phone audio' : 'Phone audio'}</button>` : ''}
      <button class="btn${k === 'mic' ? ' hot' : ''}" data-in="mic">${k === 'mic' ? 'Stop mic' : 'Start mic'}</button>
      <button class="btn${vk === 'cam' ? ' hot' : ''}" data-in="cam">${vk === 'cam' ? 'Stop camera' : 'Start camera'}</button>
      ${vk === 'cam' ? '<button class="btn" data-in="flip">Switch camera</button>' : ''}
      <button class="btn${k === 'file' ? ' hot' : ''}" data-in="file">Open music or video</button>
      <button class="btn${vk === 'art' ? ' hot' : ''}" data-in="art">Load a picture</button>
      ${vk === 'art' ? '<button class="btn" data-in="noart">Remove picture</button>' : ''}
      <button class="btn${k === 'demo' ? ' hot' : ''}" data-in="demo">${k === 'demo' ? 'Stop demo' : 'Demo track'}</button>
    </div>${HAS_SYS ? '<p class="exp">Phone audio listens to music from any other app on this phone, such as a music player or a video app. Android asks once each time you start it, and shows a notification with a Stop button while it listens. Only the sound is used.</p>' : ''}${CAN.cam && CAN.mic ? '' : `<p class="exp">${BLOCKED_MSG}</p>`}`;
  },
  presets: () => `<div class="grid">${PRESETS.map((p, i) => `<button class="chip${S.preset === i && $('tPreset').textContent === p.n ? ' on' : ''}" data-preset="${i}">${p.n}</button>`).join('')}</div>
    ${userPresets.length ? section('Your presets') + `<div class="ulist">${userPresets.map((p, i) => `<div class="urow"><button class="chip" data-upreset="${i}">${esc(p.n)}</button><button class="ib" data-delp="${i}" aria-label="Delete ${esc(p.n)}" title="Delete">✕</button></div>`).join('')}</div>` : ''}`,
  save: () => `${section('Save and share')}
    <div class="ctl"><span class="nm">Save the current look</span><span></span><div class="saverow"><input type="text" id="pName" maxlength="40" placeholder="My trip" aria-label="Preset name"><button class="btn" data-act="psave">Save</button></div></div>
    <div class="btnrow"><button class="btn" data-act="pcopy">Copy look code</button></div>
    <div class="ctl"><span class="nm">Load a look code</span><span></span><div style="grid-column:1/-1;margin-top:6px"><textarea id="pCode" placeholder="Paste a code that starts with VZX1:" aria-label="Look code"></textarea><button class="btn" data-act="pload" style="margin-top:6px">Load code</button></div></div>`,
  about: () => `${section('About')}<p class="exp">${ANDROID
    ? 'VizMaxx runs entirely on this phone. Nothing you play, film or load leaves it. Snapshots go to Pictures/VizMaxx and recordings to Movies/VizMaxx. Settings and your presets are remembered on this device.'
    : 'VizMaxx runs entirely in your browser. Nothing you play, film or load leaves your device. Mic and camera need the page in its own browser tab; music, video, pictures and the demo work everywhere. Settings and your presets are remembered on this device.'}</p>`
};
const fmtDb = v => (v > 0 ? '+' : '') + (+v).toFixed(1);

function renderTabs() {
  $('tabs').innerHTML = TABS.map(t => `<button class="tab" role="tab" id="tab-${t.id}" data-tab="${t.id}" aria-selected="${t.id === paneId}">${t.name}</button>`).join('');
}
function refreshPane() {
  if ($('drawer').classList.contains('closed')) return;
  const pane = $('pane'), st = pane.scrollTop;
  const tab = TABS.find(t => t.id === paneId);
  const typed = {};
  pane.querySelectorAll('input[type=text], textarea').forEach(el => { if (el.id) typed[el.id] = el.value; });
  pane.innerHTML = tab.rows.map(rowHTML).join('');
  for (const id in typed) { const el = $(id); if (el) el.value = typed[id]; }
  pane.querySelectorAll('input[type=range]').forEach(setFill);
  pane.scrollTop = st;
  if (paneId === 'eq') drawCurve();
}
function showTab(id) {
  paneId = id;
  renderTabs();
  $('pane').scrollTop = 0;
  refreshPane();
}
function drawCurve() {
  const c = $('eqCurve');
  if (!c) return;
  const r = c.getBoundingClientRect();
  c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
  const x = c.getContext('2d'), w = c.width, h = c.height, n = 160;
  const fr = new Float32Array(n);
  for (let i = 0; i < n; i++) fr[i] = 20 * Math.pow(1000, i / (n - 1));
  let mag;
  try { mag = VZA.response(fr); } catch (e) { return; }
  x.clearRect(0, 0, w, h);
  x.strokeStyle = 'rgba(255,255,255,.15)'; x.lineWidth = 1;
  x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke();
  const css = getComputedStyle(document.body);
  x.strokeStyle = css.getPropertyValue('--lcdi').trim() || '#6cff8a';
  x.lineWidth = 2.5 * dpr;
  x.shadowBlur = 8 * dpr; x.shadowColor = x.strokeStyle;
  x.beginPath();
  for (let i = 0; i < n; i++) {
    const db = 20 * Math.log10(mag[i] || 1e-6) + (S.eqOn ? S.preamp : 0);
    const y = h / 2 - clamp(db / 18, -1, 1) * h * 0.45, px = i / (n - 1) * w;
    i ? x.lineTo(px, y) : x.moveTo(px, y);
  }
  x.stroke();
}

function onSet(k) {
  switch (k) {
    case 'skin': applySkin(); break;
    case 'panelAlpha': document.body.style.setProperty('--pa', S.panelAlpha); break;
    case 'eqOn': VZA.setEQOn(S.eqOn); drawCurve(); break;
    case 'colorMode': case 'ov': case 'ovColor': if (paneId === 'color' || paneId === 'ceq') refreshPane(); break;
    case 'auto': autoT = 0; toast(S.auto ? 'Autopilot on' : 'Autopilot off'); break;
    case 'agc': for (const key in AG) AG[key] = 0.1; break;
  }
  save();
}
function applySkin() {
  document.body.dataset.skin = S.skin;
  const css = getComputedStyle(document.body);
  accent = css.getPropertyValue('--acc').trim() || '#00e5ff';
  lcdColor = css.getPropertyValue('--lcdi').trim() || '#6cff8a';
  drawCurve();
}

const pane = $('pane');
pane.addEventListener('input', e => {
  const el = e.target, d = el.dataset;
  if (d.k) {
    const r = ROWS[d.k] || {};
    if (el.type === 'range') { S[d.k] = parseFloat(el.value); const o = $('o-' + d.k); if (o) o.textContent = fmtVal(r, S[d.k]); setFill(el); }
    else if (el.type === 'color') S[d.k] = el.value;
    else return;
    onSet(d.k);
  } else if (d.ceq !== undefined) { S.ceq[+d.ceq] = parseFloat(el.value); setFill(el); save(); }
  else if (d.ceqc !== undefined) { S.ceqColors[+d.ceqc] = el.value; const m = $('cm' + d.ceqc); if (m) m.style.setProperty('--c', el.value); save(); }
  else if (d.eq !== undefined) { const i = +d.eq; S.eq[i] = parseFloat(el.value); VZA.setEQ(i, S.eq[i]); $('eqo-' + i).textContent = fmtDb(S.eq[i]); setFill(el); drawCurve(); save(); }
  else if (d.pre !== undefined) { S.preamp = parseFloat(el.value); VZA.setPreamp(S.preamp); $('eqo-p').textContent = fmtDb(S.preamp); setFill(el); drawCurve(); save(); }
  else if (d.stop !== undefined) {
    S.stops[+d.stop] = el.value; S.palette = 'Custom'; S.colorMode = 'gradient';
    const sel = $('c-colorMode'); if (sel) sel.value = 'gradient';
    pane.querySelectorAll('.pal.on').forEach(p => p.classList.remove('on'));
    save();
  }
});
pane.addEventListener('change', e => {
  const el = e.target, d = el.dataset;
  if (d.k && (el.tagName === 'SELECT' || el.type === 'checkbox')) {
    S[d.k] = el.type === 'checkbox' ? el.checked : el.value;
    onSet(d.k);
  } else if (d.ceqon !== undefined) {
    S.colorMode = el.checked ? 'coloreq' : 'gradient';
    toast(el.checked ? 'Colour EQ is painting the visuals' : 'Back to the gradient palette');
    save();
  }
});
pane.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.scene !== undefined) { S.scene = +d.scene; morph = 0.6; refreshPane(); save(); }
  else if (d.pal) { S.palette = d.pal; S.stops = PALETTES[d.pal].slice(); S.colorMode = 'gradient'; refreshPane(); save(); }
  else if (d.ceqset) { S.ceqColors = CEQ_SETS[d.ceqset].slice(); refreshPane(); save(); }
  else if (d.eqp) { S.eq = EQ_PRESETS[d.eqp].slice(); VZA.setEQAll(S.eq); refreshPane(); save(); toast('Equalizer: ' + d.eqp); }
  else if (d.preset !== undefined) loadPreset(+d.preset);
  else if (d.upreset !== undefined) { const p = userPresets[+d.upreset]; if (p) applyLook(p.s, p.n); }
  else if (d.delp !== undefined) { const [p] = userPresets.splice(+d.delp, 1); store.set('presets', userPresets); refreshPane(); if (p) toast('Deleted ' + p.n); }
  else if (d.in) {
    const k = VZA.kind, vk = VS && VS.kind;
    if (d.in === 'sys') k === 'system' ? stopAll() : startSys();
    else if (d.in === 'mic') k === 'mic' ? stopAll() : startMic();
    else if (d.in === 'cam') vk === 'cam' ? stopCam() : startCam();
    else if (d.in === 'flip') flipCam();
    else if (d.in === 'file') $('fileIn').click();
    else if (d.in === 'art') $('imgIn').click();
    else if (d.in === 'noart') { setVisual(null); updateStatus(); }
    else if (d.in === 'demo') k === 'demo' ? stopAll() : startDemo();
  }
  else if (d.act) act(d.act);
});
function act(a) {
  const r = Math.random;
  switch (a) {
    case 'center': centerT = [0, 0]; break;
    case 'chaos': chaos(); break;
    case 'fresh': clearTrails(); break;
    case 'help': $('help').hidden = false; break;
    case 'reset':
      Object.assign(S, copyDef());
      VZA.setEQAll(S.eq); VZA.setPreamp(S.preamp); VZA.setEQOn(S.eqOn); VZA.setVolume(S.volume);
      $('vol').value = S.volume; setFill($('vol'));
      document.body.style.setProperty('--pa', S.panelAlpha);
      applySkin(); loadPreset(0); updateStatus();
      toast('Everything is back to the defaults');
      break;
    case 'ceqflat': S.ceq = S.ceq.map(() => 1); refreshPane(); save(); break;
    case 'ceqbass': S.ceq = [2, 1.8, 1.5, 1.1, 0.8, 0.6, 0.5, 0.4, 0.3, 0.3]; refreshPane(); save(); break;
    case 'ceqhigh': S.ceq = [0.3, 0.3, 0.4, 0.5, 0.7, 1, 1.4, 1.8, 2, 2]; refreshPane(); save(); break;
    case 'ceqvee': S.ceq = [2, 1.6, 1.1, 0.6, 0.3, 0.3, 0.6, 1.1, 1.6, 2]; refreshPane(); save(); break;
    case 'ceqrand': S.ceqColors = S.ceqColors.map(() => '#' + hsv(r(), 0.7 + r() * 0.3, 1).map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('')); refreshPane(); save(); break;
    case 'ceqfrompal': S.ceqColors = S.ceqColors.map((_, i) => { const j = Math.floor(i / 10 * 255) * 3; return '#' + [PALT[j], PALT[j + 1], PALT[j + 2]].map(x => Math.round(clamp(x, 0, 1) * 255).toString(16).padStart(2, '0')).join(''); }); refreshPane(); save(); break;
    case 'ceqbars': S.ovColor = S.ovColor === 'coloreq' ? 'palette' : 'coloreq'; if (S.ov === 'none') S.ov = 'bars'; refreshPane(); save(); break;
    case 'psave': {
      const name = ($('pName').value || '').trim() || 'My trip ' + (userPresets.length + 1);
      userPresets.push({ n: name.slice(0, 40), s: merge({}, S, LOOK_KEYS) });
      store.set('presets', userPresets);
      $('tPreset').textContent = name;
      refreshPane();
      toast('Saved “' + name + '”');
      break;
    }
    case 'pcopy': {
      const code = lookCode();
      const ta = $('pCode');
      if (ta) ta.value = code;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(() => toast('Look code copied. Paste it to a friend.'), () => toast('Copy was blocked. The code is in the box below; select it and copy.'));
      else toast('The code is in the box below; select it and copy.');
      break;
    }
    case 'pload': {
      try { applyLook(readCode($('pCode').value), 'Shared look'); toast('Look loaded'); }
      catch (e) { toast('That does not look like a VizMaxx look code'); }
      break;
    }
  }
}
$('tabs').addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) showTab(t.dataset.tab); });
$('tabs').addEventListener('keydown', e => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const i = TABS.findIndex(t => t.id === paneId), n = TABS.length;
  showTab(TABS[(i + (e.key === 'ArrowRight' ? 1 : n - 1)) % n].id);
  $('tab-' + paneId).focus();
  e.preventDefault();
  e.stopPropagation();
});

/* =====================================================================
   Deck, windows, input wiring
   ===================================================================== */
function toggleDrawer(force) {
  const d = $('drawer');
  const open = force !== undefined ? force : d.classList.contains('closed');
  d.classList.toggle('closed', !open);
  if (open) { renderTabs(); refreshPane(); }
}
function togglePlaylist(force) {
  const p = $('plist');
  const open = force !== undefined ? force : p.hidden;
  p.hidden = !open;
  if (open && !p.dataset.moved && innerWidth > 760) {
    const r = $('deck').getBoundingClientRect();
    p.style.left = r.left + 'px';
    p.style.bottom = (innerHeight - r.top + 8) + 'px';
    p.style.top = 'auto';
  } else if (open && innerWidth <= 760) {
    p.style.bottom = (innerHeight - $('deck').getBoundingClientRect().top + 6) + 'px';
  }
}
function hideWelcome() { $('welcome').hidden = true; }
function toggleFull() {
  if (ANDROID) { toggleHide(); return; } // the app is already full screen
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => toast('Fullscreen is blocked here. Press H to hide the controls instead.'));
  else toast('Fullscreen is not available here. Press H to hide the controls instead.');
}
function toggleHide() {
  document.body.classList.toggle('hide');
  if (document.body.classList.contains('hide')) toast('Controls hidden. Press H or tap twice to bring them back.', 2200);
}
function source(s) {
  hideWelcome();
  if (s === 'sys') VZA.kind === 'system' ? stopAll() : startSys();
  else if (s === 'mic') VZA.kind === 'mic' ? stopAll() : startMic();
  else if (s === 'cam') VS && VS.kind === 'cam' ? stopCam() : startCam();
  else if (s === 'file') $('fileIn').click();
  else if (s === 'art') VS && VS.kind === 'art' ? (setVisual(null), updateStatus()) : $('imgIn').click();
  else if (s === 'demo') VZA.kind === 'demo' ? stopAll() : startDemo();
}
document.querySelectorAll('.src').forEach(b => {
  b.onclick = () => source(b.dataset.src);
  if ((b.dataset.src === 'mic' && !CAN.mic) || (b.dataset.src === 'cam' && !CAN.cam)) b.classList.add('blocked');
});
document.querySelectorAll('[data-go]').forEach(b => {
  b.onclick = () => source(b.dataset.go);
  if ((b.dataset.go === 'mic' && !CAN.mic) || (b.dataset.go === 'cam' && !CAN.cam)) b.classList.add('blocked');
});
if (!CAN.cam || !CAN.mic) $('permNote').textContent = BLOCKED_MSG;
$('wSkip').onclick = hideWelcome;
$('bPlay').onclick = playPause;
$('bStop').onclick = stopAll;
$('bPrev').onclick = () => nextTrack(-1);
$('bNext').onclick = () => nextTrack(1);
$('bShuf').onclick = () => { S.shuffle = !S.shuffle; updateStatus(); save(); };
$('bRep').onclick = () => { S.repeat = { all: 'one', one: 'off', off: 'all' }[S.repeat]; updateStatus(); save(); toast($('bRep').title); };
$('vol').addEventListener('input', e => { S.volume = parseFloat(e.target.value); VZA.setVolume(S.volume); setFill(e.target); save(); });
const seekEl = $('seek');
seekEl.addEventListener('pointerdown', () => { seeking = true; });
seekEl.addEventListener('pointerup', () => { seeking = false; });
seekEl.addEventListener('input', () => { setFill(seekEl); if (VZA.kind === 'file') { const el = curEl(); if (el.duration) el.currentTime = seekEl.value / 1000 * el.duration; } });
$('bPanel').onclick = () => toggleDrawer();
$('bClose').onclick = () => toggleDrawer(false);
$('bList').onclick = () => togglePlaylist();
$('bListX').onclick = () => togglePlaylist(false);
$('bAdd').onclick = () => $('fileIn').click();
$('bRand').onclick = chaos;
$('bShot').onclick = () => { shotPending = true; };
$('bRec').onclick = toggleRec;
$('bFull').onclick = toggleFull;
$('bHide').onclick = toggleHide;
$('bHelp').onclick = () => { $('help').hidden = !$('help').hidden; };
$('bHelpX').onclick = () => { $('help').hidden = true; };
$('bPrevP').onclick = () => loadPreset(S.preset - 1);
$('bNextP').onclick = () => loadPreset(S.preset + 1);
$('fileIn').addEventListener('change', e => { addFiles([...e.target.files]); e.target.value = ''; });
$('imgIn').addEventListener('change', e => { if (e.target.files[0]) loadArt(e.target.files[0]); e.target.value = ''; });

// drag windows by their title bars
document.querySelectorAll('[data-drag]').forEach(bar => {
  bar.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || innerWidth <= 760) return;
    const w = bar.parentElement, r = w.getBoundingClientRect();
    const ox = e.clientX - r.left, oy = e.clientY - r.top;
    bar.setPointerCapture(e.pointerId);
    w.style.height = r.height + 'px';
    const mv = ev => {
      w.style.left = clamp(ev.clientX - ox, 0, innerWidth - r.width) + 'px';
      w.style.top = clamp(ev.clientY - oy, 0, innerHeight - 44) + 'px';
      w.style.right = 'auto'; w.style.bottom = 'auto';
      w.dataset.moved = '1';
    };
    bar.addEventListener('pointermove', mv);
    bar.addEventListener('pointerup', () => { bar.removeEventListener('pointermove', mv); if (w.id !== 'drawer') w.style.height = ''; }, { once: true });
  });
});

// drag the visuals' centre, scroll to zoom, double-click for fullscreen
let dragging = false, lastTap = 0, tapToggled = 0;
glc.addEventListener('pointerdown', e => {
  dragging = true;
  glc.setPointerCapture(e.pointerId);
  const now = performance.now();
  if (e.pointerType === 'touch' && now - lastTap < 300 && document.body.classList.contains('hide')) { toggleHide(); tapToggled = now; }
  lastTap = now;
});
glc.addEventListener('pointermove', e => {
  if (!dragging) return;
  centerT = [(e.clientX - innerWidth / 2) / innerHeight, (innerHeight / 2 - e.clientY) / innerHeight];
});
glc.addEventListener('pointerup', () => { dragging = false; });
glc.addEventListener('dblclick', () => {
  if (performance.now() - tapToggled < 600) return;
  if (document.body.classList.contains('hide')) toggleHide(); else toggleFull();
});
glc.addEventListener('wheel', e => {
  e.preventDefault();
  S.zoom = clamp(S.zoom * Math.exp(-e.deltaY * 0.001), 0.2, 4);
  const z = $('c-zoom');
  if (z) { z.value = S.zoom; setFill(z); $('o-zoom').textContent = fmtVal(ROWS.zoom, S.zoom); }
  save();
}, { passive: false });

// files dropped anywhere
let dragDepth = 0;
addEventListener('dragenter', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { dragDepth++; document.body.classList.add('dragging'); } });
addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) document.body.classList.remove('dragging'); });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => {
  e.preventDefault();
  dragDepth = 0;
  document.body.classList.remove('dragging');
  if (e.dataTransfer && e.dataTransfer.files.length) { hideWelcome(); addFiles([...e.dataTransfer.files]); }
});

// keyboard
addEventListener('keydown', e => {
  const tg = e.target;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (tg.matches && tg.matches('input[type=text], textarea, select')) return;
  const isRange = tg.matches && tg.matches('input[type=range]');
  const k = e.key;
  if (k === 'Escape') { $('help').hidden = true; hideWelcome(); if (document.body.classList.contains('hide')) toggleHide(); return; }
  if (isRange && /^Arrow|Home|End|Page/.test(k)) return;
  if (k === ' ') { if (tg.tagName === 'BUTTON' || tg.tagName === 'INPUT') return; e.preventDefault(); playPause(); }
  else if (k === 'f' || k === 'F') toggleFull();
  else if (k === 'h' || k === 'H') toggleHide();
  else if (k === 'e' || k === 'E') toggleDrawer();
  else if (k === 'l' || k === 'L') togglePlaylist();
  else if (k === 'r' || k === 'R') chaos();
  else if (k === 's' || k === 'S') shotPending = true;
  else if (k === 'a' || k === 'A') { S.auto = !S.auto; onSet('auto'); refreshPane(); }
  else if (k === 'm' || k === 'M') source('mic');
  else if (k === 'c' || k === 'C') source('cam');
  else if (k === 'd' || k === 'D') source('demo');
  else if (k === 'o' || k === 'O') source('file');
  else if (k === '?') $('help').hidden = !$('help').hidden;
  else if (k === 'ArrowRight') loadPreset(S.preset + 1);
  else if (k === 'ArrowLeft') loadPreset(S.preset - 1);
  else if (k === 'ArrowUp' || k === 'ArrowDown') {
    e.preventDefault();
    S.volume = clamp(S.volume + (k === 'ArrowUp' ? 0.05 : -0.05), 0, 1);
    VZA.setVolume(S.volume); $('vol').value = S.volume; setFill($('vol'));
    toast('Volume ' + Math.round(S.volume * 100) + '%', 900);
    save();
  }
  else if (k === '[' || k === ']') {
    const names = Object.keys(PALETTES);
    const i = names.indexOf(S.palette);
    const n = names[(i + (k === ']' ? 1 : names.length - 1) + (i < 0 && k === '[' ? 1 : 0)) % names.length];
    S.palette = n; S.stops = PALETTES[n].slice(); S.colorMode = 'gradient';
    toast('Palette: ' + n, 1200);
    refreshPane(); save();
  }
  else if (/^[0-9]$/.test(k)) {
    const i = k === '0' ? 9 : +k - 1;
    S.scene = i; morph = 0.6;
    toast(SCENES[i], 1200);
    refreshPane(); save();
  }
});

// auto-hide when the mouse rests
let idleTimer = 0, overUI = false;
$('ui').addEventListener('pointerover', e => { overUI = e.target !== $('ui'); });
$('ui').addEventListener('pointerout', () => { overUI = false; });
function wake() {
  document.body.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (S.autoHide && !overUI && $('welcome').hidden && $('help').hidden && !(document.activeElement && document.activeElement.matches('input, select, textarea'))) document.body.classList.add('idle');
  }, document.fullscreenElement ? 3000 : 9000);
}
addEventListener('pointermove', wake);
addEventListener('pointerdown', wake);
addEventListener('keydown', wake);
addEventListener('resize', () => { sizeMini(); drawCurve(); });

/* =====================================================================
   Boot
   ===================================================================== */
// Android's back button: close what is open first, then leave the app
window.vzBack = () => {
  if (!$('help').hidden) { $('help').hidden = true; return true; }
  if (!$('welcome').hidden) return false;
  if (!$('drawer').classList.contains('closed')) { toggleDrawer(false); return true; }
  if (!$('plist').hidden) { togglePlaylist(false); return true; }
  if (document.body.classList.contains('hide')) { toggleHide(); return true; }
  return false;
};
function boot(data) {
  if (data && data.S) merge(S, data.S);
  if (ANDROID) {
    document.body.classList.add('android');
    $('bFull').hidden = true;
  }
  if (HAS_SYS) {
    document.querySelectorAll('[data-src="sys"], [data-go="sys"]').forEach(b => { b.hidden = false; });
    try { if (ANDROID.systemAudioMode() !== 'off') window.vzSys('on', ANDROID.systemAudioMode()); } catch (e) { /* older app */ }
  }
  const look = PRESETS[S.preset] || PRESETS[0];
  $('tPreset').textContent = data && data.presetName ? String(data.presetName).slice(0, 60) : look.n;
  if (data && data.welcomed) hideWelcome();
  document.body.style.setProperty('--pa', S.panelAlpha);
  applySkin();
  $('vol').value = S.volume;
  document.querySelectorAll('input[type=range]').forEach(setFill);
  VZA.setVolume(S.volume);
  if (innerWidth <= 760) $('drawer').classList.add('closed');
  renderTabs();
  refreshPane();
  renderPlaylist();
  resize();
  sizeMini();
  updateStatus();
  VZA.setEQAll(S.eq); VZA.setPreamp(S.preamp); VZA.setEQOn(S.eqOn);
  wake();
  requestAnimationFrame(frame);
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ S: merge({}, S), presetName: $('tPreset').textContent, welcomed: $('welcome').hidden }));
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data ? hot.data : {});
}
