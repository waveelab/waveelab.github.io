// Facewavee — shared utilities
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export const TAU = Math.PI * 2;

export const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

export const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
export const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- seeded random / noise ---------- */
export function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Value noise with smooth interpolation on an integer lattice. */
export function makeNoise2D(seed = 1) {
  const rnd = mulberry32(seed);
  const P = new Uint8Array(512), G = new Float32Array(256);
  for (let i = 0; i < 256; i++) { P[i] = i; G[i] = rnd(); }
  for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = P[i]; P[i] = P[j]; P[j] = t; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const fade = t => t * t * (3 - 2 * t);
  return function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const X = xi & 255, Y = yi & 255;
    const a = G[P[P[X] + Y]], b = G[P[P[X + 1] + Y]], c = G[P[P[X] + Y + 1]], d = G[P[P[X + 1] + Y + 1]];
    const u = fade(xf), v = fade(yf);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  };
}
export function fbm(noise, x, y, oct = 4, lac = 2, gain = 0.5) {
  let amp = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += amp * noise(x * f, y * f); n += amp; amp *= gain; f *= lac; }
  return s / n;
}

/* ---------- color ---------- */
export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function rgbToHex(r, g, b) {
  const t = v => clamp(Math.round(v * 255), 0, 255).toString(16).padStart(2, '0');
  return '#' + t(r) + t(g) + t(b);
}
export function rgbToHsl(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    if (mx === r) h = (g - b) / d + (g < b ? 6 : 0); else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}
export function hslToRgb(h, s, l) {
  if (s === 0) return [l, l, l];
  const f = (p, q, t) => { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)];
}
export const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

/**
 * Monotone cubic interpolation (Fritsch–Carlson). points: [[x,y],...] in 0..1, sorted by x.
 * Returns f(x) -> y, guaranteed not to overshoot between control points.
 */
export function monotoneCurve(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0]);
  const n = p.length;
  if (n === 1) return () => p[0][1];
  const dx = [], dy = [], m = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; dy[i] = (p[i + 1][1] - p[i][1]) / (dx[i] || 1e-6); }
  m[0] = dy[0]; m[n - 1] = dy[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = dy[i - 1] * dy[i] <= 0 ? 0 : (dy[i - 1] + dy[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (dy[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / dy[i], b = m[i + 1] / dy[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * dy[i]; m[i + 1] = t * b * dy[i]; }
  }
  return function (x) {
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0; while (i < n - 2 && x > p[i + 1][0]) i++;
    const h = dx[i], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * p[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

/* ---------- events ---------- */
export class Emitter {
  constructor() { this._h = new Map(); }
  on(n, f) { if (!this._h.has(n)) this._h.set(n, new Set()); this._h.get(n).add(f); return () => this.off(n, f); }
  off(n, f) { const s = this._h.get(n); if (s) s.delete(f); }
  emit(n, ...a) { const s = this._h.get(n); if (s) for (const f of [...s]) f(...a); }
}

/* ---------- DOM ---------- */
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in props) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'onclick') e.onclick = v;                     // property, so in-place UI updates can swap it
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

/* ---------- persistent settings ---------- */
const PREFIX = 'fwp.';
export const store = {
  get(k, d) { try { const v = localStorage.getItem(PREFIX + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch (_) { /* private mode */ } },
  del(k) { try { localStorage.removeItem(PREFIX + k); } catch (_) {} },
  keys() { try { return Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).map(k => k.slice(PREFIX.length)); } catch (_) { return []; } },
};

/* ---------- pixels ---------- */
/** Convert RGBA bytes (rows top-first) to a 2D canvas. */
export function pixelsToCanvas(data, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const id = new ImageData(new Uint8ClampedArray(data.buffer, data.byteOffset, w * h * 4), w, h);
  g.putImageData(id, 0, 0);
  return c;
}
export function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }

/** Average color in a disc of radius r around (x,y) from RGBA bytes. */
export function sampleDisc(data, w, h, x, y, r, n = 48) {
  let R = 0, G = 0, B = 0, L2 = 0, c = 0;
  for (let i = 0; i < n; i++) {
    const rr = Math.sqrt((i + 0.5) / n) * r, a = i * 2.399963;
    const px = clamp(Math.round(x + Math.cos(a) * rr), 0, w - 1), py = clamp(Math.round(y + Math.sin(a) * rr), 0, h - 1);
    const o = (py * w + px) * 4, rv = data[o] / 255, gv = data[o + 1] / 255, bv = data[o + 2] / 255;
    R += rv; G += gv; B += bv; const l = luma(rv, gv, bv); L2 += l * l; c++;
  }
  R /= c; G /= c; B /= c;
  const L = luma(R, G, B);
  return { r: R, g: G, b: B, l: L, std: Math.sqrt(Math.max(0, L2 / c - L * L)) };
}

export function fmtSigned(v) { return (v > 0 ? '+' : '') + Math.round(v); }
export function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
/** iOS-like spring-ish ease (fast start, long soft landing). */
export function easeOutQuint(t) { return 1 - Math.pow(1 - t, 5); }

/** Animate a value over time; returns a cancel function. */
export function animate(dur, fn, done) {
  const t0 = performance.now(); let raf = 0, dead = false;
  const step = now => {
    if (dead) return;
    const t = clamp((now - t0) / dur, 0, 1); fn(easeOutQuint(t));
    if (t < 1) raf = requestAnimationFrame(step); else if (done) done();
  };
  fn(0); raf = requestAnimationFrame(step);
  return () => { dead = true; cancelAnimationFrame(raf); };
}
