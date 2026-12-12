// Facewavee Pro — before / after collage layouts (original designs).
import { makeCanvas } from './util.js';

export const LAYOUTS = [
  { id: 'side', name: 'Side by Side' },
  { id: 'stack', name: 'Top & Bottom' },
  { id: 'split', name: 'Split' },
  { id: 'diagonal', name: 'Diagonal' },
  { id: 'inset', name: 'Inset' },
  { id: 'cards', name: 'Cards' },
];

const MAX_OUT = 4096;

function cover(g, img, x, y, w, h) {
  const k = Math.max(w / img.width, h / img.height);
  const sw = w / k, sh = h / k;
  g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}
function label(g, text, x, y, size, theme, align = 'left') {
  g.save();
  g.font = `600 ${size}px -apple-system, "Helvetica Neue", Arial, sans-serif`;
  const pad = size * 0.55, tw = g.measureText(text).width, bw = tw + pad * 2, bh = size * 1.75;
  const bx = align === 'right' ? x - bw : align === 'center' ? x - bw / 2 : x;
  g.fillStyle = theme === 'dark' ? 'rgba(0,0,0,0.72)' : 'rgba(255,255,255,0.86)';
  g.beginPath(); const r = bh / 2;
  g.moveTo(bx + r, y); g.arcTo(bx + bw, y, bx + bw, y + bh, r); g.arcTo(bx + bw, y + bh, bx, y + bh, r); g.arcTo(bx, y + bh, bx, y, r); g.arcTo(bx, y, bx + bw, y, r); g.fill();
  g.fillStyle = theme === 'dark' ? '#fff' : '#000';
  g.textBaseline = 'middle';
  if ('letterSpacing' in g) g.letterSpacing = (size * 0.12) + 'px';
  g.fillText(text, bx + pad, y + bh / 2 + size * 0.04);
  g.restore();
}

/**
 * before/after: canvases. opts: { layout, labels, theme: 'light'|'dark', split: 0..1 }
 * Returns a new canvas.
 */
export function renderCollage(before, after, opts) {
  const { layout = 'side', labels = true, theme = 'light', split = 0.5 } = opts || {};
  const bg = theme === 'dark' ? '#000' : '#fff', fg = theme === 'dark' ? '#fff' : '#000';
  let cw = after.width, ch = after.height;
  const capCell = (nx, ny) => { const k = Math.min(1, MAX_OUT / (cw * nx), MAX_OUT / (ch * ny)); cw = Math.round(cw * k); ch = Math.round(ch * k); };
  let c, g; const u = () => Math.min(cw, ch) / 100;

  if (layout === 'side' || layout === 'stack') {
    const horiz = layout === 'side';
    capCell(horiz ? 2 : 1, horiz ? 1 : 2);
    const gap = Math.round(u() * 1.2);
    const W = horiz ? cw * 2 + gap * 3 : cw + gap * 2, H = horiz ? ch + gap * 2 : ch * 2 + gap * 3;
    c = makeCanvas(W, H); g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const p1 = [gap, gap], p2 = horiz ? [gap * 2 + cw, gap] : [gap, gap * 2 + ch];
    cover(g, before, p1[0], p1[1], cw, ch); cover(g, after, p2[0], p2[1], cw, ch);
    if (labels) { const s = Math.max(12, u() * 3.4); label(g, 'BEFORE', p1[0] + s, p1[1] + s, s, theme); label(g, 'AFTER', p2[0] + s, p2[1] + s, s, theme); }
  } else if (layout === 'split' || layout === 'diagonal') {
    capCell(1, 1);
    c = makeCanvas(cw, ch); g = c.getContext('2d');
    cover(g, after, 0, 0, cw, ch);
    g.save(); g.beginPath();
    if (layout === 'split') g.rect(0, 0, cw * split, ch);
    else { const dx = cw * (split - 0.5) * 2; g.moveTo(0, 0); g.lineTo(cw * 0.75 + dx, 0); g.lineTo(cw * 0.25 + dx, ch); g.lineTo(0, ch); g.closePath(); }
    g.clip(); cover(g, before, 0, 0, cw, ch); g.restore();
    g.strokeStyle = fg; g.lineWidth = Math.max(2, u() * 0.6);
    g.beginPath();
    if (layout === 'split') { g.moveTo(cw * split, 0); g.lineTo(cw * split, ch); }
    else { const dx = cw * (split - 0.5) * 2; g.moveTo(cw * 0.75 + dx, 0); g.lineTo(cw * 0.25 + dx, ch); }
    g.stroke();
    if (layout === 'split') {
      const r = u() * 3.6; g.fillStyle = bg; g.beginPath(); g.arc(cw * split, ch / 2, r, 0, 7); g.fill(); g.stroke();
      g.fillStyle = fg; const a = r * 0.42;
      g.beginPath(); g.moveTo(cw * split - a * 0.4, ch / 2 - a); g.lineTo(cw * split - a * 1.4, ch / 2); g.lineTo(cw * split - a * 0.4, ch / 2 + a); g.fill();
      g.beginPath(); g.moveTo(cw * split + a * 0.4, ch / 2 - a); g.lineTo(cw * split + a * 1.4, ch / 2); g.lineTo(cw * split + a * 0.4, ch / 2 + a); g.fill();
    }
    if (labels) { const s = Math.max(12, u() * 3.4); label(g, 'BEFORE', s, ch - s * 3.2, s, theme); label(g, 'AFTER', cw - s, ch - s * 3.2, s, theme, 'right'); }
  } else if (layout === 'inset') {
    capCell(1, 1);
    c = makeCanvas(cw, ch); g = c.getContext('2d');
    cover(g, after, 0, 0, cw, ch);
    const r = Math.min(cw, ch) * 0.2, cx = cw - r - u() * 5, cy = ch - r - u() * 5;
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip(); cover(g, before, cx - r, cy - r, r * 2, r * 2); g.restore();
    g.strokeStyle = bg; g.lineWidth = Math.max(3, u() * 1.1); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
    if (labels) { const s = Math.max(12, u() * 3); label(g, 'BEFORE', cx, cy - r - s * 2.4, s, theme, 'center'); label(g, 'AFTER', s, s, s, theme); }
  } else { // cards
    capCell(2.2, 1.3);
    const m = Math.round(u() * 5), lab = labels ? Math.round(u() * 9) : 0;
    const W = cw * 2 + m * 3, H = ch + m * 2 + lab;
    c = makeCanvas(W, H); g = c.getContext('2d'); g.fillStyle = theme === 'dark' ? '#0c0c0c' : '#f2f2f2'; g.fillRect(0, 0, W, H);
    const card = (img, x, t) => {
      g.save(); g.shadowColor = 'rgba(0,0,0,0.25)'; g.shadowBlur = u() * 3; g.shadowOffsetY = u() * 0.8;
      g.fillStyle = bg; g.fillRect(x - u(), m - u(), cw + u() * 2, ch + u() * 2 + lab); g.restore();
      cover(g, img, x, m, cw, ch);
      if (labels) { g.fillStyle = fg; g.font = `600 ${Math.round(lab * 0.42)}px -apple-system, "Helvetica Neue", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + cw / 2, m + ch + lab / 2); }
    };
    card(before, m, 'BEFORE'); card(after, m * 2 + cw, 'AFTER');
  }
  return c;
}
