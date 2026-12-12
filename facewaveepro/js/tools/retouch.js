// Facewavee Pro — brush retouch tools: Whiten, Smooth, Details, Tones, Defocus.
import { BrushTool } from './base.js';
import { hexToRgb, rgbToHex } from '../core/util.js';

/* ------------------------------------------------------------------ */
export class SmoothTool extends BrushTool {
  static id = 'smooth'; static title = 'Smooth'; static defaultSize = 38; static defaultStrength = 0.85;
  constructor(app) {
    super(app);
    this.modes = [{ id: 'smooth', label: 'Smooth', icon: 'smooth' }, { id: 'smoother', label: 'Smoother', icon: 'smoother' }, { id: 'erase', label: 'Erase', icon: 'erase' }];
    this.mode = 'smooth';
  }
  async prepare() { this.e1 = this.fx.skinSmooth(this.base, false); }
  modeInfo() {
    if (this.mode === 'erase') return { chan: [1, 1, 1, 1], erase: true };
    return { chan: this.mode === 'smoother' ? [0, 1, 0, 0] : [1, 0, 0, 0], erase: false };
  }
  async setMode(m) {
    if (m === 'smoother' && !this.e2) await this.app.withBusy('Preparing', () => { this.e2 = this.fx.skinSmooth(this.base, true); });
    super.setMode(m);
    if (m === 'smoother') this.app.tipOnce('smoother', 'Smoother removes stronger blemishes — use it sparingly');
  }
  buildPanel(P) { P.modes(this.modes, this.mode, m => this.setMode(m)); this.brushControls(P); }
  static help = { title: 'Smooth', items: [['brush', 'Paint over skin to soften it'], ['smoother', 'Switch to Smoother for stubborn spots'], ['erase', 'Erase where the effect went too far'], ['pinch', 'Two fingers to zoom and move']] };
}

/* ------------------------------------------------------------------ */
export class WhitenTool extends BrushTool {
  static id = 'whiten'; static title = 'Whiten'; static defaultSize = 22; static defaultStrength = 0.75;
  constructor(app) { super(app); this.modes = [{ id: 'whiten', label: 'Whiten', icon: 'whiten' }, { id: 'erase', label: 'Erase', icon: 'erase' }]; this.mode = 'whiten'; }
  async prepare() { this.e1 = this.fx.whiten(this.base, 1); }
  buildPanel(P) { P.modes(this.modes, this.mode, m => this.setMode(m)); this.brushControls(P); }
  static help = { title: 'Whiten', items: [['brush', 'Paint teeth or the whites of the eyes'], ['zoom', 'Zoom in for precise control'], ['erase', 'Erase spill onto lips or skin']] };
}

/* ------------------------------------------------------------------ */
export class DetailsTool extends BrushTool {
  static id = 'details'; static title = 'Details'; static defaultSize = 30; static defaultStrength = 0.7;
  constructor(app) { super(app); this.modes = [{ id: 'details', label: 'Details', icon: 'details' }, { id: 'erase', label: 'Erase', icon: 'erase' }]; this.mode = 'details'; }
  async prepare() { this.e1 = this.fx.details(this.base); }
  buildPanel(P) { P.modes(this.modes, this.mode, m => this.setMode(m)); this.brushControls(P); }
  static help = { title: 'Details', items: [['brush', 'Paint eyes, lashes, hair or jewellery to bring out detail'], ['slow', 'Linger for a stronger effect'], ['erase', 'Erase to soften again']] };
}

/* ------------------------------------------------------------------ */
export const TONE_SWATCHES = [
  { id: 'light', name: 'Light', hex: '#ffffff', mode: 1 },
  { id: 'shade', name: 'Shade', hex: '#1a1a1a', mode: 2 },
  { id: 'porcelain', name: 'Porcelain', hex: '#f3d9c9' },
  { id: 'peach', name: 'Peach', hex: '#f2b48c' },
  { id: 'tan', name: 'Tan', hex: '#c98b5e' },
  { id: 'bronze', name: 'Bronze', hex: '#9b5e34' },
  { id: 'cocoa', name: 'Cocoa', hex: '#6b3e26' },
  { id: 'blush', name: 'Blush', hex: '#e98a95' },
  { id: 'rose', name: 'Rose', hex: '#d1506b' },
  { id: 'coral', name: 'Coral', hex: '#ee6a4f' },
  { id: 'red', name: 'Red', hex: '#c4162a' },
  { id: 'berry', name: 'Berry', hex: '#8a1b4a' },
  { id: 'plum', name: 'Plum', hex: '#5e2a5c' },
  { id: 'lilac', name: 'Lilac', hex: '#a585c9' },
  { id: 'sky', name: 'Sky', hex: '#5d9bd8' },
  { id: 'teal', name: 'Teal', hex: '#2a8f8a' },
  { id: 'emerald', name: 'Emerald', hex: '#2f8a4a' },
  { id: 'olive', name: 'Olive', hex: '#7a7a33' },
  { id: 'gold', name: 'Gold', hex: '#d8a933' },
  { id: 'honey', name: 'Honey', hex: '#b9782a' },
  { id: 'auburn', name: 'Auburn', hex: '#8d3b1f' },
  { id: 'espresso', name: 'Espresso', hex: '#3b2418' },
  { id: 'ash', name: 'Ash', hex: '#9d958c' },
  { id: 'platinum', name: 'Platinum', hex: '#e8e2d2' },
];

export class TonesTool extends BrushTool {
  static id = 'tones'; static title = 'Tones'; static defaultSize = 34; static defaultStrength = 0.55;
  constructor(app) {
    super(app);
    this.modes = [{ id: 'brush', label: 'Brush', icon: 'brush' }, { id: 'picker', label: 'Picker', icon: 'picker' }, { id: 'erase', label: 'Erase', icon: 'erase' }];
    this.mode = 'brush';
    const last = this.pref('swatch', 'blush');
    this.swatch = TONE_SWATCHES.find(s => s.id === last) || TONE_SWATCHES[7];
    this.custom = this.pref('custom', null);
  }
  async prepare() { this.rebuildEffect(); }
  colorOf() { return this.swatch.id === 'custom' ? { hex: this.custom, mode: 0 } : { hex: this.swatch.hex, mode: this.swatch.mode || 0 }; }
  rebuildEffect() {
    if (this.e1) this.e1.dispose();
    const c = this.colorOf();
    this.e1 = this.fx.colorize(this.base, hexToRgb(c.hex), c.mode);
  }
  /** Lock painted colour into the working image so a new colour can be painted. */
  bake() {
    if (!this.mask.touched) return;
    const out = this.g.target(this.base.w, this.base.h);
    const u = this.uniforms(); u.u_active = 0; u.u_showMask = 0;
    this.g.pass(this.progs.pass, out, u);
    if (this.base !== this.doc.tex) this.base.dispose();
    this.base = out;
    this.mask.dispose();
    this.mask = new BrushMask_(this);
    this.baked = true;
  }
  selectSwatch(s) {
    this.bake();
    this.swatch = s; this.setPref('swatch', s.id);
    this.rebuildEffect();
    if (this.mode === 'picker') this.mode = 'brush';
    this.app.ui.refreshTool(); this.app.requestRender();
  }
  wantsOneFinger() { return true; }
  down(p) { if (this.mode === 'picker') { this.pick(p); return; } super.down(p); }
  move(p) { if (this.mode === 'picker') { this.pick(p, true); return; } super.move(p); }
  up(p, info) { if (this.mode === 'picker') { this.pickDone(); return; } super.up(p, info); }
  longPress(p) { if (this.mode === 'picker') return false; this.cancel(); this.pick(p); this.pickDone(); return true; }
  pick(p, live) {
    const c = this.base === this.doc.tex ? this.doc.pick(p.img.x, p.img.y) : this.pickFrom(this.base, p.img);
    this.picked = rgbToHex(...c);
    this.cursor = p.img; this.app.loupeAt(p); this.app.requestRender();
    this.app.hud(`<span class="sw-dot" style="background:${this.picked}"></span>${this.picked.toUpperCase()}`);
  }
  pickFrom(t, ip) { const d = this.g.read(t, Math.max(0, Math.min(t.w - 1, Math.round(ip.x))), Math.max(0, Math.min(t.h - 1, Math.round(ip.y))), 1, 1); return [d[0] / 255, d[1] / 255, d[2] / 255]; }
  pickDone() {
    this.app.loupeOff(); this.cursor = null;
    if (!this.picked) return;
    this.custom = this.picked; this.setPref('custom', this.custom);
    this.mode = 'brush';
    this.selectSwatch({ id: 'custom', name: 'Picked', hex: this.custom });
    this.app.toast('Colour picked from photo');
  }
  overlay(o) { if (this.mode === 'picker' && this.cursor) { o.pickerRing(this.cursor.x, this.cursor.y, this.picked); return; } super.overlay(o); }
  get isDirty() { return this.baked || super.isDirty; }
  buildPanel(P) {
    P.modes(this.modes, this.mode, m => this.setMode(m));
    const list = this.custom ? [{ id: 'custom', name: 'Picked', hex: this.custom }, ...TONE_SWATCHES] : TONE_SWATCHES;
    P.swatches(list, this.swatch.id, s => this.selectSwatch(s));
    P.button('Fill', 'fill', () => { this.mask.fillChannels([1, 0, 0, 0], this.strength); this.changed = true; this.app.requestRender(); this.app.ui.refreshHistory(); }, { advanced: true });
    P.button('Clear', 'clear', () => { this.mask.fillChannels([1, 1, 1, 1], 0); this.app.requestRender(); this.app.ui.refreshHistory(); }, { advanced: true });
    this.brushControls(P);
  }
  static help = { title: 'Tones', items: [['brush', 'Paint colour: blush, lipstick, tan, hair or eye colour'], ['hold', 'Long-press the photo to pick a colour from it'], ['palette', 'Choose Light or Shade to sculpt with light'], ['erase', 'Erase to remove colour']] };
}
// small adapter so bake() can recreate the mask with the same settings
import { BrushMask } from '../core/brush.js';
function BrushMask_(tool) { return new BrushMask(tool.g, tool.base.w, tool.base.h, { fill: tool.maskFill }); }

/* ------------------------------------------------------------------ */
export class DefocusTool extends BrushTool {
  static id = 'defocus'; static title = 'Defocus'; static defaultSize = 60; static defaultStrength = 1;
  constructor(app) {
    super(app);
    this.modes = [{ id: 'defocus', label: 'Defocus', icon: 'defocus' }, { id: 'blur', label: 'Blur', icon: 'blur' }, { id: 'erase', label: 'Erase', icon: 'erase' }];
    this.mode = 'defocus';
    this.amount = this.pref('amount', 1);
  }
  async prepare() { this.makeBokeh(); }
  makeBokeh() { if (this.e1) this.e1.dispose(); this.e1 = this.fx.bokeh(this.base, Math.max(6, Math.max(this.base.w, this.base.h) * 0.0135 * this.amount)); }
  makeBlur() { if (this.e2) this.e2.dispose(); this.e2 = this.fx.blur(this.base, Math.max(3, Math.max(this.base.w, this.base.h) * 0.007 * this.amount)); }
  flow() { return 0.12; }
  modeInfo() {
    if (this.mode === 'erase') return { chan: [1, 1, 1, 1], erase: true };
    return { chan: this.mode === 'blur' ? [0, 1, 0, 0] : [1, 0, 0, 0], erase: false };
  }
  async setMode(m) {
    if (m === 'blur' && !this.e2) await this.app.withBusy('Preparing', () => this.makeBlur());
    super.setMode(m);
  }
  buildPanel(P) {
    P.modes(this.modes, this.mode, m => this.setMode(m));
    this.brushControls(P);
    P.slider('Blur amount', 40, 200, Math.round(this.amount * 100), v => {
      this.amount = v / 100; this.setPref('amount', this.amount);
      clearTimeout(this._t); this._t = setTimeout(() => this.app.withBusy('Updating', () => { this.makeBokeh(); if (this.e2) this.makeBlur(); this.app.requestRender(); }), 250);
    }, { advanced: true, fmt: v => v + '%' });
  }
  static help = { title: 'Defocus', items: [['brush', 'Paint the background to throw it out of focus'], ['blur', 'Blur is softer; Defocus keeps round lens highlights'], ['erase', 'Erase to bring areas back into focus']] };
}
