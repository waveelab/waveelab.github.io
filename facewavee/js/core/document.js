// Facewavee Pro — the photo being edited: GPU texture + CPU history snapshots.
import { Emitter, pixelsToCanvas } from './util.js';
import { COPY } from './shaders.js';

const MB = 1024 * 1024;

export class Doc extends Emitter {
  constructor(glw) {
    super();
    this.g = glw;
    this.tex = null;      // current image (render target)
    this.orig = null;     // original image texture (for compare)
    this.origPx = null;   // { data, w, h } original pixels on the CPU
    this.hist = [];       // [{ data, w, h, label }]
    this.idx = -1;
    this.budget = (navigator.deviceMemory && navigator.deviceMemory >= 6 ? 420 : 240) * MB;
    this.name = 'photo';
  }
  get loaded() { return !!this.tex; }
  get w() { return this.tex ? this.tex.w : 0; }
  get h() { return this.tex ? this.tex.h : 0; }
  get canUndo() { return this.idx > 0; }
  get canRedo() { return this.idx < this.hist.length - 1; }

  copyTex(src) {
    const t = this.g.target(src.w, src.h);
    this.g.pass(this.g.passProgram('copy', COPY), t, { u_tex: src });
    return t;
  }

  /** Load from a canvas/ImageBitmap already scaled to the working size. */
  load(source, name = 'photo') {
    this.close(true);
    this.name = name.replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim() || 'photo';
    const up = this.g.fromSource(source, { target: true });
    this.tex = up;
    this.orig = this.copyTex(up);
    const data = this.g.read(up);
    this.origPx = { data, w: up.w, h: up.h };
    this.hist = [{ data, w: up.w, h: up.h, label: 'Open' }];
    this.idx = 0;
    this.emit('load');
    this.emit('change');
  }

  /** Replace the current image with `target` (ownership transferred). */
  commit(target, label = 'Edit') {
    if (!target) return;
    if (this.tex && this.tex !== target) this.tex.dispose();
    this.tex = target;
    const data = this.g.read(target);
    this.hist = this.hist.slice(0, this.idx + 1);
    this.hist.push({ data, w: target.w, h: target.h, label });
    this.idx = this.hist.length - 1;
    this.trim();
    this.emit('change');
  }
  /** Commit from a 2D canvas (crop, frames rendered on the CPU). */
  commitCanvas(canvas, label) { this.commit(this.g.fromSource(canvas, { target: true }), label); }

  trim() {
    let total = this.hist.reduce((a, s) => a + s.data.byteLength, 0);
    // keep the original at index 0 and at least the last 3 states
    while (total > this.budget && this.hist.length > 4 && this.idx > 1) {
      const [rm] = this.hist.splice(1, 1);
      total -= rm.data.byteLength; this.idx--;
    }
  }

  restore() {
    const s = this.hist[this.idx];
    if (!this.tex || this.tex.w !== s.w || this.tex.h !== s.h) {
      if (this.tex) this.tex.dispose();
      this.tex = this.g.target(s.w, s.h);
    }
    this.tex.upload(s.data);
    this.emit('change');
  }
  undo() { if (!this.canUndo) return false; this.idx--; this.restore(); return true; }
  redo() { if (!this.canRedo) return false; this.idx++; this.restore(); return true; }

  reloadOriginal() {
    const o = this.origPx;
    const t = this.g.target(o.w, o.h); t.upload(o.data);
    this.commit(t, 'Reload original');
  }

  current() { return this.hist[this.idx]; }
  /** CPU pixels of the current state. */
  pixels() { return this.current(); }
  canvas() { const s = this.current(); return pixelsToCanvas(s.data, s.w, s.h); }
  originalCanvas() { const o = this.origPx; return pixelsToCanvas(o.data, o.w, o.h); }

  /** Read one pixel colour (0..1) from the current GPU image. */
  pick(x, y) {
    const px = Math.max(0, Math.min(this.w - 1, Math.round(x))), py = Math.max(0, Math.min(this.h - 1, Math.round(y)));
    const d = this.g.read(this.tex, px, py, 1, 1);
    return [d[0] / 255, d[1] / 255, d[2] / 255];
  }

  /** Rebuild GPU resources after the WebGL context was restored. */
  rebuildGPU() {
    if (!this.hist.length) { this.tex = null; this.orig = null; return; }
    const s = this.hist[this.idx];
    this.tex = this.g.target(s.w, s.h); this.tex.upload(s.data);
    const o = this.origPx;
    this.orig = this.g.target(o.w, o.h); this.orig.upload(o.data);
    this.emit('change');
  }

  close(silent) {
    if (this.tex) this.tex.dispose();
    if (this.orig) this.orig.dispose();
    this.tex = this.orig = null; this.origPx = null; this.hist = []; this.idx = -1;
    if (!silent) { this.emit('close'); this.emit('change'); }
  }
}
