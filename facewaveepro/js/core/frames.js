// Facewavee Pro — procedural frames (all designs original, drawn with Canvas2D).
// Each frame draws an RGBA overlay at image resolution; transparent pixels show the photo.
import { makeNoise2D, mulberry32, hexToRgb, luma, makeCanvas } from './util.js';

function ring(g, w, h, t) { g.fillRect(0, 0, w, t); g.fillRect(0, h - t, w, t); g.fillRect(0, t, t, h - 2 * t); g.fillRect(w - t, t, t, h - 2 * t); }
function roundRectPath(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function contrast(col, a = 0.55) { const [r, g, b] = hexToRgb(col); return luma(r, g, b) > 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`; }
function shade(col, k) { const [r, g, b] = hexToRgb(col); const f = v => Math.round(Math.max(0, Math.min(1, k > 0 ? v + (1 - v) * k : v * (1 + k))) * 255); return `rgb(${f(r)},${f(g)},${f(b)})`; }

/** Trace the perimeter of an inset rectangle with a noisy inward offset. */
function noisyInnerPath(g, w, h, inset, amp, freq, noise, rough = 0, rnd = Math.random) {
  const per = 2 * (w + h), step = Math.max(2, Math.min(w, h) / 220);
  const pts = [];
  for (let s = 0; s < per; s += step) {
    let x, y, nx, ny;
    if (s < w) { x = s; y = 0; nx = 0; ny = 1; }
    else if (s < w + h) { x = w; y = s - w; nx = -1; ny = 0; }
    else if (s < 2 * w + h) { x = w - (s - w - h); y = h; nx = 0; ny = -1; }
    else { x = 0; y = h - (s - 2 * w - h); nx = 1; ny = 0; }
    const n = noise(s * freq, 3.7) * 0.75 + noise(s * freq * 4.3, 9.1) * 0.25;
    const off = inset + (n - 0.5) * 2 * amp + (rough ? (rnd() - 0.5) * rough : 0);
    // pull corners inward so the edge stays inside on both sides
    pts.push([x + nx * off + (nx === 0 ? 0 : 0), y + ny * off]);
  }
  // clamp the corner regions: points near corners get inset on both axes
  for (const p of pts) { p[0] = Math.min(Math.max(p[0], inset * 0.35), w - inset * 0.35); p[1] = Math.min(Math.max(p[1], inset * 0.35), h - inset * 0.35); }
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
}
function outsideOf(g, w, h, pathFn) { g.beginPath(); g.rect(0, 0, w, h); pathFn(); g.fill('evenodd'); }
function edgeDistance(x, y, w, h) { return Math.min(x, y, w - x, h - y); }

export const CLASSIC = [
  { id: 'c-hair', name: 'Hairline', draw(g, w, h, o) { g.fillStyle = o.color; ring(g, w, h, Math.max(2, o.u * 1)); } },
  { id: 'c-thin', name: 'Thin', draw(g, w, h, o) { g.fillStyle = o.color; ring(g, w, h, o.u * 2.2); } },
  { id: 'c-bold', name: 'Bold', draw(g, w, h, o) { g.fillStyle = o.color; ring(g, w, h, o.u * 5); } },
  { id: 'c-round', name: 'Rounded', draw(g, w, h, o) { const t = o.u * 2.4; g.fillStyle = o.color; outsideOf(g, w, h, () => roundRectPath(g, t, t, w - 2 * t, h - 2 * t, o.u * 7)); } },
  { id: 'c-double', name: 'Double', draw(g, w, h, o) { g.fillStyle = o.color; ring(g, w, h, o.u * 2.4); g.strokeStyle = o.color; g.lineWidth = o.u * 0.6; const i = o.u * 4.6; g.strokeRect(i, i, w - 2 * i, h - 2 * i); } },
  { id: 'c-inset', name: 'Inset', draw(g, w, h, o) { g.strokeStyle = o.color; g.lineWidth = Math.max(1.5, o.u * 0.5); const i = o.u * 3.6; g.strokeRect(i, i, w - 2 * i, h - 2 * i); } },
  { id: 'c-gallery', name: 'Gallery', draw(g, w, h, o) {
      const t = o.u * 9; g.fillStyle = o.color; ring(g, w, h, t);
      g.strokeStyle = contrast(o.color, 0.35); g.lineWidth = Math.max(1, o.u * 0.35); g.strokeRect(t - o.u * 0.9, t - o.u * 0.9, w - 2 * t + o.u * 1.8, h - 2 * t + o.u * 1.8);
    } },
  { id: 'c-instant', name: 'Instant', draw(g, w, h, o) { const s = o.u * 4.2; g.fillStyle = o.color; g.fillRect(0, 0, w, s); g.fillRect(0, 0, s, h); g.fillRect(w - s, 0, s, h); g.fillRect(0, h - o.u * 17, w, o.u * 17); } },
  { id: 'c-film', name: 'Film', draw(g, w, h, o) {
      const b = o.u * 8; g.fillStyle = o.color; g.fillRect(0, 0, w, b); g.fillRect(0, h - b, w, b);
      g.globalCompositeOperation = 'destination-out';
      const hw = o.u * 2.6, hh = o.u * 3.4, gap = o.u * 6;
      for (let x = gap / 2; x < w; x += gap) { g.beginPath(); roundRectPath(g, x, (b - hh) / 2, hw, hh, o.u * 0.6); g.fill(); g.beginPath(); roundRectPath(g, x, h - b + (b - hh) / 2, hw, hh, o.u * 0.6); g.fill(); }
      g.globalCompositeOperation = 'source-over';
    } },
  { id: 'c-stamp', name: 'Stamp', draw(g, w, h, o) {
      const t = o.u * 5; g.fillStyle = o.color; ring(g, w, h, t);
      g.globalCompositeOperation = 'destination-out'; const r = o.u * 1.4, step = r * 3.2;
      for (let x = step / 2; x < w; x += step) { g.beginPath(); g.arc(x, 0, r, 0, 7); g.arc(x, h, r, 0, 7); g.fill(); }
      for (let y = step / 2; y < h; y += step) { g.beginPath(); g.arc(0, y, r, 0, 7); g.arc(w, y, r, 0, 7); g.fill(); }
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = contrast(o.color, 0.25); g.lineWidth = Math.max(1, o.u * 0.3); g.strokeRect(t, t, w - 2 * t, h - 2 * t);
    } },
  { id: 'c-oval', name: 'Oval', draw(g, w, h, o) {
      g.fillStyle = o.color; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-out';
      g.save(); g.translate(w / 2, h / 2); g.scale(w / h, 1);
      const r = h * 0.46, gr = g.createRadialGradient(0, 0, r * 0.86, 0, 0, r);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.restore();
      g.globalCompositeOperation = 'source-over';
    } },
  { id: 'c-circle', name: 'Circle', draw(g, w, h, o) { g.fillStyle = o.color; outsideOf(g, w, h, () => { g.arc(w / 2, h / 2, Math.min(w, h) * 0.45, 0, Math.PI * 2); }); g.strokeStyle = contrast(o.color, 0.3); g.lineWidth = o.u * 0.4; g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) * 0.45, 0, 7); g.stroke(); } },
  { id: 'c-corner', name: 'Corners', draw(g, w, h, o) {
      g.strokeStyle = o.color; g.lineWidth = o.u * 0.9; g.lineCap = 'square'; const i = o.u * 4, L = o.u * 13;
      g.beginPath();
      g.moveTo(i, i + L); g.lineTo(i, i); g.lineTo(i + L, i);
      g.moveTo(w - i - L, i); g.lineTo(w - i, i); g.lineTo(w - i, i + L);
      g.moveTo(w - i, h - i - L); g.lineTo(w - i, h - i); g.lineTo(w - i - L, h - i);
      g.moveTo(i + L, h - i); g.lineTo(i, h - i); g.lineTo(i, h - i - L);
      g.stroke();
    } },
  { id: 'c-dots', name: 'Dotted', draw(g, w, h, o) {
      g.fillStyle = o.color; const i = o.u * 3.2, r = o.u * 0.55, s = o.u * 2.6;
      for (let x = i; x <= w - i + 0.1; x += (w - 2 * i) / Math.round((w - 2 * i) / s)) { g.beginPath(); g.arc(x, i, r, 0, 7); g.arc(x, h - i, r, 0, 7); g.fill(); }
      for (let y = i; y <= h - i + 0.1; y += (h - 2 * i) / Math.round((h - 2 * i) / s)) { g.beginPath(); g.arc(i, y, r, 0, 7); g.arc(w - i, y, r, 0, 7); g.fill(); }
    } },
  { id: 'c-dash', name: 'Dashed', draw(g, w, h, o) { g.strokeStyle = o.color; g.lineWidth = o.u * 0.7; g.setLineDash([o.u * 3.2, o.u * 2]); const i = o.u * 3.2; g.strokeRect(i, i, w - 2 * i, h - 2 * i); g.setLineDash([]); } },
  { id: 'c-bevel', name: 'Bevel', draw(g, w, h, o) {
      const t = o.u * 5.5;
      const quad = (pts, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(...pts[0]); pts.slice(1).forEach(p => g.lineTo(...p)); g.closePath(); g.fill(); };
      quad([[0, 0], [w, 0], [w - t, t], [t, t]], shade(o.color, 0.35));
      quad([[0, 0], [t, t], [t, h - t], [0, h]], shade(o.color, 0.15));
      quad([[w, 0], [w, h], [w - t, h - t], [w - t, t]], shade(o.color, -0.25));
      quad([[0, h], [t, h - t], [w - t, h - t], [w, h]], shade(o.color, -0.4));
    } },
  { id: 'c-shadow', name: 'Shadow Box', draw(g, w, h, o) {
      const t = o.u * 6, d = o.u * 3.5; g.fillStyle = o.color; ring(g, w, h, t);
      const lg = (x0, y0, x1, y1, x, y, ww, hh) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x, y, ww, hh); };
      lg(0, t, 0, t + d, t, t, w - 2 * t, d); lg(t, 0, t + d, 0, t, t, d, h - 2 * t);
      lg(0, h - t, 0, h - t - d * 0.5, t, h - t - d * 0.5, w - 2 * t, d * 0.5); lg(w - t, 0, w - t - d * 0.5, 0, w - t - d * 0.5, t, d * 0.5, h - 2 * t);
    } },
  { id: 'c-cinema', name: 'Cinema', draw(g, w, h, o) { g.fillStyle = o.color; const target = w / 2.35; const b = target < h ? (h - target) / 2 : o.u * 6; g.fillRect(0, 0, w, b); g.fillRect(0, h - b, w, b); } },
];

export const ARTISTIC = [
  { id: 'a-brush', name: 'Brush', draw(g, w, h, o) { g.fillStyle = o.color; outsideOf(g, w, h, () => noisyInnerPath(g, w, h, o.u * 5.5, o.u * 3.2, 0.012 / o.u * 3, o.noise, o.u * 0.5, o.rnd)); } },
  { id: 'a-torn', name: 'Torn', draw(g, w, h, o) {
      g.fillStyle = shade(o.color, 0.25); outsideOf(g, w, h, () => noisyInnerPath(g, w, h, o.u * 6.2, o.u * 2.2, 0.02 / o.u * 3, o.noise, o.u * 1.6, o.rnd));
      g.fillStyle = o.color; outsideOf(g, w, h, () => noisyInnerPath(g, w, h, o.u * 5, o.u * 2.2, 0.02 / o.u * 3, o.noise, o.u * 1.2, o.rnd));
    } },
  { id: 'a-spray', name: 'Spray', draw(g, w, h, o) {
      g.fillStyle = o.color; const depth = o.u * 12, n = Math.min(90000, Math.round((w + h) * 2 * depth / (o.u * o.u * 0.9)));
      for (let i = 0; i < n; i++) {
        const side = o.rnd() * 4 | 0, t = o.rnd(), d = Math.pow(o.rnd(), 2.2) * depth;
        let x, y; if (side === 0) { x = t * w; y = d; } else if (side === 1) { x = t * w; y = h - d; } else if (side === 2) { x = d; y = t * h; } else { x = w - d; y = t * h; }
        const r = o.u * (0.15 + o.rnd() * 0.45); g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      ring(g, w, h, o.u * 1.6);
    } },
  { id: 'a-water', name: 'Watercolor', draw(g, w, h, o) {
      for (let k = 0; k < 6; k++) {
        g.globalAlpha = 0.22; g.fillStyle = o.color;
        outsideOf(g, w, h, () => noisyInnerPath(g, w, h, o.u * (3 + k * 1.6), o.u * (2.5 + k * 0.4), (0.008 + k * 0.002) / o.u * 3, makeNoise2D(100 + k), 0, o.rnd));
      }
      g.globalAlpha = 1;
    } },
  { id: 'a-splat', name: 'Splatter', draw(g, w, h, o) {
      g.fillStyle = o.color; const corners = [[0, 0], [w, 0], [0, h], [w, h]];
      for (const [cx, cy] of corners) {
        for (let i = 0; i < 26; i++) { const a = o.rnd() * Math.PI * 2, d = Math.pow(o.rnd(), 1.6) * o.u * 22, r = o.u * (0.6 + o.rnd() * 4.5) * (1 - d / (o.u * 26)); g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, Math.max(0.5, r), 0, 7); g.fill(); }
        for (let i = 0; i < 40; i++) { const a = o.rnd() * Math.PI * 2, d = o.u * (10 + o.rnd() * 26); g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, o.u * (0.2 + o.rnd() * 0.7), 0, 7); g.fill(); }
      }
    } },
  { id: 'a-sketch', name: 'Sketch', draw(g, w, h, o) {
      g.strokeStyle = o.color; g.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        g.globalAlpha = 0.5 + o.rnd() * 0.4; g.lineWidth = o.u * (0.2 + o.rnd() * 0.35);
        const j = () => (o.rnd() - 0.5) * o.u * 2.2, i = o.u * (3 + o.rnd() * 1.5);
        g.beginPath(); g.moveTo(i + j() - o.u * 3, i + j()); g.lineTo(w - i + j() + o.u * 3, i + j());
        g.moveTo(w - i + j(), i + j() - o.u * 3); g.lineTo(w - i + j(), h - i + j() + o.u * 3);
        g.moveTo(w - i + j() + o.u * 3, h - i + j()); g.lineTo(i + j() - o.u * 3, h - i + j());
        g.moveTo(i + j(), h - i + j() + o.u * 3); g.lineTo(i + j(), i + j() - o.u * 3); g.stroke();
      }
      g.globalAlpha = 1;
    } },
  { id: 'a-burnt', name: 'Burnt', draw(g, w, h, o) {
      for (let k = 0; k < 9; k++) {
        g.globalAlpha = 0.16; g.fillStyle = k < 3 ? '#000' : o.color;
        outsideOf(g, w, h, () => noisyInnerPath(g, w, h, o.u * (1 + k * 1.5), o.u * 2.8, 0.01 / o.u * 3, makeNoise2D(300 + k), 0, o.rnd));
      }
      g.globalAlpha = 1;
    } },
  { id: 'a-halftone', name: 'Halftone', draw(g, w, h, o) {
      g.fillStyle = o.color; const step = o.u * 2.2, depth = o.u * 14;
      for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) {
        const d = edgeDistance(x, y, w, h); if (d > depth) continue;
        const r = step * 0.62 * (1 - d / depth); if (r < 0.3) continue;
        g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    } },
  { id: 'a-waves', name: 'Waves', draw(g, w, h, o) {
      g.fillStyle = o.color; const base = o.u * 4.5, amp = o.u * 1.6, per = o.u * 9;
      outsideOf(g, w, h, () => {
        const pts = []; const step = Math.max(2, o.u * 0.5);
        for (let x = 0; x <= w; x += step) pts.push([x, base + Math.sin(x / per * Math.PI * 2) * amp]);
        for (let y = 0; y <= h; y += step) pts.push([w - base - Math.sin(y / per * Math.PI * 2) * amp, y]);
        for (let x = w; x >= 0; x -= step) pts.push([x, h - base - Math.sin(x / per * Math.PI * 2) * amp]);
        for (let y = h; y >= 0; y -= step) pts.push([base + Math.sin(y / per * Math.PI * 2) * amp, y]);
        const cl = p => [Math.min(Math.max(p[0], base - amp), w - base + amp), Math.min(Math.max(p[1], base - amp), h - base + amp)];
        g.moveTo(...cl(pts[0])); pts.forEach(p => g.lineTo(...cl(p))); g.closePath();
      });
    } },
  { id: 'a-geo', name: 'Geometric', draw(g, w, h, o) {
      const t = o.u * 6, n = Math.max(6, Math.round(w / (t * 1.5))), m = Math.max(6, Math.round(h / (t * 1.5)));
      const tri = (a, b, c, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.closePath(); g.fill(); };
      const c1 = o.color, c2 = shade(o.color, luma(...hexToRgb(o.color)) > 0.5 ? -0.25 : 0.3);
      for (let i = 0; i < n; i++) { const x0 = i * w / n, x1 = (i + 1) * w / n, xm = (x0 + x1) / 2; tri([x0, 0], [x1, 0], [xm, t], i % 2 ? c1 : c2); tri([x0, h], [x1, h], [xm, h - t], i % 2 ? c2 : c1); }
      for (let i = 0; i < m; i++) { const y0 = i * h / m, y1 = (i + 1) * h / m, ym = (y0 + y1) / 2; tri([0, y0], [0, y1], [t, ym], i % 2 ? c2 : c1); tri([w, y0], [w, y1], [w - t, ym], i % 2 ? c1 : c2); }
    } },
  { id: 'a-mosaic', name: 'Mosaic', draw(g, w, h, o) {
      const s = o.u * 3.2, rows = 2;
      for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
        const d = edgeDistance(x + s / 2, y + s / 2, w, h); if (d > s * rows) continue;
        g.fillStyle = shade(o.color, (o.rnd() - 0.5) * 0.5); g.fillRect(x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.88);
      }
    } },
  { id: 'a-feather', name: 'Feather', draw(g, w, h, o) {
      const d = o.u * 13, [r, gg, b] = hexToRgb(o.color).map(v => Math.round(v * 255));
      const c0 = `rgba(${r},${gg},${b},1)`, c1 = `rgba(${r},${gg},${b},0)`;
      const lg = (x0, y0, x1, y1, x, y, ww, hh) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fillRect(x, y, ww, hh); };
      g.globalCompositeOperation = 'source-over';
      lg(0, 0, 0, d, 0, 0, w, d); lg(0, h, 0, h - d, 0, h - d, w, d); lg(0, 0, d, 0, 0, 0, d, h); lg(w, 0, w - d, 0, w - d, 0, d, h);
    } },
];

export const FRAME_COLORS = ['#ffffff', '#000000', '#f3ecdf', '#8c8c8c', '#3a3a3a', '#e9d6c3', '#c8b6a6', '#b33a3a', '#2f4a6b', '#3f5e46', '#d9b54a', '#e8b7c8'];

/** Draw a frame overlay at w x h. */
export function renderFrame(frame, w, h, color, seed = 7) {
  const c = makeCanvas(w, h), g = c.getContext('2d');
  if (!frame) return c;
  const o = { color, u: Math.min(w, h) / 100, rnd: mulberry32(seed), noise: makeNoise2D(seed) };
  frame.draw(g, w, h, o);
  return c;
}
