// Facewavee — view transform (zoom / pan) and multi-touch gesture recognition.
import { clamp, animate, dist } from './util.js';

export class View {
  constructor() {
    this.s = 1; this.x = 0; this.y = 0; this.fit = 1;
    this.w = 1; this.h = 1; this.iw = 0; this.ih = 0; this.dpr = 1;
    this.pad = 14; this._anim = null; this.onChange = null;
    this.fitted = true;              // true while the photo is shown "fit to screen"
    this.inset = 0;                  // height covered by the tool panel at the bottom
  }
  get vh() { return Math.max(40, this.h - this.inset); }
  /** The panel changed height: glide the photo into the new free area (canvas is not resized). */
  setInset(b) {
    // the photo area reserves room for the tallest tool panel, so opening / switching tools never moves it
    const eff = Math.max(b, Math.min(this.reserve || 0, this.h * 0.45));
    if (Math.abs(eff - this.inset) < 0.5) return;
    const dy = (this.inset - eff) / 2; const first = this.inset === 0; this.inset = eff; this.computeFit();
    if (!this.iw) return;
    if (this.fitted) { const s = this.fit, x = (this.w - this.iw * s) / 2, y = (this.vh - this.ih * s) / 2; if (first) { this.s = s; this.x = x; this.y = y; this.changed(); } else this.animateTo(s, x, y, 260, true); }
    else this.animateTo(this.s, this.x, this.y + dy, 260);
  }
  /** Stage resized (e.g. the tool panel opened). A fitted photo glides to the new fit instead of jumping. */
  setStage(w, h, dpr) {
    const first = this.w <= 1;
    this.w = w; this.h = h; this.dpr = dpr;
    this.computeFit();
    if (!this.iw) return;
    if (this.fitted) {
      const s = this.fit, x = (w - this.iw * s) / 2, y = (this.vh - this.ih * s) / 2;
      if (first) this.fitNow(); else this.animateTo(s, x, y, 220, true);
    } else { this.clampPan(); this.changed(); }
  }
  setImage(iw, ih, refit = true) {
    const changed = iw !== this.iw || ih !== this.ih;
    this.iw = iw; this.ih = ih; this.computeFit();
    if (refit || changed) this.fitNow();
  }
  computeFit() {
    if (!this.iw) return;
    this.fit = Math.min((this.w - this.pad * 2) / this.iw, (this.vh - this.pad * 2) / this.ih);
  }
  get minS() { return this.fit * 0.6; }
  get maxS() { return Math.max(this.fit * 20, 6); }
  fitNow() {
    if (!this.iw) return;
    this.stop();
    this.s = this.fit; this.x = (this.w - this.iw * this.s) / 2; this.y = (this.vh - this.ih * this.s) / 2;
    this.fitted = true;
    this.changed();
  }
  changed() { if (this.onChange) this.onChange(); }
  toImage(cx, cy) { return { x: (cx - this.x) / this.s, y: (cy - this.y) / this.s }; }
  toScreen(ix, iy) { return { x: ix * this.s + this.x, y: iy * this.s + this.y }; }
  zoomAt(cx, cy, s) {
    s = clamp(s, this.minS, this.maxS);
    const ix = (cx - this.x) / this.s, iy = (cy - this.y) / this.s;
    this.s = s; this.x = cx - ix * s; this.y = cy - iy * s;
  }
  clampPan() {
    const sw = this.iw * this.s, sh = this.ih * this.s;
    const mx = this.w * 0.35, my = this.h * 0.35;
    if (sw <= this.w) this.x = clamp(this.x, Math.min(0, (this.w - sw) / 2) - mx * 0.3, Math.max(this.w - sw, (this.w - sw) / 2) + mx * 0.3);
    else this.x = clamp(this.x, this.w - sw - mx, mx);
    const H = this.vh;
    if (sh <= H) this.y = clamp(this.y, Math.min(0, (H - sh) / 2) - my * 0.3, Math.max(H - sh, (H - sh) / 2) + my * 0.3);
    else this.y = clamp(this.y, H - sh - my, my);
  }
  /** Device-pixel transform for shaders. */
  device() { return [this.s * this.dpr, this.x * this.dpr, this.y * this.dpr]; }
  stop() { if (this._anim) { this._anim(); this._anim = null; } }
  animateTo(s, x, y, dur = 260, keepFitted = false) {
    this.stop();
    this.fitted = keepFitted || Math.abs(s - this.fit) < 1e-6;
    const s0 = this.s, x0 = this.x, y0 = this.y;
    this._anim = animate(dur, t => { this.s = s0 + (s - s0) * t; this.x = x0 + (x - x0) * t; this.y = y0 + (y - y0) * t; this.changed(); }, () => { this._anim = null; this.changed(); });
  }
  /** Double-tap quick zoom: toggle between fit and a close-up around (cx, cy). */
  quickZoom(cx, cy) {
    if (this.s > this.fit * 1.35) {
      const s = this.fit; this.animateTo(s, (this.w - this.iw * s) / 2, (this.vh - this.ih * s) / 2);
    } else {
      const s = clamp(Math.max(this.fit * 3, 1), this.minS, this.maxS);
      const ix = (cx - this.x) / this.s, iy = (cy - this.y) / this.s;
      let x = cx - ix * s, y = cy - iy * s;
      // keep the tapped point under the finger but bias toward centre a little
      x += (this.w / 2 - cx) * 0.35; y += (this.vh / 2 - cy) * 0.35;
      this.animateTo(s, x, y);
    }
  }
}

/**
 * Gesture router.
 * handler: {
 *   wantsOneFinger(p, e) -> bool   // true: one-finger input goes to the tool (down/move/up)
 *   down(p,e) move(p,e) up(p,e,info) cancel()
 *   pinchStart(info)->bool pinchMove(info) pinchEnd()   // optional tool-handled pinch
 *   longPress(p) tap(p) doubleTap(p)
 * }
 * Points are { x, y } in stage CSS px plus `img` coordinates.
 */
export class Gestures {
  constructor(el, view, handler) {
    this.el = el; this.view = view; this.h = handler;
    this.ptrs = new Map();
    this.mode = null; this.start = null; this.lastTap = null; this.lpTimer = 0; this.pinch = null;
    this.enabled = true;
    el.addEventListener('pointerdown', e => this.down(e), { passive: false });
    el.addEventListener('pointermove', e => this.move(e), { passive: false });
    el.addEventListener('pointerup', e => this.up(e));
    el.addEventListener('pointercancel', e => this.up(e, true));
    el.addEventListener('lostpointercapture', e => { if (this.ptrs.has(e.pointerId)) this.up(e, true); });
    el.addEventListener('wheel', e => this.wheel(e), { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  local(e) {
    const r = this.el.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    return { x, y, img: this.view.toImage(x, y), t: performance.now(), pressure: e.pressure, type: e.pointerType };
  }
  down(e) {
    if (!this.enabled) return;
    e.preventDefault();
    try { this.el.setPointerCapture(e.pointerId); } catch (_) {}
    const p = this.local(e);
    this.ptrs.set(e.pointerId, p);
    this.view.stop();
    if (this.ptrs.size === 1) {
      this.start = p; this.moved = false;
      clearTimeout(this.lpTimer);
      this.lpTimer = setTimeout(() => { if (this.mode && !this.moved && this.ptrs.size === 1 && this.h.longPress) { if (this.h.longPress(this.start)) { if (this.mode === 'tool') this.h.cancel && this.h.cancel(); this.mode = 'held'; } } }, 480);
      const wantsTool = e.button === 0 && !(e.pointerType === 'mouse' && (e.altKey || e.button === 1)) && this.h.wantsOneFinger && this.h.wantsOneFinger(p, e);
      if (wantsTool) { this.mode = 'tool'; this.h.down(p, e); }
      else { this.mode = 'pan'; this.pan = { x: p.x, y: p.y, vx: this.view.x, vy: this.view.y }; }
    } else if (this.ptrs.size === 2) {
      clearTimeout(this.lpTimer);
      if (this.mode === 'tool' && this.h.cancel) this.h.cancel();
      this.beginPinch();
    }
  }
  beginPinch() {
    const [a, b] = [...this.ptrs.values()];
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const info = { mid: m, midImg: this.view.toImage(m.x, m.y), d: dist(a.x, a.y, b.x, b.y) || 1, ang: Math.atan2(b.y - a.y, b.x - a.x), scale: 1, rot: 0 };
    this.pinch = { ...info, s: this.view.s, vx: this.view.x, vy: this.view.y, ix: (m.x - this.view.x) / this.view.s, iy: (m.y - this.view.y) / this.view.s };
    this.mode = (this.h.pinchStart && this.h.pinchStart(info)) ? 'toolpinch' : 'pinch';
  }
  move(e) {
    const prev = this.ptrs.get(e.pointerId);
    if (!prev) { if (this.h.hover && e.pointerType === 'mouse') this.h.hover(this.local(e)); return; }
    e.preventDefault();
    const p = this.local(e);
    this.ptrs.set(e.pointerId, p);
    if (this.start && dist(p.x, p.y, this.start.x, this.start.y) > 8) { this.moved = true; clearTimeout(this.lpTimer); }
    if ((this.mode === 'pinch' || this.mode === 'toolpinch') && this.ptrs.size >= 2) {
      const [a, b] = [...this.ptrs.values()];
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const d = dist(a.x, a.y, b.x, b.y) || 1, ang = Math.atan2(b.y - a.y, b.x - a.x);
      const scale = d / this.pinch.d, rot = ang - this.pinch.ang;
      if (this.mode === 'toolpinch') { this.h.pinchMove({ mid: m, midImg: this.view.toImage(m.x, m.y), scale, rot, d }); return; }
      const v = this.view;
      v.fitted = false;
      v.s = clamp(this.pinch.s * scale, v.minS, v.maxS);
      v.x = m.x - this.pinch.ix * v.s; v.y = m.y - this.pinch.iy * v.s;
      v.changed();
    } else if (this.mode === 'tool') {
      const co = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      if (co && co.length > 1) for (const ce of co) this.h.move(this.local(ce), e);
      else this.h.move(p, e);
    }
    else if (this.mode === 'pan') {
      const v = this.view; if (Math.abs(p.x - this.pan.x) + Math.abs(p.y - this.pan.y) > 2) v.fitted = false; v.x = this.pan.vx + p.x - this.pan.x; v.y = this.pan.vy + p.y - this.pan.y; v.changed();
    }
  }
  up(e, cancelled) {
    if (!this.ptrs.has(e.pointerId)) return;
    const p = this.ptrs.get(e.pointerId);
    this.ptrs.delete(e.pointerId);
    clearTimeout(this.lpTimer);
    const mode = this.mode;
    if (mode === 'tool') {
      const isTap = !this.moved && p.t - this.start.t < 350;
      if (cancelled) this.h.cancel && this.h.cancel(); else this.h.up(p, e, { tap: isTap });
      this.mode = null;
      if (isTap && !cancelled) this.tapped(p);
    } else if (mode === 'pinch' || mode === 'toolpinch') {
      if (mode === 'toolpinch' && this.h.pinchEnd) this.h.pinchEnd();
      if (this.ptrs.size === 1) { // continue as pan with the remaining finger
        const r = [...this.ptrs.values()][0];
        this.mode = 'pan'; this.pan = { x: r.x, y: r.y, vx: this.view.x, vy: this.view.y }; this.moved = true;
      } else this.mode = null;
      if (mode === 'pinch') { this.view.clampPan(); this.view.changed(); }
    } else if (mode === 'pan') {
      if (!this.ptrs.size) {
        const isTap = !this.moved && this.start && p.t - this.start.t < 350;
        this.mode = null;
        if (isTap && !cancelled) { if (this.h.tap) this.h.tap(p); this.tapped(p); }
        this.view.clampPan(); this.view.changed();
      }
    } else if (mode === 'held') { if (!this.ptrs.size) this.mode = null; }
    if (!this.ptrs.size) this.mode = null;
  }
  tapped(p) {
    const now = p.t;
    if (this.lastTap && now - this.lastTap.t < 320 && dist(p.x, p.y, this.lastTap.x, this.lastTap.y) < 40) {
      this.lastTap = null;
      if (this.h.doubleTap) this.h.doubleTap(p);
    } else this.lastTap = p;
  }
  wheel(e) {
    if (!this.enabled || !this.view.iw) return;
    e.preventDefault();
    const r = this.el.getBoundingClientRect();
    const k = e.ctrlKey ? 0.012 : 0.0022;
    this.view.stop();
    this.view.fitted = false;
    this.view.zoomAt(e.clientX - r.left, e.clientY - r.top, this.view.s * Math.exp(-e.deltaY * k));
    this.view.changed();
  }
  get busy() { return this.ptrs.size > 0; }
}
