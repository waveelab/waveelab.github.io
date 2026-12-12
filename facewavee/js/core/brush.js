// Facewavee Pro — GPU brush mask.
//
// Painting model:
//   * each stroke accumulates soft dabs into a temporary `stroke` buffer (source-over, so effect
//     builds up the longer / slower you paint);
//   * the stroke is capped by the brush strength and merged into the persistent mask with MAX,
//     so overlapping strokes never exceed the strength chosen for them;
//   * erasing multiplies the mask by (1 - stroke).
// The mask has 4 channels so one tool can hold several independent effect layers
// (e.g. Smooth in R and Smoother in G).
import { DAB_VS, DAB_FS, MASK_MERGE, FILL, COPY } from './shaders.js';
import { clamp } from './util.js';

const MAX_DABS = 512;
const FLOATS_PER_VERT = 7;
const UNDO_DEPTH = 14;

export class BrushMask {
  constructor(glw, iw, ih, opts = {}) {
    this.g = glw; this.iw = iw; this.ih = ih;
    const sc = clamp(1700 / Math.max(iw, ih), 0.5, 1);
    this.mw = Math.max(8, Math.round(iw * sc)); this.mh = Math.max(8, Math.round(ih * sc));
    this.sx = this.mw / iw; this.sy = this.mh / ih;
    this.mask = glw.target(this.mw, this.mh);
    this.stroke = glw.target(this.mw, this.mh);
    this.tmp = glw.target(this.mw, this.mh);
    this.fillValue = opts.fill || [0, 0, 0, 0];
    glw.clear(this.mask, ...this.fillValue);
    glw.clear(this.stroke, 0, 0, 0, 0);
    this.verts = new Float32Array(MAX_DABS * 6 * FLOATS_PER_VERT);
    this.n = 0;
    this.vbo = glw.gl.createBuffer();
    this.active = false;
    this.undoStack = []; this.redoStack = [];
    this.touched = false;
    this.prog = glw.program('dab', DAB_VS, DAB_FS);
  }

  begin() { this.g.clear(this.stroke, 0, 0, 0, 0); this.active = true; this.n = 0; }

  /** Queue a dab. x, y, r are image px; flow 0..1; hard 0..0.95 (core size). */
  dab(x, y, r, flow, hard = 0.15) {
    const mx = x * this.sx, my = y * this.sy, mr = Math.max(0.9, r * this.sx);
    const e = mr + 1;
    const x0 = mx - e, x1 = mx + e, y0 = my - e, y1 = my + e;
    const v = this.verts; let o = this.n * 6 * FLOATS_PER_VERT;
    const put = (px, py) => { v[o++] = px; v[o++] = py; v[o++] = mx; v[o++] = my; v[o++] = mr; v[o++] = flow; v[o++] = hard; };
    put(x0, y0); put(x1, y0); put(x0, y1); put(x0, y1); put(x1, y0); put(x1, y1);
    this.n++;
    if (this.n >= MAX_DABS) this.flush();
  }

  flush() {
    if (!this.n) return;
    const g = this.g, gl = g.gl;
    g.bindTarget(this.stroke);
    this.prog.use().set({ u_size: [this.mw, this.mh] });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.verts.subarray(0, this.n * 6 * FLOATS_PER_VERT), gl.DYNAMIC_DRAW);
    const st = FLOATS_PER_VERT * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, st, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, st, 8);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, st, 20);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, this.n * 6);
    gl.disable(gl.BLEND);
    gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2);
    this.n = 0;
  }

  /** Finish the stroke and merge it into the mask. chan = [r,g,b,a] selector. */
  end(strength, erase, chan) {
    if (!this.active) return;
    this.flush();
    this.pushUndo();
    this.g.pass(this.g.passProgram('maskmerge', MASK_MERGE), this.tmp, { u_mask: this.mask, u_stroke: this.stroke, u_strength: strength, u_erase: erase ? 1 : 0, u_chan: chan });
    [this.mask, this.tmp] = [this.tmp, this.mask];
    this.g.clear(this.stroke, 0, 0, 0, 0);
    this.active = false;
    this.touched = true;
  }
  cancel() { this.n = 0; this.g.clear(this.stroke, 0, 0, 0, 0); this.active = false; }

  snapshot() {
    const t = this.g.target(this.mw, this.mh);
    this.g.pass(this.g.passProgram('copy', COPY), t, { u_tex: this.mask });
    return t;
  }
  pushUndo() {
    this.undoStack.push(this.snapshot());
    while (this.undoStack.length > UNDO_DEPTH) this.undoStack.shift().dispose();
    this.redoStack.forEach(t => t.dispose()); this.redoStack = [];
  }
  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
  undo() { if (!this.canUndo) return false; this.redoStack.push(this.mask); this.mask = this.undoStack.pop(); return true; }
  redo() { if (!this.canRedo) return false; this.undoStack.push(this.mask); this.mask = this.redoStack.pop(); return true; }

  /** Set the selected channels to `value` everywhere (Fill / Clear). */
  fillChannels(chan, value) {
    this.pushUndo();
    const full = this.g.target(this.mw, this.mh);
    this.g.clear(full, value, value, value, value);
    // reuse the merge shader: erase=0 with strength 1 and a full stroke -> max(); for clearing we multiply
    const prog = this.g.passProgram('maskmerge', MASK_MERGE);
    if (value > 0) this.g.pass(prog, this.tmp, { u_mask: this.mask, u_stroke: full, u_strength: 1, u_erase: 0, u_chan: chan });
    else {
      this.g.clear(full, 1, 1, 1, 1);
      // keep channels not selected: m * (1 - chan)
      this.g.pass(this.g.passProgram('maskclear', CLEAR_CH), this.tmp, { u_mask: this.mask, u_chan: chan });
    }
    full.dispose();
    [this.mask, this.tmp] = [this.tmp, this.mask];
    this.touched = true;
  }
  reset() { this.pushUndo(); this.g.clear(this.mask, ...this.fillValue); }

  uniforms(strength, erase, chan, showMask) {
    return { u_mask: this.mask, u_stroke: this.stroke, u_strength: strength, u_erase: erase ? 1 : 0, u_active: this.active ? 1 : 0, u_chan: chan, u_showMask: showMask ? 1 : 0 };
  }

  dispose() {
    [this.mask, this.stroke, this.tmp, ...this.undoStack, ...this.redoStack].forEach(t => t && t.dispose());
    this.undoStack = []; this.redoStack = [];
    this.g.gl.deleteBuffer(this.vbo);
  }
}

const CLEAR_CH = `precision highp float; varying vec2 v_uv; uniform sampler2D u_mask; uniform vec4 u_chan;
void main(){ gl_FragColor = texture2D(u_mask, v_uv) * (1.0 - u_chan); }`;

/**
 * Turns pointer motion into evenly spaced dabs plus time-based "dwell" dabs,
 * so lingering on a spot strengthens the effect.
 */
export class StrokeSampler {
  constructor() { this.last = null; this.acc = 0; }
  start(p) { this.last = { x: p.x, y: p.y }; this.acc = 0; return [{ x: p.x, y: p.y }]; }
  /** Returns the dab positions between the previous point and p for spacing (image px). */
  move(p, spacing) {
    const out = [];
    if (!this.last) return this.start(p);
    let dx = p.x - this.last.x, dy = p.y - this.last.y, d = Math.hypot(dx, dy);
    if (d < 1e-6) return out;
    let t = spacing - this.acc;
    while (t <= d) { out.push({ x: this.last.x + dx * t / d, y: this.last.y + dy * t / d }); t += spacing; }
    this.acc = d - (t - spacing);
    this.last = { x: p.x, y: p.y };
    return out;
  }
  end() { this.last = null; }
}
