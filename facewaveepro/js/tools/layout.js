// Facewavee Pro — Frames, Crop and Compare (before/after collage).
import { Tool } from './base.js';
import { OVERLAY_COMPOSE } from '../core/shaders.js';
import { CLASSIC, ARTISTIC, FRAME_COLORS, renderFrame } from '../core/frames.js';
import { LAYOUTS, renderCollage } from '../core/collage.js';
import { clamp, makeCanvas, pixelsToCanvas } from '../core/util.js';

/* ================================================================== */
export class FramesTool extends Tool {
  static id = 'frames'; static title = 'Frames';
  constructor(app) {
    super(app);
    this.tab = 'classic'; this.frame = null; this.color = this.pref('color', '#ffffff'); this.paper = false; this.seed = 7;
  }
  async enter() {
    this.base = this.doc.tex;
    this.progs = this.app.progPair('overlay', OVERLAY_COMPOSE);
    this.over = this.g.tex(4, 4);
    const s = this.doc.current(), src = pixelsToCanvas(s.data, s.w, s.h);
    const S = 120, m = Math.min(s.w, s.h);
    this.thumbBase = makeCanvas(S, S);
    const tg = this.thumbBase.getContext('2d'); tg.imageSmoothingQuality = 'high';
    tg.drawImage(src, (s.w - m) / 2, (s.h - m) / 2, m, m, 0, 0, S, S);
  }
  list() { return this.tab === 'classic' ? CLASSIC : ARTISTIC; }
  rebuild() {
    const c = renderFrame(this.frame, this.base.w, this.base.h, this.color, this.seed);
    this.over.upload(c);
    this.app.requestRender();
  }
  uniforms() { return { u_base: this.base, u_over: this.over, u_paper: this.frame && this.paper ? 1 : 0, u_img: [this.base.w, this.base.h] }; }
  render(v, clip) { this.app.drawComposite(this.progs.view, this.uniforms(), [this.base.w, this.base.h], v, clip); }
  thumb(f) {
    const S = 120, c = makeCanvas(S, S), g = c.getContext('2d');
    g.drawImage(this.thumbBase, 0, 0);
    if (f) g.drawImage(renderFrame(f, 600, 600, this.color, this.seed), 0, 0, S, S);
    return c;
  }
  select(f) { this.frame = f; this.changed = !!f; this.app.withBusy(null, () => this.rebuild()); this.app.ui.refreshTool(); }
  get isDirty() { return !!this.frame; }
  async apply() {
    if (!this.frame) return null;
    const out = this.g.target(this.base.w, this.base.h);
    this.g.pass(this.progs.pass, out, this.uniforms());
    return out;
  }
  dispose() { if (this.over) this.over.dispose(); }
  buildPanel(P) {
    P.tabs([{ id: 'classic', label: 'Classic' }, { id: 'artistic', label: 'Artistic' }], this.tab, t => { this.tab = t; this.app.ui.refreshTool(); });
    const items = [{ id: 'none', name: 'None', thumb: () => this.thumb(null) }, ...this.list().map(f => ({ id: f.id, name: f.name, thumb: () => this.thumb(f) }))];
    P.items(items, this.frame ? this.frame.id : 'none', id => this.select(id === 'none' ? null : this.list().find(f => f.id === id)), { cacheKey: 'frames-' + this.tab + this.color + this.seed });
    P.swatches(FRAME_COLORS.map(h => ({ id: h, name: h, hex: h })), this.color, s => { this.color = s.hex; this.setPref('color', s.hex); if (this.frame) this.rebuild(); this.app.ui.refreshTool(); });
    P.toggle('Paper texture', this.paper, v => { this.paper = v; this.app.requestRender(); });
    if (this.tab === 'artistic') P.button('Shuffle', 'shuffle', () => { this.seed = (this.seed * 7919 + 13) % 100000; if (this.frame) this.rebuild(); this.app.ui.refreshTool(); });
  }
  static help = { title: 'Frames', items: [['palette', 'Pick a Classic or Artistic frame'], ['palette', 'Choose the frame colour'], ['paper', 'Add a paper texture for a printed look']] };
}

/* ================================================================== */
const RATIOS = [
  { id: 'free', label: 'Free', r: 0 }, { id: 'orig', label: 'Original', r: -1 }, { id: '1:1', label: '1:1', r: 1 },
  { id: '4:3', label: '4:3', r: 4 / 3 }, { id: '3:2', label: '3:2', r: 3 / 2 }, { id: '16:10', label: '16:10', r: 16 / 10 },
  { id: '16:9', label: '16:9', r: 16 / 9 }, { id: '2.35:1', label: '2.35:1', r: 2.35 },
];

export class CropTool extends Tool {
  static id = 'crop'; static title = 'Crop';
  constructor(app) { super(app); this.ratioId = 'free'; this.portrait = false; this.rot = 0; this.flipH = false; this.flipV = false; this.angle = 0; }
  async enter() {
    const s = this.doc.current();
    this.src = pixelsToCanvas(s.data, s.w, s.h);
    this.tex = null;
    this.rebuildWork(true);
  }
  rebuildWork(resetRect) {
    const s = this.src, swap = this.rot % 2 === 1;
    const W = swap ? s.height : s.width, H = swap ? s.width : s.height;
    const c = makeCanvas(W, H), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.translate(W / 2, H / 2);
    const a = this.angle * Math.PI / 180;
    if (a) { const k = Math.max((W * Math.abs(Math.cos(a)) + H * Math.abs(Math.sin(a))) / W, (W * Math.abs(Math.sin(a)) + H * Math.abs(Math.cos(a))) / H); g.rotate(a); g.scale(k, k); }
    g.rotate(this.rot * Math.PI / 2);
    g.scale(this.flipH ? -1 : 1, this.flipV ? -1 : 1);
    g.drawImage(s, -s.width / 2, -s.height / 2);
    this.work = c;
    if (this.tex && (this.tex.w !== W || this.tex.h !== H)) { this.tex.dispose(); this.tex = null; }
    if (!this.tex) this.tex = this.g.fromSource(c); else this.tex.upload(c);
    if (resetRect || !this.rect || this.rect.x + this.rect.w > W + 0.5 || this.rect.y + this.rect.h > H + 0.5) this.resetRect();
    this.app.view.setImage(W, H, true);
    this.app.requestRender();
  }
  dims() { return [this.work.width, this.work.height]; }
  ratio() {
    const R = RATIOS.find(r => r.id === this.ratioId);
    let r = R.r === -1 ? this.src.width / this.src.height : R.r;
    if (r && this.portrait) r = 1 / r;
    return r;
  }
  resetRect() {
    const W = this.work.width, H = this.work.height, r = this.ratio();
    if (!r) this.rect = { x: 0, y: 0, w: W, h: H };
    else { let w = W, h = w / r; if (h > H) { h = H; w = h * r; } this.rect = { x: (W - w) / 2, y: (H - h) / 2, w, h }; }
  }
  setRatio(id) {
    if (id === this.ratioId && id !== 'free') this.portrait = !this.portrait; else this.portrait = false;
    this.ratioId = id; this.resetRect(); this.changed = true; this.app.ui.refreshTool(); this.app.requestRender();
  }
  render(v, clip) { this.app.drawImage(this.tex, v, clip); }
  /* drag handles: corners, edges, or move */
  hitTest(ip) {
    const R = this.rect, t = 30 / this.app.view.s;
    const nearX = Math.abs(ip.x - R.x) < t ? 'l' : Math.abs(ip.x - (R.x + R.w)) < t ? 'r' : '';
    const nearY = Math.abs(ip.y - R.y) < t ? 't' : Math.abs(ip.y - (R.y + R.h)) < t ? 'b' : '';
    const inX = ip.x > R.x - t && ip.x < R.x + R.w + t, inY = ip.y > R.y - t && ip.y < R.y + R.h + t;
    if (nearX && nearY) return nearY + nearX;
    if (nearX && inY) return nearX;
    if (nearY && inX) return nearY;
    if (ip.x > R.x && ip.x < R.x + R.w && ip.y > R.y && ip.y < R.y + R.h) return 'move';
    return null;
  }
  wantsOneFinger(p) { return !!this.hitTest(p.img); }
  down(p) { this.drag = { h: this.hitTest(p.img), x: p.img.x, y: p.img.y, r0: { ...this.rect } }; this.app.requestRender(); }
  move(p) {
    const d = this.drag; if (!d || !d.h) return;
    const W = this.work.width, H = this.work.height, dx = p.img.x - d.x, dy = p.img.y - d.y, r0 = d.r0, MIN = Math.max(16, 48 / this.app.view.s);
    if (d.h === 'move') { this.rect.x = clamp(r0.x + dx, 0, W - r0.w); this.rect.y = clamp(r0.y + dy, 0, H - r0.h); }
    else {
      let x0 = r0.x, y0 = r0.y, x1 = r0.x + r0.w, y1 = r0.y + r0.h;
      if (d.h.includes('l')) x0 = clamp(r0.x + dx, 0, x1 - MIN);
      if (d.h.includes('r')) x1 = clamp(x1 + dx, x0 + MIN, W);
      if (d.h.includes('t')) y0 = clamp(r0.y + dy, 0, y1 - MIN);
      if (d.h.includes('b')) y1 = clamp(y1 + dy, y0 + MIN, H);
      const r = this.ratio();
      if (r) {
        let w = x1 - x0, h = y1 - y0;
        const horizontalDriven = d.h === 'l' || d.h === 'r' || (d.h.length === 2 && Math.abs(dx) > Math.abs(dy));
        if (horizontalDriven) h = w / r; else w = h * r;
        // fit inside the image, anchored at the opposite side
        const ax = d.h.includes('l') ? x1 : x0, ay = d.h.includes('t') ? y1 : y0;
        const maxW = d.h.includes('l') ? ax : W - ax, maxH = d.h.includes('t') ? ay : H - ay;
        if (d.h === 't' || d.h === 'b') { const cx = r0.x + r0.w / 2; w = Math.min(w, 2 * Math.min(cx, W - cx)); h = w / r; }
        if (d.h === 'l' || d.h === 'r') { const cy = r0.y + r0.h / 2; h = Math.min(h, 2 * Math.min(cy, H - cy)); w = h * r; }
        if (w > maxW) { w = maxW; h = w / r; } if (h > maxH) { h = maxH; w = h * r; }
        if (d.h === 't' || d.h === 'b') { x0 = r0.x + r0.w / 2 - w / 2; } else x0 = d.h.includes('l') ? ax - w : ax;
        if (d.h === 'l' || d.h === 'r') { y0 = r0.y + r0.h / 2 - h / 2; } else y0 = d.h.includes('t') ? ay - h : ay;
        x1 = x0 + w; y1 = y0 + h;
      }
      this.rect = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    this.changed = true; this.app.requestRender();
  }
  up() { this.drag = null; this.app.requestRender(); }
  cancel() { if (this.drag) this.rect = this.drag.r0; this.drag = null; }
  overlay(o) { o.crop(this.rect, this.work.width, this.work.height, !!this.drag); }
  get isDirty() {
    const R = this.rect;
    return this.rot !== 0 || this.flipH || this.flipV || this.angle !== 0 || R.x > 0.5 || R.y > 0.5 || Math.abs(R.w - this.work.width) > 0.5 || Math.abs(R.h - this.work.height) > 0.5;
  }
  async apply() {
    if (!this.isDirty) return null;
    const R = this.rect, w = Math.max(1, Math.round(R.w)), h = Math.max(1, Math.round(R.h));
    const c = makeCanvas(w, h), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(this.work, R.x, R.y, R.w, R.h, 0, 0, w, h);
    return this.g.fromSource(c, { target: true });
  }
  dispose() { if (this.tex) this.tex.dispose(); this.app.view.setImage(this.doc.w, this.doc.h, true); }
  buildPanel(P) {
    P.chips(RATIOS.map(r => ({ id: r.id, label: r.id === this.ratioId && this.portrait ? r.label.split(':').reverse().join(':') : r.label })), this.ratioId, id => this.setRatio(id));
    P.button('Rotate', 'rotate', () => { this.rot = (this.rot + 1) % 4; this.changed = true; this.rebuildWork(true); });
    P.button('Flip', 'flip', () => { this.flipH = !this.flipH; this.changed = true; this.rebuildWork(false); });
    P.button('Flip V', 'flipv', () => { this.flipV = !this.flipV; this.changed = true; this.rebuildWork(false); });
    P.button('Reset', 'restore', () => { this.rot = 0; this.flipH = this.flipV = false; this.angle = 0; this.ratioId = 'free'; this.portrait = false; this.rebuildWork(true); this.app.ui.refreshTool(); });
    P.slider('Straighten', -45, 45, this.angle, v => { this.angle = v; this.changed = true; clearTimeout(this._t); this._t = setTimeout(() => this.rebuildWork(false), 60); }, { fmt: v => (v > 0 ? '+' : '') + v + '°', advanced: true, center: true });
  }
  static help = { title: 'Crop', items: [['ratio', 'Choose a ratio — tap it again for portrait'], ['drag', 'Drag the corners and edges, drag inside to move'], ['rotate', 'Rotate, flip or straighten the photo']] };
}

/* ================================================================== */
export class CompareTool extends Tool {
  static id = 'compare'; static title = 'Compare';
  constructor(app) { super(app); this.layout = this.pref('layout', 'side'); this.labels = this.pref('labels', true); this.theme = this.pref('theme', 'light'); this.split = 0.5; this.applyIcon = 'share'; }
  async enter() {
    this.before = this.doc.originalCanvas(); this.after = this.doc.canvas();
    this.tex = null; this.rebuild();
  }
  rebuild() {
    this.out = renderCollage(this.before, this.after, { layout: this.layout, labels: this.labels, theme: this.theme, split: this.split });
    if (this.tex && (this.tex.w !== this.out.width || this.tex.h !== this.out.height)) { this.tex.dispose(); this.tex = null; }
    if (!this.tex) this.tex = this.g.fromSource(this.out); else this.tex.upload(this.out);
    const [w, h] = this.dims();
    if (this.app.view.iw !== w || this.app.view.ih !== h) this.app.view.setImage(w, h, true);
    this.app.requestRender();
  }
  dims() { return [this.out.width, this.out.height]; }
  render(v, clip) { this.app.drawImage(this.tex, v, clip); }
  wantsOneFinger() { return this.layout === 'split' || this.layout === 'diagonal'; }
  down(p) { this.move(p); }
  move(p) { this.split = clamp(p.img.x / this.out.width, 0.05, 0.95); clearTimeout(this._t); this._t = setTimeout(() => this.rebuild(), 0); }
  up() {}
  get isDirty() { return true; }
  async apply() { await this.app.shareCanvas(this.out, this.doc.name + '-before-after'); return null; }
  dispose() { if (this.tex) this.tex.dispose(); this.app.view.setImage(this.doc.w, this.doc.h, true); }
  buildPanel(P) {
    P.chips(LAYOUTS.map(l => ({ id: l.id, label: l.name })), this.layout, id => { this.layout = id; this.setPref('layout', id); this.rebuild(); this.app.ui.refreshTool(); });
    P.toggle('Labels', this.labels, v => { this.labels = v; this.setPref('labels', v); this.rebuild(); });
    P.chips([{ id: 'light', label: 'White' }, { id: 'dark', label: 'Black' }], this.theme, id => { this.theme = id; this.setPref('theme', id); this.rebuild(); this.app.ui.refreshTool(); });
  }
  static help = { title: 'Compare', items: [['palette', 'Pick a before/after layout'], ['drag', 'Drag the divider on Split and Diagonal'], ['share', 'Tap the share button to save or send the picture']] };
}
