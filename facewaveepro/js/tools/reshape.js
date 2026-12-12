// Facewavee Pro — Reshape: liquify on a displaced triangle mesh.
//
// The mesh stores, for every vertex, the position in the ORIGINAL image it samples from.
// Strokes edit that sampling map (never the pixels), so the photo is resampled exactly once —
// pushing the same area back and forth does not accumulate blur.
import { Tool } from './base.js';
import { MESH_VS, MESH_FS } from '../core/shaders.js';
import { clamp } from '../core/util.js';

const MODES = [
  { id: 'reshape', label: 'Reshape', icon: 'reshape' },
  { id: 'refine', label: 'Refine', icon: 'refine' },
  { id: 'expand', label: 'Expand', icon: 'expand' },
  { id: 'shrink', label: 'Shrink', icon: 'shrink' },
  { id: 'restore', label: 'Restore', icon: 'restore' },
];

export class ReshapeTool extends Tool {
  static id = 'reshape'; static title = 'Reshape';
  constructor(app) {
    super(app);
    this.modes = MODES; this.mode = 'reshape';
    this.size = this.pref('size', 1);          // multiplier of the screen-relative default
    this.strength = this.pref('strength', 0.8);
    this.undoStack = []; this.redoStack = [];
    this.cursor = null; this.active = false;
  }
  async enter() {
    const W = this.doc.w, H = this.doc.h;
    this.base = this.doc.tex;
    const maxVerts = this.g.uint ? 200000 : 65000;
    let step = Math.max(2, Math.ceil(Math.sqrt((W * H) / maxVerts)));
    let cols = Math.ceil(W / step) + 1, rows = Math.ceil(H / step) + 1;
    while (cols * rows > maxVerts) { step++; cols = Math.ceil(W / step) + 1; rows = Math.ceil(H / step) + 1; }
    this.step = step; this.cols = cols; this.rows = rows; this.W = W; this.H = H;
    const n = cols * rows;
    this.px = new Float32Array(n); this.py = new Float32Array(n);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = j * cols + i; this.px[k] = Math.min(i * step, W); this.py[k] = Math.min(j * step, H); }
    this.off = new Float32Array(n * 2);      // displacement (sample - position)
    this.prev = new Float32Array(n * 2);
    this.src = new Float32Array(n * 2);      // a_src = position + offset
    const pos = new Float32Array(n * 2);
    for (let k = 0; k < n; k++) { pos[k * 2] = this.px[k]; pos[k * 2 + 1] = this.py[k]; this.src[k * 2] = this.px[k]; this.src[k * 2 + 1] = this.py[k]; }
    const gl = this.g.gl;
    this.posBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
    this.srcBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.srcBuf); gl.bufferData(gl.ARRAY_BUFFER, this.src, gl.DYNAMIC_DRAW);
    const tri = (cols - 1) * (rows - 1) * 6;
    const idx = this.g.uint ? new Uint32Array(tri) : new Uint16Array(tri);
    let o = 0;
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
      idx[o++] = a; idx[o++] = b; idx[o++] = c; idx[o++] = c; idx[o++] = b; idx[o++] = d;
    }
    this.idxBuf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    this.idxCount = tri; this.idxType = this.g.uint ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    this.prog = this.g.program('mesh', MESH_VS, MESH_FS);
    this.dirtyRows = [0, rows - 1];
    this.app.tipOnce('reshape-zoom', 'Zoom in with two fingers to reshape smaller areas');
  }

  /** Brush radius in image px: relative to the screen, so zooming gives finer control. */
  get radius() {
    const v = this.app.view, base = Math.min(v.w, v.h) * (this.mode === 'refine' ? 0.085 : 0.16);
    return (base * this.size) / v.s;
  }

  /* ---------- displacement field ---------- */
  /** Bilinear sample of the previous offset field at image point (x, y). */
  sampleOff(x, y, out) {
    const s = this.step, cols = this.cols, rows = this.rows;
    let i = Math.floor(x / s), j = Math.floor(y / s);
    i = clamp(i, 0, cols - 2); j = clamp(j, 0, rows - 2);
    const k = j * cols + i;
    const x0 = this.px[k], x1 = this.px[k + 1], y0 = this.py[k], y1 = this.py[k + cols];
    const fx = clamp((x - x0) / Math.max(1e-6, x1 - x0), 0, 1), fy = clamp((y - y0) / Math.max(1e-6, y1 - y0), 0, 1);
    const p = this.prev;
    const a = k * 2, b = (k + 1) * 2, c = (k + cols) * 2, d = (k + cols + 1) * 2;
    out[0] = (p[a] * (1 - fx) + p[b] * fx) * (1 - fy) + (p[c] * (1 - fx) + p[d] * fx) * fy;
    out[1] = (p[a + 1] * (1 - fx) + p[b + 1] * fx) * (1 - fy) + (p[c + 1] * (1 - fx) + p[d + 1] * fx) * fy;
  }
  /** Apply `fn(px,py,f) -> [qx,qy]|null` to every vertex within R of (cx,cy). */
  deform(cx, cy, R, fn) {
    const s = this.step, cols = this.cols;
    const i0 = clamp(Math.floor((cx - R) / s), 0, cols - 1), i1 = clamp(Math.ceil((cx + R) / s), 0, cols - 1);
    const j0 = clamp(Math.floor((cy - R) / s), 0, this.rows - 1), j1 = clamp(Math.ceil((cy + R) / s), 0, this.rows - 1);
    this.prev.set(this.off);
    const R2 = R * R, tmp = [0, 0];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * cols + i, x = this.px[k], y = this.py[k];
      const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
      if (d2 >= R2) continue;
      let f = 1 - d2 / R2; f = f * f;             // smooth bell falloff
      const q = fn(x, y, f, dx, dy);
      if (!q) continue;
      if (q.restore !== undefined) { this.off[k * 2] = this.prev[k * 2] * q.restore; this.off[k * 2 + 1] = this.prev[k * 2 + 1] * q.restore; continue; }
      this.sampleOff(q[0], q[1], tmp);
      this.off[k * 2] = q[0] + tmp[0] - x;
      this.off[k * 2 + 1] = q[1] + tmp[1] - y;
    }
    this.markRows(j0, j1);
  }
  markRows(a, b) { if (!this.dirtyRows) this.dirtyRows = [a, b]; else { this.dirtyRows[0] = Math.min(this.dirtyRows[0], a); this.dirtyRows[1] = Math.max(this.dirtyRows[1], b); } }
  push(cx, cy, mx, my, R) {
    const len = Math.hypot(mx, my); if (len < 1e-3) return;
    const n = Math.max(1, Math.ceil(len / (R * 0.12)));
    const sx = mx / n, sy = my / n;
    for (let s = 0; s < n; s++) {
      const ox = cx + sx * s, oy = cy + sy * s;
      this.deform(ox, oy, R, (x, y, f) => [x - sx * f, y - sy * f]);
    }
  }
  scaleAround(cx, cy, R, k) { this.deform(cx, cy, R, (x, y, f) => [cx + (x - cx) * (1 - k * f), cy + (y - cy) * (1 - k * f)]); }
  restore(cx, cy, R, k) { this.deform(cx, cy, R, (x, y, f) => ({ restore: 1 - k * f })); }

  upload() {
    if (!this.dirtyRows) return;
    const [a, b] = this.dirtyRows, cols = this.cols;
    const start = a * cols, end = (b + 1) * cols;
    for (let k = start; k < end; k++) { this.src[k * 2] = this.px[k] + this.off[k * 2]; this.src[k * 2 + 1] = this.py[k] + this.off[k * 2 + 1]; }
    const gl = this.g.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.srcBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, start * 8, this.src.subarray(start * 2, end * 2));
    this.dirtyRows = null;
  }

  /* ---------- input ---------- */
  wantsOneFinger() { return true; }
  down(p) {
    this.undoStack.push(new Float32Array(this.off)); if (this.undoStack.length > 30) this.undoStack.shift();
    this.redoStack = [];
    this.active = true; this.last = p.img; this.cursor = p.img; this.hold = 0;
    this.app.requestRender(true);
  }
  move(p) {
    if (!this.active) return;
    const R = this.radius, k = this.mode === 'refine' ? 0.55 : 1;
    const mx = (p.img.x - this.last.x) * this.strength * k, my = (p.img.y - this.last.y) * this.strength * k;
    if (this.mode === 'reshape' || this.mode === 'refine') this.push(this.last.x, this.last.y, mx, my, R);
    else if (this.mode === 'restore') this.restore(p.img.x, p.img.y, R, 0.25 * this.strength);
    else { const d = Math.hypot(p.img.x - this.last.x, p.img.y - this.last.y) / R; this.scaleAround(p.img.x, p.img.y, R, (this.mode === 'expand' ? 1 : -1) * 0.12 * this.strength * Math.min(1, d * 3)); }
    this.last = p.img; this.cursor = p.img; this.changed = true;
    this.app.requestRender();
  }
  /** Expand / Shrink / Restore keep working while the finger rests. */
  tick(dt) {
    if (!this.active || !this.cursor) return false;
    const R = this.radius;
    if (this.mode === 'expand' || this.mode === 'shrink') { this.scaleAround(this.cursor.x, this.cursor.y, R, (this.mode === 'expand' ? 1 : -1) * 0.5 * this.strength * dt); this.changed = true; return true; }
    if (this.mode === 'restore') { this.restore(this.cursor.x, this.cursor.y, R, Math.min(1, 1.5 * this.strength * dt)); this.changed = true; return true; }
    return false;
  }
  up() {
    this.active = false; this.cursor = null;
    if (!this.changed) { this.undoStack.pop(); }
    this.app.ui.refreshHistory(); this.app.requestRender();
  }
  cancel() {
    if (this.active && this.undoStack.length) { this.off.set(this.undoStack.pop()); this.markRows(0, this.rows - 1); }
    this.active = false; this.cursor = null; this.app.requestRender();
  }
  hover(p) { this.cursor = p.img; this.app.requestRender(); }

  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
  undo() { if (!this.canUndo) return; this.redoStack.push(new Float32Array(this.off)); this.off.set(this.undoStack.pop()); this.markRows(0, this.rows - 1); this.app.requestRender(); this.app.ui.refreshHistory(); }
  redo() { if (!this.canRedo) return; this.undoStack.push(new Float32Array(this.off)); this.off.set(this.redoStack.pop()); this.markRows(0, this.rows - 1); this.app.requestRender(); this.app.ui.refreshHistory(); }
  resetAll() { this.undoStack.push(new Float32Array(this.off)); this.off.fill(0); this.markRows(0, this.rows - 1); this.app.requestRender(); this.app.ui.refreshHistory(); }
  get isDirty() { return !!this.off && this.off.some(v => Math.abs(v) > 0.01); }

  /* ---------- drawing ---------- */
  drawMesh(target, v, clip) {
    this.upload();
    const g = this.g, gl = g.gl;
    if (target) g.bindTarget(target); else g.bindTarget(null);
    this.prog.use().set({
      u_base: this.base, u_img: [this.W, this.H], u_view: v || [1, 0, 0], u_screen: [g.canvas.width, g.canvas.height],
      u_fbo: target ? 1 : 0, u_clip: clip || [0, 0, 0, 0],
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.srcBuf); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuf);
    gl.drawElements(gl.TRIANGLES, this.idxCount, this.idxType, 0);
    gl.disableVertexAttribArray(1);
  }
  render(v, clip) { this.drawMesh(null, v, clip); }
  overlay(o) {
    if (!this.cursor) return;
    o.brushRing(this.cursor.x, this.cursor.y, this.radius, this.mode === 'restore' ? 'dashed' : null);
  }
  async apply() {
    if (!this.isDirty) return null;
    const out = this.g.target(this.W, this.H);
    this.g.clear(out, 0, 0, 0, 1);
    this.drawMesh(out);
    return out;
  }
  dispose() {
    const gl = this.g.gl;
    [this.posBuf, this.srcBuf].forEach(b => b && gl.deleteBuffer(b));
    if (this.idxBuf) gl.deleteBuffer(this.idxBuf);
  }
  buildPanel(P) {
    P.modes(this.modes, this.mode, m => this.setMode(m));
    P.slider('Size', 30, 250, Math.round(this.size * 100), v => { this.size = v / 100; this.setPref('size', this.size); this.app.showBrushPreview(this.radius * this.app.view.s); }, { advanced: true, fmt: v => v + '%' });
    P.slider('Strength', 10, 100, Math.round(this.strength * 100), v => { this.strength = v / 100; this.setPref('strength', this.strength); }, { advanced: true, fmt: v => v + '%' });
    P.button('Reset all', 'restore', () => this.resetAll(), { advanced: true });
  }
  static help = { title: 'Reshape', items: [['drag', 'Drag to push features into shape'], ['refine', 'Refine for small, delicate adjustments'], ['hold', 'Hold with Expand or Shrink to enlarge or reduce'], ['restore', 'Restore paints back the original shape'], ['pinch', 'Zoom in to reshape smaller regions']] };
}
