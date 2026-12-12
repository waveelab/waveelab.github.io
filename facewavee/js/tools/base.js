// Facewavee Pro — tool base classes.
import { BrushMask, StrokeSampler } from '../core/brush.js';
import { BRUSH_COMPOSE } from '../core/shaders.js';
import { store, clamp } from '../core/util.js';

export class Tool {
  constructor(app) {
    this.app = app; this.g = app.glw; this.fx = app.fx; this.doc = app.doc;
    this.modes = []; this.mode = null;
    this.usesLoupe = false;
    this.changed = false;
  }
  get id() { return this.constructor.id; }
  get title() { return this.constructor.title; }
  pref(k, d) { return store.get('tool.' + this.id + '.' + k, d); }
  setPref(k, v) { store.set('tool.' + this.id + '.' + k, v); }

  async enter() {}
  dims() { return [this.doc.w, this.doc.h]; }
  render(v, clip) { this.app.drawImage(this.doc.tex, v, clip); }
  overlay(ctx) {}

  wantsOneFinger(p) { return false; }
  down(p) {} move(p) {} up(p, info) {} cancel() {}
  tap(p) {} longPress(p) { return false; } doubleTap(p) { return false; }
  hover(p) {}
  pinchStart(info) { return false; } pinchMove(info) {} pinchEnd() {}
  tick(dt) { return false; }

  get canUndo() { return false; } get canRedo() { return false; }
  undo() {} redo() {}
  get isDirty() { return this.changed; }
  async apply() { return null; }
  /** Called when leaving the tool (after apply or cancel). Free GPU memory here. */
  dispose() {}
  buildPanel(P) {}
  setMode(m) { this.mode = m; this.app.ui.refreshTool(); this.app.requestRender(); }
}

/**
 * Brush-based retouch tool: an effect texture is revealed through a painted mask.
 * Subclasses implement prepare() to create this.e1 / this.e2 and define modes.
 */
export class BrushTool extends Tool {
  constructor(app) {
    super(app);
    this.size = this.pref('size', this.constructor.defaultSize || 34);           // brush radius in screen px
    this.strength = this.pref('strength', this.constructor.defaultStrength ?? 0.8);
    this.hardness = 0.12;
    this.showMask = false;
    this.sampler = new StrokeSampler();
    this.painting = false; this.cursor = null; this.taps = [];
    this.e1 = null; this.e2 = null;
    this.maskFill = [0, 0, 0, 0];
  }
  async enter() {
    this.base = this.doc.tex;
    this.mask = new BrushMask(this.g, this.base.w, this.base.h, { fill: this.maskFill });
    await this.prepare();
    this.progs = this.app.progPair(this.composeKey || 'brush', this.composeFS || BRUSH_COMPOSE);
  }
  async prepare() {}
  /** { chan:[r,g,b,a], erase:bool } for the current mode. */
  modeInfo() { return this.mode === 'erase' ? { chan: [1, 1, 1, 1], erase: true } : { chan: [1, 0, 0, 0], erase: false }; }
  uniforms() {
    const mi = this.modeInfo();
    return {
      u_base: this.base, u_e1: this.e1 || this.base, u_e2: this.e2 || this.base,
      ...this.mask.uniforms(this.strokeStrength ?? this.strength, mi.erase, mi.chan, this.showMask),
    };
  }
  render(v, clip) { if (this.mask && this.mask.active) this.mask.flush(); this.app.drawComposite(this.progs.view, this.uniforms(), [this.base.w, this.base.h], v, clip); }

  get radius() { return this.size / this.app.view.s; }
  wantsOneFinger() { return true; }
  down(p) {
    this.mask.begin();
    this.strokeStrength = this.strength;
    this.painting = true; this.cursor = p.img; this.dwell = 0;
    const r = this.radius;
    for (const d of this.sampler.start(p.img)) this.mask.dab(d.x, d.y, r, this.flow(), this.hardness);
    this.app.loupeAt(p);
    this.app.requestRender(true);
  }
  flow() { return 0.085; }
  move(p) {
    if (!this.painting) return;
    const r = this.radius;
    for (const d of this.sampler.move(p.img, Math.max(0.6, r * 0.11))) this.mask.dab(d.x, d.y, r, this.flow(), this.hardness);
    this.cursor = p.img;
    this.app.loupeAt(p);
    this.app.requestRender();
  }
  /** Lingering on a spot keeps adding paint (slower movement = stronger effect). */
  tick(dt) {
    if (!this.painting || !this.cursor) return false;
    this.dwell += dt;
    const per = 1 / 24;
    let any = false;
    while (this.dwell >= per) { this.dwell -= per; this.mask.dab(this.cursor.x, this.cursor.y, this.radius, this.flow() * 0.55, this.hardness); any = true; }
    return any;
  }
  up(p, info) {
    if (!this.painting) return;
    const mi = this.modeInfo();
    this.mask.end(this.strokeStrength, mi.erase, mi.chan);
    this.painting = false; this.sampler.end(); this.cursor = null; this.strokeStrength = null;
    this.taps.push(!!(info && info.tap)); if (this.taps.length > 10) this.taps.shift();
    this.changed = true;
    this.app.loupeOff();
    this.app.ui.refreshHistory();
    this.app.requestRender();
  }
  cancel() {
    if (this.painting) this.mask.cancel();
    this.painting = false; this.sampler.end(); this.cursor = null; this.strokeStrength = null;
    this.app.loupeOff(); this.app.requestRender();
  }
  /** Two quick taps = quick zoom: take back the two dabs those taps painted. */
  doubleTap() {
    const n = this.taps.length;
    if (n >= 2 && this.taps[n - 1] && this.taps[n - 2]) {
      this.mask.undo(); this.mask.undo();
      this.mask.redoStack.forEach(t => t.dispose()); this.mask.redoStack = [];
      this.taps.length = n - 2;
      if (!this.mask.canUndo) this.changed = false;
    }
    return true;
  }
  hover(p) { this.cursor = p.img; this.app.requestRender(); }
  overlay(o) {
    const c = this.cursor; if (!c) return;
    // no brush circle while touching (by request)
  }
  get canUndo() { return this.mask && this.mask.canUndo; }
  get canRedo() { return this.mask && this.mask.canRedo; }
  undo() { if (this.mask.undo()) { this.app.requestRender(); this.app.ui.refreshHistory(); } }
  redo() { if (this.mask.redo()) { this.app.requestRender(); this.app.ui.refreshHistory(); } }
  get isDirty() { return this.mask && this.mask.touched && this.mask.canUndo; }

  async apply() {
    if (!this.isDirty) return null;
    const out = this.g.target(this.base.w, this.base.h);
    const u = this.uniforms(); u.u_showMask = 0; u.u_active = 0;
    this.g.pass(this.progs.pass, out, u);
    return out;
  }
  dispose() {
    if (this.mask) this.mask.dispose();
    [this.e1, this.e2].forEach(t => t && t !== this.base && t !== this.doc.tex && t.dispose());
    if (this.base && this.base !== this.doc.tex) this.base.dispose();
    this.e1 = this.e2 = null;
  }

  /** Size / strength on the single slider, plus a mask-view toggle. */
  brushTargets(opts = {}) {
    const t = [{ id: 'size', label: 'Size', min: 6, max: 120, def: this.constructor.defaultSize || 34, get: () => Math.round(this.size), set: v => { this.size = v; this.setPref('size', v); this.app.showBrushPreview(v); } }];
    if (opts.strength !== false) t.push({ id: 'strength', label: 'Strength', min: 5, max: 100, def: Math.round((this.constructor.defaultStrength ?? 0.8) * 100), get: () => Math.round(this.strength * 100), set: v => { this.strength = v / 100; this.setPref('strength', this.strength); }, fmt: v => v + '%' });
    return t;
  }
  brushControls(P, opts = {}) {
    P.dial(this.brushTargets(opts), this.dialSel || 'size', id => { this.dialSel = id; });
    P.action('Mask', 'eye', () => { this.showMask = !this.showMask; this.app.requestRender(); this.app.ui.refreshTool(); }, { on: this.showMask });
  }
}

/** Utility for tools that keep a stack of GPU textures (patch, red eye). */
export class TexStack {
  constructor(depth = 10) { this.depth = depth; this.undo = []; this.redo = []; }
  push(t) { this.undo.push(t); while (this.undo.length > this.depth) this.undo.shift().dispose(); this.redo.forEach(x => x.dispose()); this.redo = []; }
  clear() { [...this.undo, ...this.redo].forEach(t => t.dispose()); this.undo = []; this.redo = []; }
}
export { clamp };
