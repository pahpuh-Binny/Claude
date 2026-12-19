/* VizMaxx shaders. Plain script (no modules) so the app also runs from file://. */
window.VZ_SHADERS = (() => {
  const VERT = `#version 300 es
in vec2 p;
out vec2 vUv;
void main(){ vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

  const COMMON = `
#define PI 3.14159265
#define TAU 6.28318530
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++){ v += a * noise(p); p = rot(0.5) * p * 2.03 + 3.1; a *= 0.5; }
  return v;
}
vec3 hueShift(vec3 c, float a){
  const vec3 k = vec3(0.57735);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
}
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
`;

  /* Scene pass: draws the pattern, mixes the camera/art layer and the feedback trails. */
  const SCENE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform vec2 uRes;
uniform float uTime, uBass, uMid, uTreb, uLevel, uBeat;
uniform int uScene;
uniform float uSym, uZoom, uRot, uWarp, uDetail, uSpread, uHue, uPunch;
uniform float uFb, uFbZoom, uFbRot, uFbSway, uFbHue;
uniform int uFbMode;
uniform vec2 uCenter;
uniform float uHasCam, uCamMix, uCamMirror, uCamKal, uCamAspect;
uniform int uCamMode;
uniform vec2 uCamTexel;
uniform sampler2D uSpec, uCam, uPrev, uPal;
${COMMON}
float spec(float x){ return texture(uSpec, vec2(clamp(x, 0.0, 1.0), 0.25)).r; }
float wave(float x){ return texture(uSpec, vec2(clamp(x, 0.0, 1.0), 0.75)).r * 2.0 - 1.0; }
vec3 pal(float t){ return texture(uPal, vec2(fract(t), 0.5)).rgb; }
vec2 mrep(vec2 u){ return 1.0 - abs(1.0 - mod(u, 2.0)); }
vec3 cam(vec2 uv){
  if (uCamMirror > 0.5) uv.x = 1.0 - uv.x;
  return texture(uCam, clamp(uv, 0.0, 1.0)).rgb;
}
vec2 coverUv(vec2 uv){
  float A = uRes.x / uRes.y;
  vec2 s = A > uCamAspect ? vec2(1.0, uCamAspect / A) : vec2(A / uCamAspect, 1.0);
  return (uv - 0.5) * s + 0.5;
}
vec2 kaleido(vec2 p, float n){
  if (n < 1.5) return p;
  float a = atan(p.y, p.x), r = length(p);
  float seg = TAU / n;
  a = mod(a, seg);
  a = abs(a - seg * 0.5);
  return vec2(cos(a), sin(a)) * r;
}
float hexDist(vec2 p){ p = abs(p); return max(dot(p, normalize(vec2(1.0, 1.732))), p.x); }

void main(){
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  p -= uCenter;
  float t = uTime;
  p = rot(uRot) * p;
  p /= uZoom * (1.0 + uBeat * 0.12 * uPunch);
  p += uWarp * 0.12 * vec2(sin(p.y * 3.0 + t), cos(p.x * 3.0 - t * 1.1)) * (0.6 + uMid);
  vec2 pk = kaleido(p, uSym);

  float v = 0.0, I = 1.0;
  float D = uDetail;

  if (uScene == 0) {            // Plasma flow
    vec2 q = pk * D * 3.0;
    v = sin(q.x + t) + sin(q.y * 0.9 - t * 1.3) + sin((q.x + q.y) * 0.7 + t * 0.7)
      + sin(length(q) * 1.6 - t * 2.0 - uBass * 4.0);
    v = v * 0.125 + 0.5;
    I = 0.4 + 0.35 * sin(v * 12.0 + t) + 0.35 * uLevel;
  } else if (uScene == 1) {     // Hyper tunnel
    float r = length(pk), a = atan(pk.y, pk.x);
    float z = 0.35 / (r + 0.02) + t * 1.2;
    float sides = floor(3.0 + D * 3.0);
    float stripes = sin(a * sides + z * 2.0);
    float rings = sin(z * 6.0);
    v = z * 0.12 + stripes * 0.08 + a / TAU;
    I = smoothstep(0.0, 0.35, r) * (0.3 + 0.4 * rings * stripes + spec(fract(z * 0.08)) * 0.7) * (0.65 + uBass * 0.45);
  } else if (uScene == 2) {     // Kaleido bloom
    vec2 q = pk * D * 2.2;
    float n = fbm(q + vec2(t * 0.2, -t * 0.15) + fbm(q * 1.5 - t * 0.1) * 2.0 * (0.5 + uMid));
    v = n * 1.4 + length(pk) * 0.3 - t * 0.05;
    I = 0.2 + n * 0.9 + uBass * 0.3;
  } else if (uScene == 3) {     // Julia trip
    vec2 z = pk * 2.4 / max(D, 0.3);
    vec2 c = vec2(-0.78 + 0.12 * sin(t * 0.23) + uBass * 0.06, 0.156 + 0.1 * cos(t * 0.31) + uMid * 0.05);
    float it = 0.0;
    for (int i = 0; i < 72; i++) {
      z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
      if (dot(z, z) > 16.0) break;
      it += 1.0;
    }
    float sm = it - log2(max(log2(dot(z, z)), 1e-4)) + 4.0;
    v = sm / 72.0 * 3.0 + t * 0.03;
    I = it > 71.0 ? 0.12 + uBass * 0.4 : 0.35 + sm / 30.0 + uTreb * 0.3;
  } else if (uScene == 4) {     // Vortex spiral
    float r = length(pk) + 1e-3, a = atan(pk.y, pk.x);
    float arms = floor(2.0 + D * 3.0);
    float s = sin(a * arms + log(r) * 6.0 * (1.0 + uBass * 0.4) - t * 3.0);
    v = log(r) * 0.4 + a / TAU - t * 0.08;
    I = pow(0.5 + 0.5 * s, 1.5) * (0.8 + uLevel * 0.5) * smoothstep(0.0, 0.12, r) + spec(clamp(r, 0.0, 1.0)) * 0.35;
  } else if (uScene == 5) {     // Star warp
    I = 0.0;
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      float depth = fract(t * 0.18 * (1.0 + uBass) + fi * 0.25);
      float scale = mix(18.0, 0.6, depth);
      vec2 g = pk * scale + fi * 7.3;
      vec2 id = floor(g), f = fract(g) - 0.5;
      float h = hash(id + fi);
      vec2 off = vec2(hash(id + 1.3), hash(id + 2.7)) - 0.5;
      float d = length(f - off * 0.7);
      float star = smoothstep(0.05 * depth + 0.012, 0.0, d) * smoothstep(0.0, 0.3, depth) * smoothstep(1.0, 0.85, depth);
      I += star * (1.6 + uTreb * 2.0) * step(0.55, h);
      v += star * h;
    }
    float neb = fbm(pk * 2.5 + t * 0.05);
    v += neb * 0.6 + length(pk) * 0.3 + t * 0.02;
    I += neb * neb * 0.35 * (0.6 + uBass);
  } else if (uScene == 6) {     // Liquid dream
    vec2 q = pk * D * 1.5;
    vec2 w = vec2(fbm(q + t * 0.1), fbm(q + vec2(5.2, 1.3) - t * 0.12));
    vec2 w2 = vec2(fbm(q + 3.0 * w + vec2(1.7, 9.2) + t * 0.15 * (1.0 + uBass)), fbm(q + 3.0 * w + vec2(8.3, 2.8)));
    float n = fbm(q + 4.0 * w2 * (0.6 + uMid * 0.8));
    v = n * 1.6 + w.x * 0.5;
    I = 0.2 + n * 0.95 + length(w2) * 0.25 * uBass;
  } else if (uScene == 7) {     // Sonic rings
    float r = length(pk), a = atan(pk.y, pk.x);
    float s = spec(clamp(r * 1.1, 0.0, 1.0));
    float w = wave(fract(a / TAU + 0.5)) * 0.08;
    float d = abs(fract((r + w) * 6.0 * D - t * 0.3) - 0.5);
    I = smoothstep(0.25, 0.0, d) * (0.3 + s * 1.8) + s * 0.3;
    v = r * 0.8 + s * 0.5;
  } else if (uScene == 8) {     // Hex pulse
    vec2 q = pk * D * 6.0;
    vec2 r2 = vec2(1.0, 1.732), h = r2 * 0.5;
    vec2 a1 = mod(q, r2) - h, b1 = mod(q - h, r2) - h;
    vec2 gv = dot(a1, a1) < dot(b1, b1) ? a1 : b1;
    vec2 id = q - gv;
    float cd = length(id) / (D * 6.0);
    float s = spec(clamp(cd * 0.7, 0.0, 1.0));
    float e = hexDist(gv);
    float cell = smoothstep(0.5, 0.4, e);
    float pulse = 0.5 + 0.5 * sin(t * 3.0 - cd * 8.0);
    I = cell * (0.12 + s * 1.7 * (0.6 + 0.4 * pulse)) + smoothstep(0.44, 0.5, e) * 0.5 * (0.3 + uTreb);
    v = hash(id) * 0.25 + cd * 0.6 - t * 0.05;
  } else if (uScene == 9) {     // Camera / art prism
    vec2 cu = mrep(vec2(pk.x / uCamAspect, pk.y) * 0.9 + 0.5 + vec2(sin(t * 0.1), cos(t * 0.13)) * 0.1 * uWarp);
    vec3 c = cam(cu);
    float l = luma(c);
    if (uHasCam < 0.5) { l = fbm(pk * 3.0 + t * 0.2); }
    v = l * 1.3 + t * 0.03;
    I = 0.1 + l * 0.85 + uBass * 0.2;
  } else if (uScene == 10) {    // Neon scope
    I = 0.0;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float yy = (fi - 2.0) * 0.18;
      float w = wave(fract(pk.x * 0.45 + 0.5 + fi * 0.07)) * (0.25 + uLevel * 0.5);
      float d = abs(pk.y - yy - w * (1.0 - abs(fi - 2.0) * 0.2));
      I += 0.01 / (d + 0.004) * (0.35 + spec(fi / 5.0) * 1.4);
    }
    I = min(I, 2.5);
    v = pk.x * 0.3 + pk.y * 0.5 + t * 0.05;
  } else if (uScene == 11) {    // Mandala
    float r = length(pk), a = atan(pk.y, pk.x);
    float k = floor(3.0 + D * 5.0);
    float layer = 0.0;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float R = (0.12 + fi * 0.13) * (1.0 + spec(0.05 + fi * 0.18) * 0.5);
      float dir = mod(fi, 2.0) * 2.0 - 1.0;
      float shape = R * (0.6 + 0.4 * pow(abs(cos(a * (k + fi) * 0.5 + t * (0.2 + fi * 0.1) * dir)), 0.6));
      layer += smoothstep(0.014, 0.0, abs(r - shape)) * (1.0 - fi * 0.12) + smoothstep(shape, shape - 0.03, r) * 0.05;
    }
    I = layer * (1.0 + uBass * 0.7) + 0.05;
    v = r * 1.5 + t * 0.05 + a / TAU * 0.25;
  } else {                      // Fractal fold
    vec2 q = pk * 1.5;
    float s = 1.0;
    for (int i = 0; i < 7; i++) {
      q = abs(q) - 0.5 * (0.8 + uBass * 0.3);
      q = rot(t * 0.05 + float(i) * 0.3 + uMid * 0.25) * q;
      q *= 1.25; s *= 1.25;
    }
    float d = (length(q) - 0.3) / s;
    I = clamp(0.008 / abs(d), 0.0, 2.0) * (0.6 + uLevel);
    v = length(q) * 0.04 + t * 0.05;
  }

  float hue = v * uSpread + uHue;
  vec3 col = pal(hue) * I;

  // Camera / art layer
  if (uHasCam > 0.5 && uCamMix > 0.0) {
    vec2 cuv = uCamKal > 0.5 ? mrep(vec2(pk.x / uCamAspect, pk.y) + 0.5) : coverUv(vUv);
    vec3 c = cam(cuv);
    float l = luma(c);
    if (uCamMode == 0) col = mix(col, c, uCamMix);
    else if (uCamMode == 1) col = 1.0 - (1.0 - col) * (1.0 - c * uCamMix);
    else if (uCamMode == 2) col = mix(col, pal(l * uSpread * 1.5 + uHue) * (l * 1.4 + 0.15), uCamMix);
    else if (uCamMode == 3) col = mix(col, col * c * 2.5, uCamMix);
    else if (uCamMode == 4) {
      vec2 e = uCamTexel * 1.5;
      float gx = luma(cam(cuv + vec2(e.x, 0.0))) - luma(cam(cuv - vec2(e.x, 0.0)));
      float gy = luma(cam(cuv + vec2(0.0, e.y))) - luma(cam(cuv - vec2(0.0, e.y)));
      float edge = smoothstep(0.03, 0.25, length(vec2(gx, gy)));
      col += pal(hue + 0.5 + l) * edge * uCamMix * 2.5;
    }
    else col = mix(col, abs(col - c), uCamMix);
  }

  // Feedback trails
  if (uFb > 0.001) {
    float A = uRes.x / uRes.y;
    vec2 cc = 0.5 + vec2(uCenter.x / A, uCenter.y);
    vec2 f = vUv - cc;
    f.x *= A;
    f = rot(uFbRot * (1.0 + uBeat * uPunch)) * f;
    f /= uFbZoom * (1.0 + uBass * 0.015 * uPunch);
    f.x /= A;
    f += cc;
    f += 0.004 * uFbSway * vec2(sin(vUv.y * 9.0 + t * 1.3), cos(vUv.x * 9.0 + t));
    vec3 prev = texture(uPrev, f).rgb;
    prev = hueShift(prev, uFbHue);
    prev = max(prev * uFb - 0.004, 0.0);
    if (uFbMode == 0) col = max(col, prev);
    else if (uFbMode == 1) col = col + prev * 0.62;
    else col = mix(col, prev, uFb * 0.9);
  }
  o = vec4(clamp(col, 0.0, 4.0), 1.0);
}`;

  /* Post pass: glow, chromatic split, mirrors, retro effects, colour grading. */
  const POST = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uTime, uBeat, uChroma, uGlow, uPixel, uPoster, uInvert, uScan, uGrain, uVig, uBright, uContrast, uSat, uHue, uFlash;
uniform int uMirror;
${COMMON}
vec3 smp(vec2 uv){ return texture(uTex, uv).rgb; }
void main(){
  vec2 uv = vUv;
  if (uMirror == 1 || uMirror == 3) uv.x = uv.x > 0.5 ? 1.0 - uv.x : uv.x;
  if (uMirror == 2 || uMirror == 3) uv.y = uv.y > 0.5 ? 1.0 - uv.y : uv.y;
  if (uMirror == 4) { vec2 c = uv - 0.5; float a = atan(c.y, c.x), r = length(c); a = abs(mod(a, PI / 2.0) - PI / 4.0); uv = vec2(cos(a), sin(a)) * r + 0.5; }
  if (uPixel > 1.0) { vec2 s = uRes / uPixel; uv = (floor(uv * s) + 0.5) / s; }
  vec2 dir = uv - 0.5;
  float ca = uChroma * (1.0 + uBeat * 2.0) * 0.012;
  vec3 c = vec3(smp(uv + dir * ca).r, smp(uv).g, smp(uv - dir * ca).b);
  if (uGlow > 0.0) {
    vec3 g = vec3(0.0);
    for (int i = 0; i < 12; i++) {
      float a = float(i) * TAU / 12.0;
      float r = (mod(float(i), 2.0) < 1.0 ? 6.0 : 14.0);
      g += smp(uv + vec2(cos(a), sin(a)) * r / uRes.y);
    }
    g /= 12.0;
    c += max(g - 0.25, 0.0) * uGlow * 1.6;
  }
  c = hueShift(c, uHue);
  float l = luma(c);
  c = mix(vec3(l), c, uSat);
  c = (c - 0.5) * uContrast + 0.5;
  c *= uBright * (1.0 + uBeat * uFlash * 0.35);
  if (uPoster > 1.0) c = floor(c * uPoster + 0.5) / uPoster;
  vec3 hi = 0.8 + 0.2 * tanh((c - 0.8) / 0.2);
  c = mix(c, hi, step(0.8, c));
  c = mix(c, 1.0 - c, uInvert);
  c *= 1.0 - uScan * 0.4 * (0.5 + 0.5 * sin(gl_FragCoord.y * 1.6));
  c += (hash(gl_FragCoord.xy + fract(uTime * 7.0) * 100.0) - 0.5) * uGrain * 0.3;
  c *= mix(1.0, smoothstep(0.95, 0.2, length(vUv - 0.5)), uVig);
  o = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

  return { VERT, SCENE, POST };
})();
