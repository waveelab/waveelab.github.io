// Facewavee — application controller.
import { GLW } from './core/gl.js';
import { Effects } from './core/effects.js';
import { Doc } from './core/document.js';
import { View, Gestures } from './core/view.js';
import { IO } from './core/io.js';
import { IMAGE_COMPOSE, DISC } from './core/shaders.js';
import { store, nextFrame, wait, clamp, isIOS } from './core/util.js';
import { UI } from './ui/ui.js';
import { Overlay } from './ui/overlay.js';
import { SmoothTool, WhitenTool, DetailsTool, TonesTool } from './tools/retouch.js';
import { ReshapeTool } from './tools/reshape.js';
import { PatchTool, RedEyeTool } from './tools/patch.js';
import { FiltersTool } from './tools/filters.js';
import { FramesTool, CropTool } from './tools/layout.js';

// bottom toolbar order
const TOOLS = [ReshapeTool, SmoothTool, DetailsTool, PatchTool, WhitenTool, TonesTool, RedEyeTool, FiltersTool, FramesTool, CropTool];
const PREFS_VERSION = 4;

const LOUPE_R = 62;

class App {
  constructor() {
    // iOS home-screen apps (standalone + black-translucent status bar) report a viewport that is
    // shorter than the screen by the status-bar height while the page starts at the very top,
    // which leaves an empty band under the toolbar. Use the real screen height there.
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const fitApp = () => {
      let h = window.innerHeight;
      if (standalone && isIOS) {
        const portrait = window.matchMedia('(orientation: portrait)').matches;
        const screenH = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
        if (screenH > h && screenH - h < 120) h = screenH;
      }
      document.documentElement.style.setProperty('--app-h', h + 'px');
      document.documentElement.classList.toggle('standalone', standalone);
    };
    fitApp(); window.addEventListener('resize', fitApp); window.addEventListener('orientationchange', () => setTimeout(fitApp, 300));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', fitApp);
    // new defaults (e.g. Reshape strength 20%, Patch softness 80%) replace values saved by older versions
    const ver = store.get('ver', 0);
    if (ver === 3) store.del('tool.smooth.strength');   // Smooth default is now 30 %
    if (ver < 3) {
      store.keys().filter(k => /^(tool|help|tip)\./.test(k) || k === 'tips' || k === 'advOpen').forEach(k => store.del(k));
    }
    store.set('ver', PREFS_VERSION);
    this.loop = this.loop.bind(this);
    this._last = performance.now();
    this.stage = document.getElementById('stage');
    this.cv = document.getElementById('gl');
    this.ov = document.getElementById('ov');
    try { this.glw = new GLW(this.cv); }
    catch (err) { this.fatal(err.message); throw err; }
    this.fx = new Effects(this.glw);
    this.doc = new Doc(this.glw);
    this.view = new View();
    this.overlay = new Overlay(this.ov, this.view);
    this.ui = new UI(this);
    this.io = new IO(this);
    this.tool = null; this.comparing = false; this.loupe = null; this.preview = null;
    this.view.onChange = () => this.requestRender();
    this.gestures = new Gestures(this.stage, this.view, this.gestureHandler());
    this.ui.buildToolbar(TOOLS);
    this.ui.showHome(); this.ui.setLoaded(false);
    this.doc.on('change', () => this.ui.refreshHistory());
    this.imgProg = this.glw.viewProgram('image', IMAGE_COMPOSE);
    new ResizeObserver(() => this.layout()).observe(this.stage);
    // the dock floats over the stage: only the photo's free area changes, never the canvas size
    this.dock = document.getElementById('dock');
    new ResizeObserver(() => this.syncDock()).observe(this.dock);
    window.addEventListener('orientationchange', () => setTimeout(() => this.layout(), 250));
    this.cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.glw.lost = true; this.ui.toast('Graphics were reset by the system — restoring…'); });
    this.cv.addEventListener('webglcontextrestored', () => this.restoreContext());
    this.blockSystemGestures();
    window.addEventListener('beforeunload', e => { if (this.doc.canUndo) { e.preventDefault(); e.returnValue = ''; } });
    this.layout();
  }
  /** Stop iOS from showing its text-selection magnifier / callout during fast, repeated touches. */
  blockSystemGestures() {
    const isCtl = t => t && t.closest && t.closest('button, a, input, select, label, .save-img');
    // On the photo: cancel the native touch handling (pointer events still drive the app)
    const stop = e => { if (!isCtl(e.target)) e.preventDefault(); };
    ['touchstart', 'touchmove', 'touchend'].forEach(n => this.stage.addEventListener(n, stop, { passive: false }));
    // Everywhere: no selections, no long-press menus, no pinch-zoom of the page
    const allowSel = t => t && t.closest && t.closest('.save-img');
    document.addEventListener('selectstart', e => { if (!allowSel(e.target)) e.preventDefault(); });
    document.addEventListener('selectionchange', () => { const s = window.getSelection && window.getSelection(); if (s && s.rangeCount && !allowSel(s.anchorNode && s.anchorNode.parentElement)) s.removeAllRanges(); });
    document.addEventListener('contextmenu', e => { if (!allowSel(e.target)) e.preventDefault(); });
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(n => document.addEventListener(n, e => e.preventDefault(), { passive: false }));
    // multi-finger touches on UI bars (e.g. tapping fast with two fingers) must not trigger page zoom / loupe
    document.addEventListener('touchstart', e => { if (e.touches.length > 1 && !this.stage.contains(e.target)) e.preventDefault(); }, { passive: false });
    // rapid double taps on buttons: suppress iOS double-tap-zoom / selection without blocking the click
    let lastEnd = 0;
    document.addEventListener('touchend', e => {
      const now = e.timeStamp;
      if (now - lastEnd < 350 && !this.stage.contains(e.target) && !allowSel(e.target) && !(e.target.closest && e.target.closest('input'))) { e.preventDefault(); const b = e.target.closest && e.target.closest('button'); if (b && !b.disabled) b.click(); }
      lastEnd = now;
    }, { passive: false });
  }
  fatal(msg) {
    document.body.classList.add('fatal');
    const w = document.getElementById('welcome');
    if (w) w.innerHTML = `<div class="fatal-msg"><b>Facewavee can't start</b><p>${msg}. Please use an up-to-date Safari or Chrome with hardware acceleration.</p></div>`;
  }

  /* ---------------- layout & rendering ---------------- */
  layout() {
    const r = this.stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);   // 2x is visually lossless for a downscaled photo and ~45% less GPU work than 3x
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    const resized = this.cv.width !== W || this.cv.height !== H;
    if (resized) { this.cv.width = W; this.cv.height = H; }
    this.overlay.resize(r.width, r.height, dpr);
    this.view.setStage(r.width, r.height, dpr);
    // resizing a canvas clears it: draw again right now (before the browser paints) so nothing flashes
    if (resized) this.render();
    this.syncDock();
    this.requestRender();
  }
  syncDock() {
    const st = this.stage.getBoundingClientRect(), d = this.dock.getBoundingClientRect();
    const inset = Math.max(0, st.bottom - d.top);
    // tallest tool panel (Filters / Frames ≈ 280px) + the dock's bottom padding
    if (!this.view.reserve) this.view.reserve = 300 + (parseFloat(getComputedStyle(this.dock).paddingBottom) || 0);
    document.documentElement.style.setProperty('--dock-h', inset + 'px');
    this.view.setInset(inset);
  }
  requestRender(continuous) {
    if (continuous) this.continuous = true;
    if (!this._raf) this._raf = requestAnimationFrame(this.loop);
  }
  animateFor(ms) { this.animUntil = performance.now() + ms; this.requestRender(); }
  loop(now) {
    this._raf = 0;
    const dt = Math.min(0.1, (now - this._last) / 1000); this._last = now;
    let again = false;
    if (this.tool && this.gestures.busy && this.tool.tick(dt)) again = true;
    if (this.tool && this.tool.painting) again = true;
    if (this.tool && this.tool.active) again = true;
    if (this.animUntil && now < this.animUntil) again = true;
    if (this.preview && now - this.preview.t < 900) again = true;
    const moving = this.gestures.busy || !!this.view._anim;
    this.fast = moving;
    this.render();
    // the frame after motion stops is requested by the gesture/animation end, and drawn at full quality
    if (again) this._raf = requestAnimationFrame(this.loop); else this.continuous = false;
  }
  progPair(key, fs) { return { view: this.glw.viewProgram(key, fs), pass: this.glw.passProgram(key, fs) }; }

  /** Draw a compose program onto the screen with the given device-space view. */
  drawComposite(prog, uniforms, dims, v, clip) {
    const g = this.glw, gl = g.gl;
    g.bindTarget(null);
    const ss = (v[0] < 0.92 && !this.fast) ? [0.25 / v[0] / dims[0], 0.25 / v[0] / dims[1]] : [0, 0];
    prog.use().set({ ...uniforms, u_img: dims, u_view: v, u_screen: [this.cv.width, this.cv.height], u_clip: clip || [0, 0, 0, 0], u_ss: ss });
    g.bindQuad();
    gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
  drawImage(tex, v, clip, dims) { this.drawComposite(this.imgProg, { u_base: tex }, dims || [tex.w, tex.h], v, clip); }

  render() {
    const g = this.glw, gl = g.gl;
    if (g.lost) return;
    g.bindTarget(null);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    this.overlay.clear();
    if (!this.doc.loaded) return;
    const v = this.view.device();
    if (this.comparing) this.drawCompare(v);
    else if (this.tool) this.tool.render(v, null);
    else this.drawImage(this.doc.tex, v);

    if (!this.comparing && this.tool) { this.overlay.tv = null; this.tool.overlay(this.overlay); }
    if (this.loupe && this.tool && this.tool.usesLoupe && !this.comparing) this.drawLoupe();
    if (this.preview) {
      const age = performance.now() - this.preview.t;
      if (age < 900) { this.overlay.g.save(); this.overlay.g.globalAlpha = Math.min(1, (900 - age) / 300); this.overlay.preview(this.view.w / 2, this.view.h / 2, this.preview.r); this.overlay.g.restore(); }
      else this.preview = null;
    }
  }
  drawCompare(v) {
    const before = this.tool ? (this.tool.base || this.tool.wb || this.doc.tex) : this.doc.orig;
    const [w, h] = this.tool ? this.tool.dims() : [this.doc.w, this.doc.h];
    if (before.w === w && before.h === h) { this.drawImage(before, v); return; }
    // different size (e.g. after a crop): letterbox the original inside the current frame
    const k = Math.min(w / before.w, h / before.h);
    const s = v[0] * k, x = v[1] + (w - before.w * k) / 2 * v[0], y = v[2] + (h - before.h * k) / 2 * v[0];
    this.drawImage(before, [s, x, y]);
  }
  /** Magnifier shown in a top corner while painting, so the finger doesn't hide the brush. */
  drawLoupe() {
    const L = this.loupe, V = this.view, dpr = V.dpr, gl = this.glw.gl;
    const r = LOUPE_R, m = 14;
    let cx = m + r, cy = m + r;
    if (L.x < cx + r + 30 && L.y < cy + r + 30) cx = V.w - m - r;
    const mag = clamp(V.s * 2.2, V.s, Math.max(V.s, 6));
    const tv = { s: mag, x: cx - L.img.x * mag, y: cy - L.img.y * mag };
    const dv = [tv.s * dpr, tv.x * dpr, tv.y * dpr];
    const clip = [cx * dpr, (V.h - cy) * dpr, r * dpr, 0];
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(Math.floor((cx - r) * dpr), Math.floor((V.h - cy - r) * dpr), Math.ceil(r * 2 * dpr), Math.ceil(r * 2 * dpr));
    this.glw.pass(this.glw.passProgram('disc', DISC), null, { u_clip: clip, u_color: [0.05, 0.05, 0.05, 1] });
    gl.enable(gl.SCISSOR_TEST);
    this.tool.render(dv, clip);
    gl.disable(gl.SCISSOR_TEST);
    const o = this.overlay, g = o.g;
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
    o.tv = tv; this.tool.overlay(o); o.tv = null;
    g.restore();
    o.loupeFrame(cx, cy, r);
  }
  loupeAt(p) { this.loupe = { x: p.x, y: p.y, img: p.img }; }
  loupeOff() { this.loupe = null; this.requestRender(); }
  showBrushPreview(r) { this.preview = { r, t: performance.now() }; this.requestRender(); }
  setComparing(on) {
    if (!this.doc.loaded) return;
    this.comparing = on;
    this.ui.el.cmp.classList.toggle('on', on);
    if (on) this.ui.hud(this.tool ? 'Before' : 'Original', 100000); else this.ui.el.hud.classList.remove('on');
    this.requestRender();
  }

  /* ---------------- gestures ---------------- */
  gestureHandler() {
    const app = this;
    return {
      wantsOneFinger: (p, e) => !!app.tool && !app.comparing && app.tool.wantsOneFinger(p, e),
      down: (p, e) => app.tool && app.tool.down(p, e),
      move: (p, e) => app.tool && app.tool.move(p, e),
      up: (p, e, info) => { if (app.tool) { app.tool.up(p, info); app.ui.refreshHistory(); } },
      cancel: () => app.tool && app.tool.cancel(),
      tap: p => { if (app.tool) { app.tool.tap(p); app.ui.refreshHistory(); } },
      longPress: p => !!app.tool && app.tool.longPress(p),
      doubleTap: p => {
        if (app.tool && app.tool.doubleTap(p) === false) return;
        if (app.tool && ['patch', 'redeye'].includes(app.tool.constructor.id)) return;
        app.view.quickZoom(p.x, p.y); app.ui.refreshHistory();
      },
      pinchStart: info => !!app.tool && app.tool.pinchStart(info),
      pinchMove: info => app.tool && app.tool.pinchMove(info),
      pinchEnd: () => app.tool && app.tool.pinchEnd(),
      hover: p => app.tool && app.tool.hover(p),
    };
  }

  /* ---------------- document ---------------- */
  loadCanvas(canvas, name) {
    if (this.tool) { this.tool.dispose(); this.tool = null; this.ui.showHome(); }
    this.doc.load(canvas, name);
    this.view.setImage(this.doc.w, this.doc.h, true);
    this.ui.setLoaded(true);
    this.requestRender();
  }
  closePhoto() { if (this.tool) this.closeTool(false); this.doc.close(); this.ui.setLoaded(false); this.requestRender(); }
  reloadOriginal() { this.doc.reloadOriginal(); this.view.setImage(this.doc.w, this.doc.h, true); this.requestRender(); }
  undo() {
    if (this.tool) { this.tool.undo(); }
    else if (this.doc.undo()) { this.view.setImage(this.doc.w, this.doc.h, false); this.ui.toast('Undo ' + (this.doc.hist[this.doc.idx + 1].label || ''), 1200); }
    this.ui.refreshHistory(); this.requestRender();
  }
  redo() {
    if (this.tool) { this.tool.redo(); }
    else if (this.doc.redo()) { this.view.setImage(this.doc.w, this.doc.h, false); this.ui.toast('Redo ' + (this.doc.hist[this.doc.idx].label || ''), 1200); }
    this.ui.refreshHistory(); this.requestRender();
  }
  async share() {
    if (!this.doc.loaded) return;
    await this.withBusy('Exporting', () => this.io.exportDoc());
  }
  async shareCanvas(canvas, name) { await this.withBusy('Exporting', () => this.io.exportCanvas(canvas, name)); }

  /* ---------------- tools ---------------- */
  async openTool(id) {
    if (!this.doc.loaded) { this.io.pick(); return; }
    if (this.tool || this.opening) return;
    const T = TOOLS.find(t => t.id === id); if (!T) return;
    this.opening = true;
    try {
      await this.withBusy('Preparing', async () => {
        const t = new T(this);
        await t.enter();
        this.tool = t;
      });
      const [w, h] = this.tool.dims();
      this.view.setImage(w, h, false);
      this.render();
      this.ui.showTool(this.tool);
      this.requestRender();
    } catch (err) {
      console.error(err);
      if (this.tool) { try { this.tool.dispose(); } catch (_) {} this.tool = null; }
      this.ui.toast('Could not open ' + T.title + ': ' + err.message, 4000);
    } finally { this.opening = false; }
  }
  async closeTool(apply) {
    const t = this.tool; if (!t || this.closing) return;
    this.closing = true;
    try {
      if (apply) {
        await this.withBusy('Applying', async () => {
          const out = await t.apply();
          if (out) this.doc.commit(out, t.title);
        });
      }
    } catch (err) { console.error(err); this.ui.toast('Could not apply: ' + err.message, 4000); }
    try { t.dispose(); } catch (err) { console.error(err); }
    this.tool = null; this.loupe = null; this.comparing = false;
    this.view.setImage(this.doc.w, this.doc.h, false);
    this.render();
    this.ui.showHome();
    this.requestRender();
    this.closing = false;
  }

  /* ---------------- helpers ---------------- */
  async withBusy(text, fn) {
    if (text) this.ui.busy(true, text);
    await nextFrame(); await wait(16);
    try { return await fn(); }
    finally { if (text) this.ui.busy(false); this.requestRender(); }
  }
  confirm(...a) { return this.ui.confirm(...a); }
  toast(m, ms) { this.ui.toast(m, ms); }
  hud(html) { this.ui.hud(html); }
  restoreContext() {
    this.glw.reset();
    if (this.tool) { this.tool = null; this.ui.showHome(); }
    this.imgProg = this.glw.viewProgram('image', IMAGE_COMPOSE);
    this.doc.rebuildGPU();
    this.glw.lost = false;
    this.ui.toast('Restored. Any unapplied tool changes were discarded.');
    this.requestRender();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  try { window.app = new App(); } catch (err) { console.error(err); }
  // offline / installable PWA (GitHub Pages is https; localhost works for testing)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    let reloaded = false;
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      if (window.app && window.app.doc.canUndo) return;      // never throw away edits
      reloaded = true; location.reload();
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
      reg.update().catch(() => {});
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing; if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller && window.app) window.app.toast('Update ready — it applies the next time you open the app', 3500);
        });
      });
    }).catch(() => {});
  }
});
