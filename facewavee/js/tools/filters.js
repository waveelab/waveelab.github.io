// Facewavee Pro — Filters.
//
// Pipeline (each stage re-rendered only when its settings change):
//   photo ──LOOK pass (lens curves + toning, lighting, texture)──▶ look
//         ──RETRO pass (gel, NTSC, CRT, LED, bloom, noise, angle, adjust)──▶ final
//   screen / export = mix(photo, final, brush mask)
//
// Mobile interaction:
//   * one category bar: Lens · Light · Texture · Retro presets · Gel · NTSC · CRT · LED · Bloom · Noise · Angle · Adjust
//   * one slider (the "dial") always controls the selected thing; swiping sideways on the photo does the same
//   * Brush / Erase restrict the filter to painted areas
import { BrushTool } from './base.js';
import { LOOK_FS, COPY } from '../core/shaders.js';
import { LENSES, LIGHTS, TEXTURES, lensCurveData, toneData, layerCanvas, grainData } from '../core/looks.js';
import { RETRO_MODULES, RETRO_PARAMS, RETRO_PRESETS, RETRO_FS, retroDefaults, retroIsIdentity, moduleIsDefault, retroUniforms } from '../core/retro.js';
import { clamp, makeCanvas, pixelsToCanvas } from '../core/util.js';

const LOOK_CATS = [{ id: 'lens', label: 'Lens' }, { id: 'light', label: 'Light' }, { id: 'texture', label: 'Texture' }];
const CATS = [...LOOK_CATS, { id: 'retro', label: 'Retro' }, ...RETRO_MODULES.map(m => ({ id: m.id, label: m.name }))];
const THUMB = 132;

export class FiltersTool extends BrushTool {
  static id = 'filters'; static title = 'Filters'; static defaultSize = 44; static defaultStrength = 1;
  constructor(app) {
    super(app);
    this.maskFill = [1, 0, 0, 0];                 // filter applies everywhere until you brush / erase
    this.modes = [{ id: 'swipe', label: 'Adjust', icon: 'swipe' }, { id: 'brush', label: 'Brush', icon: 'brush' }, { id: 'erase', label: 'Erase', icon: 'erase' }];
    this.mode = 'swipe';
    this.cat = this.pref('cat', 'lens');
    if (!CATS.find(c => c.id === this.cat)) this.cat = 'lens';
    this.lens = 0; this.lensAmt = 1;
    this.light = 0; this.lightAmt = 0.8; this.lightRot = 0; this.lightFlip = false;
    this.texIdx = 0; this.texAmt = 0.6; this.texRot = 0; this.texFlip = false;
    this.retro = retroDefaults(); this.preset = 'none'; this.seed = 1;
    this.param = {};                              // selected parameter per retro module
    RETRO_MODULES.forEach(m => { this.param[m.id] = m.params[0].id; });
    this.brushSel = 'size';
  }

  /* ---------------- setup ---------------- */
  async prepare() {
    const g = this.g;
    this.curveTex = g.tex(256, 1, { data: lensCurveData(LENSES[0]) });
    this.toneTex = g.tex(256, 1, { data: toneData(null) });
    const gd = grainData();
    this.grainTex = g.tex(gd.size, gd.size, { data: gd.data, wrap: 'repeat' });
    this.lightTex = null; this.texTex = null; this.glowTex = null;
    this.lookProg = g.passProgram('look', LOOK_FS);
    this.retroProg = g.passProgram('retro', RETRO_FS);
    this.lookTex = null; this.retroTex = null;
    this.e1 = this.base; this.dirtyLook = true; this.dirtyRetro = true;
    this.makeThumbBase();
  }

  /* ---------------- pipeline ---------------- */
  lookIdentity() { return this.lens === 0 && !(LIGHTS[this.light].mode && this.lightAmt > 0) && !(TEXTURES[this.texIdx].mode && this.texAmt > 0); }
  lookUniforms(base, over = {}) {
    const lensI = over.lens ?? this.lens, lightI = over.light ?? this.light, texI = over.tex ?? this.texIdx;
    const L = LENSES[lensI], lt = LIGHTS[lightI], tx = TEXTURES[texI];
    const gs = Math.max(base.w, base.h) / 2048;
    return {
      u_base: base, u_curve: over.curve || this.curveTex, u_tone: over.tone || this.toneTex,
      u_light: over.lightTex || this.lightTex || base, u_tex: over.texTex || this.texTex || base, u_grain: this.grainTex, u_glow: over.glow || this.glowTex || base,
      u_lens: [L.id === 'none' ? 0 : (over.lensAmt ?? this.lensAmt), L.toneMix || 0, L.tone ? (L.toneMode || 1) : 0, L.sat || 0],
      u_lt: [lt.mode ? (over.lightAmt ?? this.lightAmt) : 0, lt.mode, this.lightRot, this.lightFlip ? 1 : 0],
      u_tx: [tx.mode ? (over.texAmt ?? this.texAmt) : 0, tx.mode, this.texRot, this.texFlip ? 1 : 0],
      u_gr: tx.grain ? [Math.max(0.5, tx.grain[0] * gs), tx.grain[1], tx.grain[2], 0] : [1, 0, 0, 0],
      u_img: [base.w, base.h],
    };
  }
  /** Re-render the stages whose inputs changed. Called right before drawing. */
  update() {
    const full = !this.draft;
    const W = full ? this.base.w : Math.max(8, this.base.w >> 1), H = full ? this.base.h : Math.max(8, this.base.h >> 1);
    if ((this.lookTex && this.lookTex.w !== W) || (this.retroTex && this.retroTex.w !== W)) {
      [this.lookTex, this.retroTex].forEach(t => t && t.dispose()); this.lookTex = this.retroTex = null;
      this.dirtyLook = true;
    }
    if (this.dirtyLook) {
      this.dirtyLook = false; this.dirtyRetro = true;
      if (this.lookIdentity()) { if (this.lookTex) { this.lookTex.dispose(); this.lookTex = null; } }
      else {
        if (!this.lookTex) this.lookTex = this.g.target(W, H);
        this.g.pass(this.lookProg, this.lookTex, this.lookUniforms(this.base));
      }
    }
    if (this.dirtyRetro) {
      this.dirtyRetro = false;
      const src = this.lookTex || this.base;
      if (retroIsIdentity(this.retro)) { if (this.retroTex) { this.retroTex.dispose(); this.retroTex = null; } }
      else {
        if (!this.retroTex) this.retroTex = this.g.target(W, H);
        // u_res stays the full size so pixel-based effects (masks, scanlines) look the same in draft
        this.g.pass(this.retroProg, this.retroTex, { u_tex: src, u_res: [this.base.w, this.base.h], ...retroUniforms(this.retro, this.time()) });
      }
      this.e1 = this.retroTex || this.lookTex || this.base;
    }
  }
  time() { return 3.7 + this.seed * 13.1; }
  /** While a slider or swipe is moving, preview at half resolution; snap to full quality on release. */
  beginDraft() { if (!this.draft) { this.draft = true; } }
  endDraft() { if (this.draft) { this.draft = false; this.dirtyLook = true; this.app.requestRender(); } }
  render(v, clip) { this.update(); super.render(v, clip); }
  touchLook() { this.dirtyLook = true; this.changed = true; this.app.requestRender(); }
  touchRetro() { this.dirtyRetro = true; this.changed = true; this.app.requestRender(); }

  /* ---------------- selections ---------------- */
  async chooseLens(i) {
    if (i === this.lens) return;
    this.lens = i; const L = LENSES[i];
    this.curveTex.upload(lensCurveData(L)); this.toneTex.upload(toneData(L.tone));
    this.lensAmt = 1; this.touchLook(); this.app.ui.refreshTool();
  }
  setLight(i) {
    this.light = i; const p = LIGHTS[i];
    if (this.lightTex) { this.lightTex.dispose(); this.lightTex = null; }
    if (p.mode === 4) { if (!this.glowTex) this.glowTex = this.fx.brightPass(this.base, 0.55); }
    else if (p.mode) this.lightTex = this.g.fromSource(layerCanvas('light', p));
    this.touchLook(); this.app.ui.refreshTool();
  }
  setTexture(i) {
    this.texIdx = i; const p = TEXTURES[i];
    if (this.texTex) { this.texTex.dispose(); this.texTex = null; }
    if (p.mode && p.mode !== 4) this.texTex = this.g.fromSource(layerCanvas('tex', p));
    this.touchLook(); this.app.ui.refreshTool();
  }
  applyPreset(id) {
    const P = RETRO_PRESETS.find(p => p.id === id); if (!P) return;
    this.retro = { ...retroDefaults(), ...P.set }; this.preset = id;
    this.touchRetro(); this.app.ui.refreshTool();
  }
  resetModule(modId) {
    const m = RETRO_MODULES.find(x => x.id === modId);
    m.params.forEach(p => { this.retro[p.id] = p.def; });
    this.preset = 'none'; this.touchRetro(); this.app.ui.refreshTool();
  }
  setCat(c) { this.cat = c; this.setPref('cat', c); this.app.ui.refreshTool(); }

  /** The dial target for the current category (what the slider and the swipe gesture change). */
  dialTargets() {
    if (this.mode !== 'swipe') return this.brushTargets();
    return this._dialTargets().map(t => ({ ...t, start: () => this.beginDraft(), done: () => this.endDraft() }));
  }
  _dialTargets() {
    if (this.cat === 'lens') return [{ id: 'amt', label: 'Amount', min: 0, max: 100, def: 100, get: () => Math.round(this.lensAmt * 100), set: v => { this.lensAmt = v / 100; this.touchLook(); }, fmt: v => v + '%', disabled: this.lens === 0 }];
    if (this.cat === 'light') return [{ id: 'amt', label: 'Amount', min: 0, max: 100, def: 80, get: () => Math.round(this.lightAmt * 100), set: v => { this.lightAmt = v / 100; this.touchLook(); }, fmt: v => v + '%', disabled: !LIGHTS[this.light].mode }];
    if (this.cat === 'texture') return [{ id: 'amt', label: 'Amount', min: 0, max: 100, def: 60, get: () => Math.round(this.texAmt * 100), set: v => { this.texAmt = v / 100; this.touchLook(); }, fmt: v => v + '%', disabled: !TEXTURES[this.texIdx].mode }];
    if (this.cat === 'retro') return [];
    const mod = RETRO_MODULES.find(m => m.id === this.cat);
    const p = mod.params.find(x => x.id === this.param[mod.id]);
    const t = { id: p.id, label: p.full, min: 0, max: 100, def: p.def, get: () => this.retro[p.id], set: v => { this.retro[p.id] = v; this.preset = 'custom'; this.touchRetro(); this.app.ui.markParam(p.id, v !== p.def); } };
    if (p.type === 'select') t.options = p.opts.map(o => ({ v: o.v, n: o.n }));
    return [t];
  }
  brushTargets() {
    return [
      { id: 'size', label: 'Size', min: 6, max: 120, def: 44, get: () => Math.round(this.size), set: v => { this.size = v; this.setPref('size', v); this.app.showBrushPreview(v); } },
      { id: 'strength', label: 'Strength', min: 5, max: 100, def: 100, get: () => Math.round(this.strength * 100), set: v => { this.strength = v / 100; this.setPref('strength', this.strength); }, fmt: v => v + '%' },
    ];
  }

  /* ---------------- input ---------------- */
  async setMode(m) {
    if ((m === 'brush') && this.mode === 'swipe' && !this.mask.touched) {
      // first brush stroke: start from "no filter" so painting adds it locally
      this.mask.fillChannels([1, 1, 1, 1], 0); this.mask.undoStack.pop().dispose();
      this.app.toast('Paint where the filter should appear', 1800);
    }
    super.setMode(m);
  }
  wantsOneFinger() { return true; }
  down(p) {
    if (this.mode === 'swipe') {
      const t = this.dialTargets()[0];
      if (!t || t.options || t.disabled) { this.swipe = null; return; }
      this.swipe = { x: p.x, v: t.get(), t }; this.beginDraft();
      this.showDial(t); return;
    }
    super.down(p);
  }
  move(p) {
    if (this.mode === 'swipe') {
      const s = this.swipe; if (!s) return;
      const v = Math.round(clamp(s.v + (p.x - s.x) / (this.app.view.w * 0.85) * (s.t.max - s.t.min), s.t.min, s.t.max));
      if (v !== s.t.get()) { s.t.set(v); this.app.ui.syncDial(); }
      this.showDial(s.t); return;
    }
    super.move(p);
  }
  up(p, info) { if (this.mode === 'swipe') { this.swipe = null; this.endDraft(); return; } super.up(p, info); }
  cancel() { if (this.mode === 'swipe') { if (this.swipe) { this.swipe.t.set(this.swipe.v); this.app.ui.syncDial(); } this.swipe = null; this.endDraft(); return; } super.cancel(); }
  showDial(t) { const v = t.get(); this.app.hud(`${t.label} <b>${t.fmt ? t.fmt(v) : v}</b>`); }
  doubleTap() { if (this.mode === 'swipe') return true; return super.doubleTap(); }
  get isDirty() { return !this.lookIdentity() || !retroIsIdentity(this.retro); }
  get canUndo() { return this.mask.canUndo; }

  /* ---------------- thumbnails ---------------- */
  makeThumbBase() {
    const s = this.doc.current(), src = pixelsToCanvas(s.data, s.w, s.h);
    const c = makeCanvas(THUMB, THUMB), g = c.getContext('2d'), m = Math.min(s.w, s.h);
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, (s.w - m) / 2, (s.h - m) / 2, m, m, 0, 0, THUMB, THUMB);
    this.thumbTex = this.g.fromSource(c);
    this.thumbA = this.g.target(THUMB, THUMB); this.thumbB = this.g.target(THUMB, THUMB);
  }
  thumbLook(over) {
    const tmp = [];
    if (over.lens !== undefined) { const L = LENSES[over.lens]; over.curve = this.g.tex(256, 1, { data: lensCurveData(L) }); over.tone = this.g.tex(256, 1, { data: toneData(L.tone) }); over.lensAmt = 1; tmp.push(over.curve, over.tone); }
    if (over.light !== undefined) { const lt = LIGHTS[over.light]; if (lt.mode && lt.mode !== 4) { over.lightTex = this.g.fromSource(layerCanvas('light', lt)); tmp.push(over.lightTex); } if (lt.mode === 4) over.glow = this.thumbTex; over.lightAmt = 0.85; }
    if (over.tex !== undefined) { const tx = TEXTURES[over.tex]; if (tx.mode && tx.mode !== 4) { over.texTex = this.g.fromSource(layerCanvas('tex', tx)); tmp.push(over.texTex); } over.texAmt = 0.9; }
    const u = this.lookUniforms(this.thumbTex, over);
    if (over.tex !== undefined && TEXTURES[over.tex].grain) u.u_gr = [0.5, TEXTURES[over.tex].grain[1], TEXTURES[over.tex].grain[2] * 1.4, 0];
    this.g.pass(this.lookProg, this.thumbA, u);
    tmp.forEach(t => t.dispose());
    return this.thumbA;
  }
  thumbRead(t) { return pixelsToCanvas(this.g.read(t), THUMB, THUMB); }
  thumbPreset(P) {
    const look = this.lookIdentity() ? this.thumbTex : this.thumbLook({});
    if (P.id === 'none') return this.thumbRead(look === this.thumbTex ? this.copyThumb() : look);
    this.g.pass(this.retroProg, this.thumbB, { u_tex: look, u_res: [THUMB * 3, THUMB * 3], ...retroUniforms({ ...retroDefaults(), ...P.set }, this.time()) });
    return this.thumbRead(this.thumbB);
  }
  copyThumb() { this.g.pass(this.g.passProgram('copy', COPY), this.thumbA, { u_tex: this.thumbTex }); return this.thumbA; }

  /* ---------------- apply / dispose ---------------- */
  async apply() {
    if (!this.isDirty) return null;
    this.draft = false; this.update();
    const out = this.g.target(this.base.w, this.base.h);
    const u = this.uniforms(); u.u_showMask = 0; u.u_active = 0;
    this.g.pass(this.progs.pass, out, u);
    return out;
  }
  dispose() {
    const keep = this.e1; this.e1 = null;
    super.dispose();
    [this.curveTex, this.toneTex, this.grainTex, this.lightTex, this.texTex, this.glowTex, this.thumbTex, this.thumbA, this.thumbB, this.lookTex, this.retroTex]
      .forEach(t => t && t !== this.doc.tex && t.dispose());
    void keep;
  }

  /* ---------------- panel ---------------- */
  catMarked(id) {
    if (id === 'lens') return this.lens !== 0;
    if (id === 'light') return !!LIGHTS[this.light].mode;
    if (id === 'texture') return !!TEXTURES[this.texIdx].mode;
    if (id === 'retro') return this.preset !== 'none' && this.preset !== 'custom';
    const m = RETRO_MODULES.find(x => x.id === id);
    return m ? !moduleIsDefault(m, this.retro) : false;
  }
  buildPanel(P) {
    P.tabs(CATS.map(c => ({ ...c, mark: this.catMarked(c.id), sep: c.id === 'retro' })), this.cat, c => this.setCat(c));
    const c = this.cat;
    if (c === 'lens') P.items(LENSES.map((l, i) => ({ id: i, name: l.name, thumb: () => this.thumbRead(this.thumbLook({ lens: i })) })), this.lens, i => this.chooseLens(i), { cacheKey: 'lens' });
    else if (c === 'light') P.items(LIGHTS.map((l, i) => ({ id: i, name: l.name, thumb: () => this.thumbRead(this.thumbLook({ light: i })) })), this.light, i => this.setLight(i), { cacheKey: 'light' + this.lens });
    else if (c === 'texture') P.items(TEXTURES.map((l, i) => ({ id: i, name: l.name, thumb: () => this.thumbRead(this.thumbLook({ tex: i })) })), this.texIdx, i => this.setTexture(i), { cacheKey: 'tex' + this.lens });
    else if (c === 'retro') P.items(RETRO_PRESETS.map(p => ({ id: p.id, name: p.name, thumb: () => this.thumbPreset(p) })), this.preset, id => this.applyPreset(id), { cacheKey: 'retro' + this.lens + this.light + this.texIdx });
    else {
      const mod = RETRO_MODULES.find(m => m.id === c);
      P.chips(mod.params.map(p => ({ id: p.id, label: p.label, mark: this.retro[p.id] !== p.def })), this.param[mod.id], id => { this.param[mod.id] = id; this.app.ui.refreshTool(); }, { params: true });
    }
    // the single slider
    if (this.mode === 'swipe') {
      const t = this.dialTargets();
      if (t.length) P.dial(t, t[0].id);
      else P.note('Tap a preset, then fine-tune it in Gel, NTSC, CRT, LED, Bloom, Noise, Angle or Adjust');
    } else P.dial(this.brushTargets(), this.brushSel, id => { this.brushSel = id; });
    // secondary actions
    if (c === 'light' || c === 'texture') {
      P.action('Rotate', 'rotate', () => { if (c === 'light') this.lightRot = (this.lightRot + 1) % 4; else this.texRot = (this.texRot + 1) % 4; this.touchLook(); });
      P.action('Flip', 'flip', () => { if (c === 'light') this.lightFlip = !this.lightFlip; else this.texFlip = !this.texFlip; this.touchLook(); });
    }
    if (RETRO_MODULES.find(m => m.id === c)) P.action('Reset ' + CATS.find(x => x.id === c).label, 'restore', () => this.resetModule(c));
    if (c === 'noise' || c === 'retro' || c === 'ntsc') P.action('Reseed', 'shuffle', () => { this.seed++; this.touchRetro(); });
    if (this.mode !== 'swipe') {
      P.action('Fill', 'fill', () => { this.mask.fillChannels([1, 0, 0, 0], 1); this.app.requestRender(); this.app.ui.refreshHistory(); });
      P.action('Clear', 'clear', () => { this.mask.fillChannels([1, 1, 1, 1], 0); this.app.requestRender(); this.app.ui.refreshHistory(); });
      P.action('Mask', 'eye', () => { this.showMask = !this.showMask; this.app.requestRender(); this.app.ui.refreshTool(); }, { on: this.showMask });
    }
    P.modes(this.modes, this.mode, m => this.setMode(m));
  }
}
export { RETRO_PARAMS };
