// Facewavee Pro — 2D overlay canvas: brush rings, loupe frame, patch circles, crop grid.
export class Overlay {
  constructor(canvas, view) { this.c = canvas; this.g = canvas.getContext('2d'); this.view = view; this.dpr = 1; }
  resize(w, h, dpr) { this.dpr = dpr; this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr); }
  clear() { const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.c.width, this.c.height); g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); }
  /** image px -> stage CSS px, honouring an optional temporary view (loupe). */
  sp(x, y) { const v = this.tv || this.view; return [x * v.s + v.x, y * v.s + v.y]; }
  ss(r) { return r * (this.tv || this.view).s; }

  ringPx(x, y, r, opts = {}) {
    const g = this.g;
    g.save();
    if (opts.dash) g.setLineDash(opts.dash);
    g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1.4; g.strokeStyle = opts.color || 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    g.restore();
  }
  brushRing(ix, iy, ir, style) { const [x, y] = this.sp(ix, iy); this.ringPx(x, y, Math.max(2, this.ss(ir)), style === 'dashed' ? { dash: [5, 5] } : {}); }
  fadeRing(ix, iy, ir, a) {
    const [x, y] = this.sp(ix, iy), g = this.g;
    g.save(); g.globalAlpha = Math.max(0, a); this.ringPx(x, y, this.ss(ir) * (1 + (1 - a) * 0.3)); g.restore();
  }
  pickerRing(ix, iy, hex) {
    const [x, y] = this.sp(ix, iy), g = this.g;
    g.save();
    g.lineWidth = 10; g.strokeStyle = hex || '#fff'; g.beginPath(); g.arc(x, y - 56, 24, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y - 56, 29, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(x, y - 56, 19, 0, Math.PI * 2); g.stroke();
    g.restore();
    this.ringPx(x, y, 6);
  }
  patch(a) {
    const g = this.g;
    const [tx, ty] = this.sp(a.tx, a.ty), [sx, sy] = this.sp(a.sx, a.sy), r = this.ss(a.r);
    const ang = Math.atan2(sy - ty, sx - tx), d = Math.hypot(sx - tx, sy - ty);
    g.save();
    if (d > r * 2.05) {
      const x0 = tx + Math.cos(ang) * r, y0 = ty + Math.sin(ang) * r, x1 = sx - Math.cos(ang) * r, y1 = sy - Math.sin(ang) * r;
      g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.lineWidth = 1.3; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      // arrow head pointing at the target
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x0, y0);
      g.lineTo(x0 + Math.cos(ang + 0.45) * 9, y0 + Math.sin(ang + 0.45) * 9); g.lineTo(x0 + Math.cos(ang - 0.45) * 9, y0 + Math.sin(ang - 0.45) * 9); g.fill();
    }
    g.restore();
    this.ringPx(tx, ty, r);
    this.ringPx(sx, sy, r, { dash: [6, 5] });
    // orientation ticks show rotation & mirroring
    const tick = (cx, cy, rot, mirror) => {
      const a0 = -Math.PI / 2 + rot; g.save(); g.lineWidth = 2; g.strokeStyle = '#fff';
      g.beginPath(); g.moveTo(cx + Math.cos(a0) * (r - 7), cy + Math.sin(a0) * (r - 7)); g.lineTo(cx + Math.cos(a0) * (r + 5), cy + Math.sin(a0) * (r + 5)); g.stroke();
      if (mirror) { g.beginPath(); g.arc(cx, cy, 3, 0, 7); g.fillStyle = '#fff'; g.fill(); }
      g.restore();
    };
    tick(tx, ty, 0, false); tick(sx, sy, a.rot, a.flip);
  }
  crop(R, W, H, dragging) {
    const g = this.g;
    const [x0, y0] = this.sp(R.x, R.y), [x1, y1] = this.sp(R.x + R.w, R.y + R.h);
    const [ix0, iy0] = this.sp(0, 0), [ix1, iy1] = this.sp(W, H);
    g.save();
    g.fillStyle = 'rgba(0,0,0,0.62)';
    g.beginPath(); g.rect(ix0, iy0, ix1 - ix0, iy1 - iy0); g.rect(x0, y0, x1 - x0, y1 - y0); g.fill('evenodd');
    g.strokeStyle = 'rgba(255,255,255,' + (dragging ? 0.55 : 0.28) + ')'; g.lineWidth = 1;
    g.beginPath();
    for (let i = 1; i < 3; i++) { const x = x0 + (x1 - x0) * i / 3, y = y0 + (y1 - y0) * i / 3; g.moveTo(x, y0); g.lineTo(x, y1); g.moveTo(x0, y); g.lineTo(x1, y); }
    g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.strokeRect(x0, y0, x1 - x0, y1 - y0);
    const L = Math.min(22, (x1 - x0) / 3, (y1 - y0) / 3); g.lineWidth = 4; g.lineCap = 'square';
    g.beginPath();
    [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]].forEach(([x, y, sx, sy]) => { g.moveTo(x + sx * L, y); g.lineTo(x, y); g.lineTo(x, y + sy * L); });
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, m = Math.min(12, L * 0.6);
    g.moveTo(mx - m, y0); g.lineTo(mx + m, y0); g.moveTo(mx - m, y1); g.lineTo(mx + m, y1);
    g.moveTo(x0, my - m); g.lineTo(x0, my + m); g.moveTo(x1, my - m); g.lineTo(x1, my + m);
    g.stroke();
    g.restore();
  }
  loupeFrame(cx, cy, r) {
    const g = this.g;
    g.save();
    g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(cx, cy, r + 1, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2; g.strokeStyle = '#fff'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    g.restore();
  }
  preview(cx, cy, r) { this.ringPx(cx, cy, r); const g = this.g; g.save(); g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.restore(); }
}
