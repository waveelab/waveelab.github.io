// Facewavee Pro — Filters: Lens x Lighting x Texture, swipe to set strength, brush for local filtering.
import { BrushTool } from './base.js';
import { FILTER_COMPOSE } from '../core/shaders.js';
import { LENSES, LIGHTS, TEXTURES, lensCurveData, toneData, layerCanvas, grainData } from '../core/looks.js';
import { clamp, makeCanvas, pixelsToCanvas } from '../core/util.js';

const TABS = [{ id: 'lens', label: 'Lens' }, { id: 'light', label: 'Lighting' }, { id: 'texture', label: 'Texture' }];

export class FiltersTool extends BrushTool {
  static id = 'filters'; static title = 'Filters'; static defaultSize = 44; static defaultStrength = 1;
  constructor(app) {
    super(app);
    this.composeKey = 'filter'; this.composeFS = FILTER_COMPOSE;
    this.maskFill = [1, 0, 0, 0];
    this.modes = [{ id: 'swipe', label: 'Adjust', icon: 'swipe' }, { id: 'brush', label: 'Brush', icon: 'brush' }, { id: 'erase', label: 'Erase', icon: 'erase' }];
    this.mode = 'swipe';
    this.tab = 'lens';
    this.lens = 0; this.lensAmt = 1;
    this.light = 0; this.lightAmt = 0.8; this.lightRot = 0; this.lightFlip = false;
    this.texIdx = 0; this.texAmt = 0.6; this.texRot = 0; this.texFlip = false;
    this.usesLoupe = true;
  }
  async prepare() {
    const g = this.g;
    this.curveTex = g.tex(256, 1, { data: lensCurveData(LENSES[0]) });
    this.toneTex = g.tex(256, 1, { data: toneData(null) });
    const gd = grainData();
    this.grainTex = g.tex(gd.size, gd.size, { data: gd.data, wrap: 'repeat' });
    this.lightTex = null; this.texTex = null; this.glowTex = null;
    this.makeThumbBase();
  }
  modeInfo() { return this.mode === 'erase' ? { chan: [1, 1, 1, 1], erase: true } : { chan: [1, 0, 0, 0], erase: false }; }
  uniforms() {
    const L = LENSES[this.lens], lt = LIGHTS[this.light], tx = TEXTURES[this.texIdx];
    const gs = Math.max(this.base.w, this.base.h) / 2048;
    return {
      u_base: this.base, u_curve: this.curveTex, u_tone: this.toneTex,
      u_light: this.lightTex || this.base, u_tex: this.texTex || this.base, u_grain: this.grainTex, u_glow: this.glowTex || this.base,
      u_lens: [L.id === 'none' ? 0 : this.lensAmt, L.toneMix || 0, L.tone ? (L.toneMode || 1) : 0, L.sat || 0],
      u_lt: [lt.mode ? this.lightAmt : 0, lt.mode, this.lightRot, this.lightFlip ? 1 : 0],
      u_tx: [tx.mode ? this.texAmt : 0, tx.mode, this.texRot, this.texFlip ? 1 : 0],
      u_gr: tx.grain ? [Math.max(0.6, tx.grain[0] * gs), tx.grain[1], tx.grain[2], 0] : [1, 0, 0, 0],
      u_img: [this.base.w, this.base.h],
      ...this.mask.uniforms(this.strokeStrength ?? this.strength, this.modeInfo().erase, this.modeInfo().chan, this.showMask),
    };
  }
  /* ---------- selection ---------- */
  setLens(i) {
    this.lens = i; const L = LENSES[i];
    this.curveTex.upload(lensCurveData(L));
    this.toneTex.upload(toneData(L.tone));
    this.lensAmt = 1; this.changed = true;
    this.app.requestRender();
  }
  async chooseLens(i) {
    if (i === this.lens) return;
    if (this.mask.canUndo) {
      const ok = await this.app.confirm('Change lens?', 'Picking a new lens clears the areas you brushed or erased.', 'Use New Lens');
      if (!ok) return;
      this.mask.reset(); this.mask.undoStack.forEach(t => t.dispose()); this.mask.undoStack = [];
    }
    this.setLens(i); this.app.ui.refreshTool(); this.app.ui.refreshHistory();
  }
  setLight(i) {
    this.light = i; const p = LIGHTS[i];
    if (this.lightTex) { this.lightTex.dispose(); this.lightTex = null; }
    if (p.mode === 4) { if (!this.glowTex) this.glowTex = this.fx.brightPass(this.base, 0.55); }
    else if (p.mode) this.lightTex = this.g.fromSource(layerCanvas('light', p));
    this.changed = true; this.app.requestRender();
  }
  setTexture(i) {
    this.texIdx = i; const p = TEXTURES[i];
    if (this.texTex) { this.texTex.dispose(); this.texTex = null; }
    if (p.mode && p.mode !== 4) this.texTex = this.g.fromSource(layerCanvas('tex', p));
    this.changed = true; this.app.requestRender();
  }
  get amount() { return this.tab === 'lens' ? this.lensAmt : this.tab === 'light' ? this.lightAmt : this.texAmt; }
  set amount(v) { v = clamp(v, 0, 1); if (this.tab === 'lens') this.lensAmt = v; else if (this.tab === 'light') this.lightAmt = v; else this.texAmt = v; this.changed = true; }

  /* ---------- input ---------- */
  wantsOneFinger() { return true; }
  down(p) {
    if (this.mode === 'swipe') { this.swipe = { x: p.x, a: this.amount }; this.showAmount(); return; }
    super.down(p);
  }
  move(p) {
    if (this.mode === 'swipe') {
      if (!this.swipe) return;
      this.amount = this.swipe.a + (p.x - this.swipe.x) / (this.app.view.w * 0.8);
      this.showAmount(); this.app.ui.syncSlider('amount', Math.round(this.amount * 100)); this.app.requestRender(); return;
    }
    super.move(p);
  }
  up(p, info) { if (this.mode === 'swipe') { this.swipe = null; this.app.ui.refreshHistory(); return; } super.up(p, info); }
  cancel() { if (this.mode === 'swipe') { this.swipe = null; return; } super.cancel(); }
  showAmount() { const t = TABS.find(t => t.id === this.tab).label; this.app.hud(`${t} <b>${Math.round(this.amount * 100)}</b>`); }
  doubleTap() { if (this.mode === 'swipe') return true; return super.doubleTap(); }
  get isDirty() { return this.lens !== 0 || (LIGHTS[this.light].mode && this.lightAmt > 0) || (TEXTURES[this.texIdx].mode && this.texAmt > 0); }
  get canUndo() { return this.mask.canUndo; }

  /* ---------- thumbnails ---------- */
  makeThumbBase() {
    const S = 132, s = this.doc.current(), src = pixelsToCanvas(s.data, s.w, s.h);
    const c = makeCanvas(S, S), g = c.getContext('2d'), m = Math.min(s.w, s.h);
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, (s.w - m) / 2, (s.h - m) / 2, m, m, 0, 0, S, S);
    this.thumbTex = this.g.fromSource(c);
    this.thumbTarget = this.g.target(S, S);
    this.thumbMask = this.g.target(4, 4); this.g.clear(this.thumbMask, 1, 0, 0, 0);
  }
  /** Render one thumbnail with temporary settings; returns a canvas. */
  thumb(over) {
    const save = { lens: this.lens, light: this.light, texIdx: this.texIdx };
    const L = LENSES[over.lens ?? this.lens];
    let curve = this.curveTex, tone = this.toneTex, tmpC = null, tmpT = null, lightT = this.lightTex, texT = this.texTex, tmpL = null, tmpX = null;
    if (over.lens !== undefined) { tmpC = this.g.tex(256, 1, { data: lensCurveData(L) }); tmpT = this.g.tex(256, 1, { data: toneData(L.tone) }); curve = tmpC; tone = tmpT; }
    const lt = LIGHTS[over.light ?? this.light], tx = TEXTURES[over.tex ?? this.texIdx];
    if (over.light !== undefined && lt.mode && lt.mode !== 4) { tmpL = this.g.fromSource(layerCanvas('light', lt)); lightT = tmpL; }
    if (over.tex !== undefined && tx.mode && tx.mode !== 4) { tmpX = this.g.fromSource(layerCanvas('tex', tx)); texT = tmpX; }
    const u = {
      u_base: this.thumbTex, u_curve: curve, u_tone: tone, u_light: lightT || this.thumbTex, u_tex: texT || this.thumbTex, u_grain: this.grainTex, u_glow: this.thumbTex,
      u_lens: [L.id === 'none' ? 0 : 1, L.toneMix || 0, L.tone ? (L.toneMode || 1) : 0, L.sat || 0],
      u_lt: [lt.mode && lt.mode !== 4 ? 0.85 : 0, lt.mode === 4 ? 0 : lt.mode, this.lightRot, 0],
      u_tx: [tx.mode ? 0.9 : 0, tx.mode, this.texRot, 0], u_gr: tx.grain ? [0.5, tx.grain[1], tx.grain[2] * 1.4, 0] : [1, 0, 0, 0], u_img: [132, 132],
      u_mask: this.thumbMask, u_stroke: this.thumbMask, u_strength: 1, u_erase: 0, u_active: 0, u_chan: [1, 0, 0, 0], u_showMask: 0,
    };
    this.g.pass(this.progs.pass, this.thumbTarget, u);
    const px = this.g.read(this.thumbTarget);
    [tmpC, tmpT, tmpL, tmpX].forEach(t => t && t.dispose());
    Object.assign(this, save);
    return pixelsToCanvas(px, 132, 132);
  }

  async apply() {
    if (!this.isDirty) return null;
    const out = this.g.target(this.base.w, this.base.h);
    const u = this.uniforms(); u.u_active = 0; u.u_showMask = 0;
    this.g.pass(this.progs.pass, out, u);
    return out;
  }
  dispose() {
    super.dispose();
    [this.curveTex, this.toneTex, this.grainTex, this.lightTex, this.texTex, this.glowTex, this.thumbTex, this.thumbTarget, this.thumbMask].forEach(t => t && t.dispose());
  }

  buildPanel(P) {
    P.tabs(TABS, this.tab, t => { this.tab = t; this.app.ui.refreshTool(); });
    if (this.tab === 'lens') P.items(LENSES.map((l, i) => ({ id: i, name: l.name, thumb: () => this.thumb({ lens: i }) })), this.lens, i => this.chooseLens(i), { cacheKey: 'lens' });
    else if (this.tab === 'light') P.items(LIGHTS.map((l, i) => ({ id: i, name: l.name, thumb: () => this.thumb({ light: i }) })), this.light, i => { this.setLight(i); this.app.ui.refreshTool(); }, { cacheKey: 'light' });
    else P.items(TEXTURES.map((l, i) => ({ id: i, name: l.name, thumb: () => this.thumb({ tex: i }) })), this.texIdx, i => { this.setTexture(i); this.app.ui.refreshTool(); }, { cacheKey: 'tex' });
    P.modes(this.modes, this.mode, m => this.setMode(m));
    if (this.tab !== 'lens') {
      P.button('Rotate', 'rotate', () => { if (this.tab === 'light') this.lightRot = (this.lightRot + 1) % 4; else this.texRot = (this.texRot + 1) % 4; this.app.requestRender(); });
      P.button('Flip', 'flip', () => { if (this.tab === 'light') this.lightFlip = !this.lightFlip; else this.texFlip = !this.texFlip; this.app.requestRender(); });
    }
    P.slider('Amount', 0, 100, Math.round(this.amount * 100), v => { this.amount = v / 100; this.app.requestRender(); }, { key: 'amount', fmt: v => v + '%' });
    this.brushControls(P, { strength: false });
  }
  static help = { title: 'Filters', items: [['swipe', 'Swipe left or right on the photo to set the strength'], ['palette', 'Stack a Lens, a Lighting effect and a Texture'], ['rotate', 'Rotate lighting or texture to match the photo'], ['brush', 'Use Brush and Erase for local filtering']] };
}
