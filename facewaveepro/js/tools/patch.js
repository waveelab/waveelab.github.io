// Facewavee Pro — Patch (healing clone) and Red Eye.
import { Tool } from './base.js';
import { PATCH_COMPOSE } from '../core/shaders.js';
import { clamp, sampleDisc, dist, TAU } from '../core/util.js';

export class PatchTool extends Tool {
  static id = 'patch'; static title = 'Patch';
  constructor(app) {
    super(app);
    this.rScreen = this.pref('radius', 40);
    this.feather = this.pref('feather', 0.45);
    this.active = null;           // { tx, ty, sx, sy, r, rot, flip }
    this.undoStack = []; this.redoStack = [];
    this.drag = null;
  }
  async enter() {
    this.wb = this.doc.tex;
    this.makeLow();
    this.progs = this.app.progPair('patch', PATCH_COMPOSE);
    this.app.tipOnce('patch-rotate', 'Tip: twist two fingers on a patch to rotate it for a better match');
  }
  makeLow() {
    if (this.low) this.low.dispose();
    this.low = this.fx.blur(this.wb, Math.max(3, Math.min(this.wb.w, this.wb.h) * 0.009));
  }
  uniforms() {
    const a = this.active;
    return {
      u_base: this.wb, u_low: this.low, u_img: [this.wb.w, this.wb.h], u_feather: this.feather,
      u_pt: a ? [a.tx, a.ty, a.sx, a.sy] : [0, 0, 0, 0],
      u_pp: a ? [a.r, Math.cos(a.rot), Math.sin(a.rot), a.flip ? -1 : 1] : [0, 1, 0, 1],
    };
  }
  render(v, clip) { this.app.drawComposite(this.progs.view, this.uniforms(), [this.wb.w, this.wb.h], v, clip); }

  /** Pick a clean, similar-coloured area next to the target automatically. */
  autoSource(tx, ty, r) {
    const s = this.doc.pixels(), W = s.w, H = s.h;
    const kx = W / this.wb.w, ky = H / this.wb.h;
    const ring = sampleDisc(s.data, W, H, tx * kx, ty * ky, r * 1.6 * kx, 64);
    let best = null, bs = Infinity;
    for (let d of [2.2, 2.8, 3.6]) for (let k = 0; k < 16; k++) {
      const a = k / 16 * TAU, sx = tx + Math.cos(a) * r * d, sy = ty + Math.sin(a) * r * d;
      if (sx - r < 0 || sy - r < 0 || sx + r > this.wb.w || sy + r > this.wb.h) continue;
      const c = sampleDisc(s.data, W, H, sx * kx, sy * ky, r * kx, 40);
      const diff = Math.abs(c.r - ring.r) + Math.abs(c.g - ring.g) + Math.abs(c.b - ring.b);
      const score = diff * 2.2 + c.std * 3 + (d - 2.2) * 0.02 + Math.abs(Math.sin(a)) * 0.01;
      if (score < bs) { bs = score; best = [sx, sy]; }
    }
    if (!best) best = [clamp(tx + r * 2.4, r, this.wb.w - r), clamp(ty, r, this.wb.h - r)];
    return best;
  }
  newPatch(p) {
    if (this.active) this.bake();
    const r = this.rScreen / this.app.view.s;
    const [sx, sy] = this.autoSource(p.x, p.y, r);
    this.active = { tx: p.x, ty: p.y, sx, sy, r, rot: 0, flip: false };
    this.redoStack = [];
    this.changed = true;
    this.app.ui.refreshHistory(); this.app.requestRender();
  }
  bake() {
    if (!this.active) return;
    const out = this.g.target(this.wb.w, this.wb.h);
    this.g.pass(this.progs.pass, out, this.uniforms());
    this.undoStack.push({ wb: this.wb, active: this.active });
    this.wb = out; this.active = null;
    this.makeLow();
  }
  hit(ip) {
    const a = this.active; if (!a) return null;
    const ds = dist(ip.x, ip.y, a.sx, a.sy), dt = dist(ip.x, ip.y, a.tx, a.ty);
    const lim = a.r * 1.15 + 14 / this.app.view.s;
    if (ds < lim && ds <= dt) return 'source';
    if (dt < lim) return 'target';
    return null;
  }
  wantsOneFinger(p) { return !!this.hit(p.img); }
  down(p) { this.drag = { what: this.hit(p.img), x: p.img.x, y: p.img.y }; }
  move(p) {
    const d = this.drag, a = this.active; if (!d || !a) return;
    const dx = p.img.x - d.x, dy = p.img.y - d.y;
    if (d.what === 'source') { a.sx += dx; a.sy += dy; } else { a.tx += dx; a.ty += dy; }
    d.x = p.img.x; d.y = p.img.y; d.moved = true;
    this.app.requestRender();
  }
  up(p, info) {
    if (this.drag && info && info.tap && this.active) { this.active.flip = !this.active.flip; this.app.toast(this.active.flip ? 'Patch flipped' : 'Patch restored'); }
    this.drag = null; this.app.requestRender();
  }
  cancel() { this.drag = null; }
  tap(p) { this.newPatch(p.img); }
  pinchStart(info) {
    const a = this.active; if (!a) return false;
    const m = info.midImg;
    if (Math.min(dist(m.x, m.y, a.tx, a.ty), dist(m.x, m.y, a.sx, a.sy)) > a.r * 2.4) return false;
    this.pinch = { r: a.r, rot: a.rot };
    return true;
  }
  pinchMove(info) {
    const a = this.active; if (!a || !this.pinch) return;
    a.r = clamp(this.pinch.r * info.scale, 4, Math.min(this.wb.w, this.wb.h) * 0.3);
    a.rot = this.pinch.rot + info.rot;
    this.app.requestRender();
  }
  pinchEnd() { if (this.active) { this.rScreen = clamp(this.active.r * this.app.view.s, 14, 160); this.setPref('radius', this.rScreen); } this.pinch = null; }

  get canUndo() { return !!this.active || this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
  undo() {
    if (this.active) { this.redoStack.push({ kind: 'active', active: this.active }); this.active = null; }
    else if (this.undoStack.length) {
      const e = this.undoStack.pop();
      this.redoStack.push({ kind: 'bake', wb: this.wb, active: e.active });
      this.wb = e.wb; this.active = e.active; this.makeLow();
    }
    this.app.requestRender(); this.app.ui.refreshHistory();
  }
  redo() {
    const e = this.redoStack.pop(); if (!e) return;
    if (e.kind === 'active') this.active = e.active;
    else { this.undoStack.push({ wb: this.wb, active: e.active }); this.wb = e.wb; this.active = null; this.makeLow(); }
    this.app.requestRender(); this.app.ui.refreshHistory();
  }
  get isDirty() { return !!this.active || this.wb !== this.doc.tex; }
  async apply() {
    if (this.active) this.bake();
    if (this.wb === this.doc.tex) return null;
    const out = this.wb; this.wb = this.doc.tex;   // ownership moves to the document
    return out;
  }
  dispose() {
    if (this.low) this.low.dispose();
    const keep = new Set([this.doc.tex]);
    const all = new Set([this.wb, ...this.undoStack.map(e => e.wb), ...this.redoStack.map(e => e.wb)].filter(Boolean));
    all.forEach(t => { if (!keep.has(t)) t.dispose(); });
    this.undoStack = []; this.redoStack = [];
  }
  overlay(o) {
    const a = this.active; if (!a) { return; }
    o.patch(a);
  }
  buildPanel(P) {
    P.note('Tap a blemish to patch it · drag the circles · pinch or twist to resize and rotate');
    P.slider('Patch size', 14, 160, Math.round(this.rScreen), v => {
      this.rScreen = v; this.setPref('radius', v);
      if (this.active) { this.active.r = v / this.app.view.s; this.app.requestRender(); }
    }, { advanced: true, fmt: v => Math.round(v) });
    P.slider('Edge softness', 10, 90, Math.round(this.feather * 100), v => { this.feather = v / 100; this.setPref('feather', this.feather); this.app.requestRender(); }, { advanced: true, fmt: v => v + '%' });
    P.button('Flip', 'flip', () => { if (this.active) { this.active.flip = !this.active.flip; this.app.requestRender(); } });
    P.button('Rotate', 'rotate', () => { if (this.active) { this.active.rot += Math.PI / 4; this.app.requestRender(); } });
    P.button('New source', 'shuffle', () => {
      const a = this.active; if (!a) return;
      const ang = Math.atan2(a.sy - a.ty, a.sx - a.tx) + Math.PI / 3, d = dist(a.sx, a.sy, a.tx, a.ty);
      a.sx = clamp(a.tx + Math.cos(ang) * d, a.r, this.wb.w - a.r); a.sy = clamp(a.ty + Math.sin(ang) * d, a.r, this.wb.h - a.r);
      this.app.requestRender();
    });
  }
  static help = { title: 'Patch', items: [['tap', 'Tap a blemish to cover it'], ['drag', 'Drag the dashed circle to choose clean skin'], ['pinch', 'Pinch or twist the circles to resize and rotate'], ['tap2', 'Tap the patch to mirror it · tap elsewhere for another patch']] };
}

/* ------------------------------------------------------------------ */
export class RedEyeTool extends Tool {
  static id = 'redeye'; static title = 'Red Eye';
  constructor(app) {
    super(app);
    this.modes = [{ id: 'red', label: 'Red Eye', icon: 'redeye' }, { id: 'white', label: 'White Eye', icon: 'whiteeye' }];
    this.mode = 'red';
    this.rScreen = this.pref('radius', 26);
    this.undoStack = []; this.redoStack = []; this.marks = [];
  }
  async enter() { this.wb = this.doc.tex; }
  render(v, clip) { this.app.drawImage(this.wb, v, clip); }
  tap(p) {
    const r = this.rScreen / this.app.view.s;
    const out = this.fx.eyeFix(this.wb, p.img.x, p.img.y, r, this.mode === 'white' ? 1 : 0);
    this.undoStack.push(this.wb); this.redoStack.forEach(t => t !== this.doc.tex && t.dispose()); this.redoStack = [];
    this.wb = out; this.changed = true;
    this.marks.push({ x: p.img.x, y: p.img.y, r, t: performance.now() });
    this.app.animateFor(700);
    this.app.ui.refreshHistory(); this.app.requestRender();
  }
  hover(p) { this.cursor = p.img; this.app.requestRender(); }
  overlay(o) {
    const now = performance.now();
    this.marks = this.marks.filter(m => now - m.t < 700);
    for (const m of this.marks) o.fadeRing(m.x, m.y, m.r, 1 - (now - m.t) / 700);
    if (this.cursor) o.brushRing(this.cursor.x, this.cursor.y, this.rScreen / this.app.view.s);
  }
  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
  undo() { if (!this.canUndo) return; this.redoStack.push(this.wb); this.wb = this.undoStack.pop(); this.app.requestRender(); this.app.ui.refreshHistory(); }
  redo() { if (!this.canRedo) return; this.undoStack.push(this.wb); this.wb = this.redoStack.pop(); this.app.requestRender(); this.app.ui.refreshHistory(); }
  get isDirty() { return this.wb !== this.doc.tex; }
  async apply() { if (!this.isDirty) return null; const out = this.wb; this.wb = this.doc.tex; return out; }
  dispose() { new Set([this.wb, ...this.undoStack, ...this.redoStack]).forEach(t => { if (t && t !== this.doc.tex) t.dispose(); }); this.undoStack = []; this.redoStack = []; }
  buildPanel(P) {
    P.modes(this.modes, this.mode, m => this.setMode(m));
    P.slider('Size', 10, 80, this.rScreen, v => { this.rScreen = v; this.setPref('radius', v); this.app.showBrushPreview(v); }, { advanced: true, fmt: v => Math.round(v) });
  }
  static help = { title: 'Red Eye', items: [['zoom', 'Zoom in on the eyes'], ['tap', 'Tap each pupil to fix it'], ['whiteeye', 'White Eye fixes glowing pet eyes']] };
}
