// Facewavee Pro — Filters data: lenses (curves + toning), lighting and texture layers.
// All curves, colour ramps and textures here are original and generated procedurally.
import { monotoneCurve, hexToRgb, makeNoise2D, fbm, mulberry32, makeCanvas, clamp, lerp } from './util.js';

const gammaPts = g => [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map(x => [x, Math.pow(x, g)]);
const S_SOFT = [[0, 0], [0.25, 0.21], [0.75, 0.8], [1, 1]];
const S_HARD = [[0, 0], [0.25, 0.16], [0.75, 0.86], [1, 1]];
const MATTE = [[0, 0.11], [0.3, 0.3], [0.7, 0.72], [1, 0.93]];
const LIFT = [[0, 0.04], [0.5, 0.58], [1, 1]];

export const LENSES = [
  { id: 'none', name: 'Original' },
  { id: 'lift', name: 'Lift', rgb: LIFT },
  { id: 'bright', name: 'Bright', rgb: [[0, 0.05], [0.45, 0.6], [1, 1]], sat: -0.04 },
  { id: 'airy', name: 'Airy', rgb: [[0, 0.09], [0.4, 0.62], [1, 1]], sat: -0.14 },
  { id: 'dim', name: 'Dim', rgb: [[0, 0], [0.55, 0.45], [1, 0.95]] },
  { id: 'dusk', name: 'Dusk', rgb: [[0, 0], [0.5, 0.38], [1, 0.9]], b: [[0, 0.05], [1, 1]], sat: -0.1 },
  { id: 'crisp', name: 'Crisp', rgb: S_SOFT, sat: 0.08 },
  { id: 'punch', name: 'Punch', rgb: S_HARD, sat: 0.2 },
  { id: 'gamma', name: 'Gamma', rgb: gammaPts(0.78) },
  { id: 'matte', name: 'Matte', rgb: MATTE, sat: -0.15 },
  { id: 'warm', name: 'Warm', r: [[0, 0], [0.5, 0.56], [1, 1]], b: [[0, 0], [0.5, 0.44], [1, 0.95]] },
  { id: 'sunset', name: 'Sunset', r: [[0, 0.05], [0.5, 0.61], [1, 1]], g: [[0, 0], [0.5, 0.5], [1, 0.95]], b: [[0, 0.05], [0.5, 0.4], [1, 0.84]], sat: 0.08 },
  { id: 'ember', name: 'Ember', r: [[0, 0.02], [0.5, 0.63], [1, 1]], g: [[0, 0], [0.5, 0.47], [1, 0.96]], b: [[0, 0], [0.5, 0.43], [1, 0.9]] },
  { id: 'cool', name: 'Cool', r: [[0, 0], [0.5, 0.46], [1, 0.96]], b: [[0, 0.03], [0.5, 0.56], [1, 1]] },
  { id: 'deep', name: 'Deep Blue', r: [[0, 0], [0.5, 0.41], [1, 0.92]], g: [[0, 0], [0.5, 0.48], [1, 0.97]], b: [[0, 0.1], [0.5, 0.61], [1, 1]], sat: -0.05 },
  { id: 'xa', name: 'Cross A', r: S_HARD, g: S_SOFT, b: [[0, 0.13], [1, 0.82]], sat: 0.1 },
  { id: 'xb', name: 'Cross B', r: [[0, 0.1], [0.5, 0.56], [1, 0.95]], g: [[0, 0], [0.3, 0.25], [0.7, 0.8], [1, 1]], b: [[0, 0.2], [0.5, 0.45], [1, 0.76]] },
  { id: 'mono', name: 'Mono', rgb: S_SOFT, tone: ['#000000', '#ffffff'], toneMode: 1, toneMix: 1 },
  { id: 'noir', name: 'Noir', rgb: S_HARD, tone: ['#000000', '#3a3a3a', '#ffffff'], toneMode: 1, toneMix: 1 },
  { id: 'monocool', name: 'Steel', rgb: S_SOFT, tone: ['#04070e', '#67788e', '#f2f6ff'], toneMode: 1, toneMix: 1 },
  { id: 'monowarm', name: 'Ivory', tone: ['#0e0805', '#8a7663', '#fff6ea'], toneMode: 1, toneMix: 1 },
  { id: 'platinum', name: 'Platinum', rgb: MATTE, tone: ['#121212', '#8d8b87', '#f5f2eb'], toneMode: 1, toneMix: 1 },
  { id: 'sepia', name: 'Sepia', tone: ['#1b1006', '#8b633a', '#f8e7c7'], toneMode: 1, toneMix: 1 },
  { id: 'antique', name: 'Antique', rgb: MATTE, tone: ['#2c1e13', '#9d7b53', '#f0ddb6'], toneMode: 1, toneMix: 0.85 },
  { id: 'selenium', name: 'Selenium', tone: ['#130a1b', '#6f6481', '#f4eff8'], toneMode: 1, toneMix: 1 },
  { id: 'copper', name: 'Copper', tone: ['#1d0d06', '#a2582e', '#ffe2b9'], toneMode: 1, toneMix: 0.9 },
  { id: 'goldblue', name: 'Gold & Blue', tone: ['#14233e', '#808080', '#f1c66b'], toneMode: 2, toneMix: 0.75 },
  { id: 'tealorange', name: 'Teal & Orange', rgb: S_SOFT, tone: ['#0b3d47', '#808080', '#f49b4d'], toneMode: 2, toneMix: 0.8 },
  { id: 'haze', name: 'Magenta Haze', tone: ['#3b103b', '#808080', '#f8e37b'], toneMode: 2, toneMix: 0.7 },
  { id: 'pastel', name: 'Pastel', rgb: [[0, 0.09], [0.4, 0.6], [1, 1]], tone: ['#5c70a9', '#cab7ca', '#fff2d7'], toneMode: 2, toneMix: 0.6, sat: -0.22 },
  { id: 'tan', name: 'Tan', tone: ['#2b1b11', '#b17b50', '#ffead0'], toneMode: 2, toneMix: 0.6 },
  { id: 'beige', name: 'Beige', rgb: LIFT, tone: ['#3c3127', '#a99b87', '#f5edde'], toneMode: 2, toneMix: 0.55, sat: -0.15 },
  { id: 'forest', name: 'Forest', tone: ['#0c2013', '#5f7b50', '#f0e9c5'], toneMode: 2, toneMix: 0.6 },
  { id: 'violet', name: 'Violet Dream', rgb: LIFT, tone: ['#26103d', '#9a86b0', '#ffe9cf'], toneMode: 2, toneMix: 0.65 },
];

/** 256x1 RGBA LUT: R,G,B channels hold the per-channel curves. */
export function lensCurveData(lens) {
  const rgb = lens.rgb ? monotoneCurve(lens.rgb) : x => x;
  const r = lens.r ? monotoneCurve(lens.r) : x => x;
  const g = lens.g ? monotoneCurve(lens.g) : x => x;
  const b = lens.b ? monotoneCurve(lens.b) : x => x;
  const out = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const x = rgb(i / 255);
    out[i * 4] = clamp(Math.round(r(x) * 255), 0, 255);
    out[i * 4 + 1] = clamp(Math.round(g(x) * 255), 0, 255);
    out[i * 4 + 2] = clamp(Math.round(b(x) * 255), 0, 255);
    out[i * 4 + 3] = 255;
  }
  return out;
}
/** 256x1 RGBA gradient map from evenly spaced colour stops. */
export function toneData(stops) {
  const out = new Uint8Array(256 * 4);
  const cols = (stops || ['#000000', '#ffffff']).map(hexToRgb);
  for (let i = 0; i < 256; i++) {
    const t = i / 255 * (cols.length - 1), k = Math.min(cols.length - 2, Math.floor(t)), f = t - k;
    const ss = f * f * (3 - 2 * f);
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(lerp(cols[k][c], cols[k + 1][c], ss) * 255);
    out[i * 4 + 3] = 255;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Lighting layers (mode: 1 screen, 2 multiply, 3 overlay, 4 glow, 5 soft light) */
/* ------------------------------------------------------------------ */
function radial(g, S, cx, cy, r0, r1, stops) {
  const gr = g.createRadialGradient(cx * S, cy * S, r0 * S, cx * S, cy * S, r1 * S);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
}
function blob(g, S, cx, cy, r, col, a = 1) {
  g.globalAlpha = a; radial(g, S, cx, cy, 0, r, [[0, col], [1, 'rgba(0,0,0,0)']]); g.globalAlpha = 1;
}

export const LIGHTS = [
  { id: 'none', name: 'None', mode: 0 },
  { id: 'vignette', name: 'Vignette', mode: 2, draw(g, S) { radial(g, S, 0.5, 0.5, 0.2, 0.75, [[0, '#ffffff'], [0.55, '#e6e6e6'], [1, '#262626']]); } },
  { id: 'whitevig', name: 'Fade Out', mode: 1, draw(g, S) { radial(g, S, 0.5, 0.5, 0.25, 0.78, [[0, '#000000'], [0.6, '#202020'], [1, '#dcdcdc']]); } },
  { id: 'warmleak', name: 'Warm Leak', mode: 1, draw(g, S) { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter'; blob(g, S, 1.02, 0.35, 0.55, '#ff7a1a', 0.95); blob(g, S, 0.95, 0.75, 0.4, '#ff2d1a', 0.7); blob(g, S, 0.85, 0.15, 0.3, '#ffd36b', 0.6); g.globalCompositeOperation = 'source-over'; } },
  { id: 'redleak', name: 'Red Leak', mode: 1, draw(g, S) { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter'; blob(g, S, -0.05, 0.1, 0.6, '#ff1744', 0.9); blob(g, S, 0.1, 0.55, 0.35, '#ff6a3d', 0.55); g.globalCompositeOperation = 'source-over'; } },
  { id: 'prism', name: 'Prism', mode: 1, draw(g, S) {
      g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
      const cols = ['#ff004c', '#ff9f00', '#f7ff00', '#00ff66', '#00b3ff', '#7a00ff'];
      g.save(); g.translate(S * 0.78, S * 0.2); g.rotate(-0.7); g.globalCompositeOperation = 'lighter';
      cols.forEach((c, i) => {
        const x0 = -S * 0.55 + i * S * 0.04, wdt = S * 0.11;
        const gr = g.createLinearGradient(x0, 0, x0 + wdt, 0);
        gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.globalAlpha = 0.42; g.fillStyle = gr; g.fillRect(x0, -S * 0.6, wdt, S * 1.2);
      });
      g.restore(); g.globalAlpha = 1;
      // fade the band toward the far corner
      const fade = g.createRadialGradient(S * 0.85, S * 0.1, 0, S * 0.85, S * 0.1, S * 1.0);
      fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = fade; g.fillRect(0, 0, S, S);
    } },
  { id: 'flare', name: 'Sun Flare', mode: 1, draw(g, S) {
      g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter';
      blob(g, S, 0.18, 0.16, 0.5, '#ffb347', 0.85); blob(g, S, 0.18, 0.16, 0.12, '#fffbe6', 1);
      g.save(); g.translate(0.18 * S, 0.16 * S);
      for (let i = 0; i < 14; i++) { g.rotate(Math.PI * 2 / 14); g.globalAlpha = 0.08; g.fillStyle = '#fff1c4'; g.fillRect(0, -S * 0.003, S * 0.55, S * 0.006); }
      g.restore();
      const ghosts = [[0.42, 0.42, 0.05, '#7fd1ff'], [0.55, 0.56, 0.09, '#b98cff'], [0.7, 0.72, 0.035, '#9dffb0'], [0.86, 0.9, 0.12, '#ff9fd0']];
      ghosts.forEach(([x, y, r, c]) => { g.globalAlpha = 0.22; g.beginPath(); g.arc(x * S, y * S, r * S, 0, 7); g.fillStyle = c; g.fill(); });
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    } },
  { id: 'golden', name: 'Golden Hour', mode: 5, draw(g, S) { const gr = g.createLinearGradient(S, 0, 0, S); gr.addColorStop(0, '#ffb24a'); gr.addColorStop(0.55, '#c88a5a'); gr.addColorStop(1, '#5a4a6e'); g.fillStyle = gr; g.fillRect(0, 0, S, S); } },
  { id: 'spot', name: 'Spotlight', mode: 2, draw(g, S) { radial(g, S, 0.5, 0.45, 0.08, 0.62, [[0, '#ffffff'], [0.5, '#bdbdbd'], [1, '#2a2a2a']]); } },
  { id: 'glow', name: 'Glow', mode: 4 },
  { id: 'burn', name: 'Film Burn', mode: 1, draw(g, S) {
      g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter';
      const rnd = mulberry32(7);
      for (let i = 0; i < 9; i++) blob(g, S, i % 2 ? 1.0 : -0.02, rnd(), 0.18 + rnd() * 0.25, i % 3 ? '#ff5a00' : '#ffd000', 0.55);
      blob(g, S, 0.0, 1.0, 0.4, '#ff2200', 0.6);
      g.globalCompositeOperation = 'source-over';
    } },
  { id: 'haze', name: 'Haze', mode: 1, draw(g, S) { const gr = g.createLinearGradient(0, S, 0, 0); gr.addColorStop(0, '#6e6e6e'); gr.addColorStop(0.45, '#2a2a2a'); gr.addColorStop(1, '#000000'); g.fillStyle = gr; g.fillRect(0, 0, S, S); } },
  { id: 'twilight', name: 'Twilight', mode: 5, draw(g, S) { const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, '#4b3a8f'); gr.addColorStop(0.5, '#8a7fa6'); gr.addColorStop(1, '#d99a73'); g.fillStyle = gr; g.fillRect(0, 0, S, S); } },
];

/* ------------------------------------------------------------------ */
/* Texture layers (mode: 1 overlay, 2 multiply, 3 screen, 4 grain, 5 soft light) */
/* ------------------------------------------------------------------ */
function noiseFill(g, S, fn) {
  const id = g.createImageData(S, S), d = id.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = fn(x, y), o = (y * S + x) * 4;
    if (Array.isArray(v)) { d[o] = v[0]; d[o + 1] = v[1]; d[o + 2] = v[2]; } else { d[o] = d[o + 1] = d[o + 2] = v; }
    d[o + 3] = 255;
  }
  g.putImageData(id, 0, 0);
}

export const TEXTURES = [
  { id: 'none', name: 'None', mode: 0 },
  { id: 'fine', name: 'Fine Grain', mode: 4, grain: [1.0, 0.0, 0.2] },
  { id: 'film', name: 'Film Grain', mode: 4, grain: [1.6, 0.35, 0.3] },
  { id: 'coarse', name: 'Coarse Grain', mode: 4, grain: [2.6, 0.15, 0.38] },
  { id: 'dust', name: 'Dust', mode: 3, size: 1024, draw(g, S) {
      g.fillStyle = '#000'; g.fillRect(0, 0, S, S); const rnd = mulberry32(31);
      g.fillStyle = '#fff';
      for (let i = 0; i < 1600; i++) { g.globalAlpha = 0.25 + rnd() * 0.6; const r = Math.pow(rnd(), 3) * S * 0.004 + 0.5; g.beginPath(); g.arc(rnd() * S, rnd() * S, r, 0, 7); g.fill(); }
      g.strokeStyle = '#fff'; g.lineCap = 'round';
      for (let i = 0; i < 40; i++) { g.globalAlpha = 0.3 + rnd() * 0.4; g.lineWidth = 0.6 + rnd() * 1.2; g.beginPath(); let x = rnd() * S, y = rnd() * S; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * S * 0.04; y += (rnd() - 0.5) * S * 0.04; g.lineTo(x, y); } g.stroke(); }
      g.globalAlpha = 1;
    } },
  { id: 'scratch', name: 'Scratches', mode: 3, size: 1024, draw(g, S) {
      g.fillStyle = '#000'; g.fillRect(0, 0, S, S); const rnd = mulberry32(5);
      for (let i = 0; i < 26; i++) { const x = rnd() * S; g.globalAlpha = 0.15 + rnd() * 0.5; g.fillStyle = '#fff'; g.fillRect(x, 0, 0.6 + rnd() * 1.6, S); }
      for (let i = 0; i < 12; i++) { g.globalAlpha = 0.25; g.strokeStyle = '#fff'; g.lineWidth = 0.7; g.beginPath(); const x = rnd() * S, y = rnd() * S; g.moveTo(x, y); g.quadraticCurveTo(x + rnd() * 80 - 40, y + 60, x + rnd() * 120 - 60, y + 140 + rnd() * 120); g.stroke(); }
      g.globalAlpha = 1;
    } },
  { id: 'paper', name: 'Paper', mode: 2, size: 1024, draw(g, S) {
      const n = makeNoise2D(11), n2 = makeNoise2D(12);
      noiseFill(g, S, (x, y) => { const f = fbm(n, x / 90, y / 90, 4), fib = n2(x / 2.2, y / 40) * 0.5 + n2(x / 40, y / 2.2) * 0.5; return Math.round(235 + (f - 0.5) * 30 + (fib - 0.5) * 22); });
    } },
  { id: 'canvas', name: 'Canvas', mode: 1, size: 1024, draw(g, S) {
      const n = makeNoise2D(3);
      noiseFill(g, S, (x, y) => { const wx = Math.sin(x * 1.25) * 0.5 + 0.5, wy = Math.sin(y * 1.25) * 0.5 + 0.5; const weave = (Math.floor(x / 5) + Math.floor(y / 5)) % 2 ? wx : wy; return Math.round(128 + (weave - 0.5) * 46 + (n(x / 30, y / 30) - 0.5) * 30); });
    } },
  { id: 'grunge', name: 'Grunge', mode: 1, size: 512, draw(g, S) {
      const n = makeNoise2D(21);
      noiseFill(g, S, (x, y) => { const f = fbm(n, x / 60, y / 60, 5); const v = 128 + (f - 0.5) * 150; return Math.round(clamp(v, 30, 230)); });
    } },
  { id: 'crumpled', name: 'Crumpled', mode: 1, size: 1024, draw(g, S) {
      const n = makeNoise2D(44);
      noiseFill(g, S, (x, y) => { const a = fbm(n, x / 140, y / 140, 4); const ridge = 1 - Math.abs(a * 2 - 1); const b = fbm(n, x / 50 + 9, y / 50 + 3, 3); return Math.round(128 + (Math.pow(ridge, 3) - 0.3) * 90 + (b - 0.5) * 40); });
    } },
  { id: 'halftone', name: 'Halftone', mode: 5, size: 1024, draw(g, S) {
      g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.fillStyle = '#000'; const step = 9;
      for (let y = 0; y < S; y += step) for (let x = (y / step) % 2 ? step / 2 : 0; x < S; x += step) { const r = 1.2 + 2.6 * (0.5 + 0.5 * Math.sin(x * 0.006) * Math.cos(y * 0.006)); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    } },
  { id: 'dirt', name: 'Dirt', mode: 2, size: 1024, draw(g, S) {
      g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); const rnd = mulberry32(77); g.fillStyle = '#000';
      for (let i = 0; i < 2600; i++) { g.globalAlpha = 0.08 + rnd() * 0.4; const r = Math.pow(rnd(), 4) * 4 + 0.4; g.beginPath(); g.arc(rnd() * S, rnd() * S, r, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    } },
  { id: 'leaf', name: 'Bokeh Dots', mode: 3, size: 1024, draw(g, S) {
      g.fillStyle = '#000'; g.fillRect(0, 0, S, S); const rnd = mulberry32(9);
      for (let i = 0; i < 70; i++) { const r = S * (0.01 + rnd() * 0.05); const x = rnd() * S, y = rnd() * S; g.globalAlpha = 0.12 + rnd() * 0.25; const gr = g.createRadialGradient(x, y, r * 0.7, x, y, r); gr.addColorStop(0, '#fff6dc'); gr.addColorStop(1, 'rgba(255,246,220,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    } },
];

const cache = new Map();
/** Render (and memoise) the canvas for a lighting / texture preset. */
export function layerCanvas(kind, preset) {
  const key = kind + ':' + preset.id;
  if (cache.has(key)) return cache.get(key);
  const S = preset.size || 512;
  const c = makeCanvas(S, S), g = c.getContext('2d');
  g.fillStyle = kind === 'light' && preset.mode === 2 ? '#fff' : '#000'; g.fillRect(0, 0, S, S);
  if (preset.draw) preset.draw(g, S);
  cache.set(key, c);
  return c;
}

/** 512x512 tileable-ish RGB noise for grain (POT so it can REPEAT on WebGL1). */
export function grainData() {
  const S = 512, d = new Uint8Array(S * S * 4), rnd = mulberry32(1234);
  for (let i = 0; i < S * S; i++) {
    // approx. gaussian via sum of uniforms
    const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 0.5 + 0.5;
    const m = gauss();
    d[i * 4] = clamp(Math.round(m * 255), 0, 255);
    d[i * 4 + 1] = clamp(Math.round(gauss() * 255), 0, 255);
    d[i * 4 + 2] = clamp(Math.round(gauss() * 255), 0, 255);
    d[i * 4 + 3] = 255;
  }
  return { data: d, size: S };
}
