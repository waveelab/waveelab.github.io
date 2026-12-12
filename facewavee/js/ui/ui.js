// Facewavee — DOM user interface (mobile-first): toolbar, tool panel, sheets, dialogs.
//
// Tool panel layout (fixed while a tool is open, so the photo never jumps):
//   #strip    tool content: categories, thumbnails, swatches, parameter chips, hints
//   #dial     ONE slider for the selected setting (size / strength / amount / parameter)
//   #actions  small secondary buttons (rotate, flip, fill, mask view …)
//   #actionbar  [✕]  [modes]  [✓]
import { h, $, store, isIOS } from '../core/util.js';
import { icon } from './icons.js';

const VERSION = '2.2.0';

export class UI {
  constructor(app) {
    this.app = app;
    this.el = {
      brand: $('#brand'), title: $('#tooltitle'),
      undo: $('#bUndo'), redo: $('#bRedo'), cmp: $('#bCompare'), share: $('#bShare'), menu: $('#bMenu'),
      toolbar: $('#toolbar'), toolui: $('#toolui'), strip: $('#strip'), dial: $('#dial'), actions: $('#actions'), modes: $('#modes'),
      cancel: $('#tCancel'), apply: $('#tApply'),
      toast: $('#toast'), hud: $('#hud'), busy: $('#busy'), busyTxt: $('#busyTxt'), welcome: $('#welcome'), layer: $('#layer'),
    };
    this.thumbCache = new Map();
    this.thumbJobs = new Map();
    this.scrolls = new Map();
    this.dialSpec = null;
    this.installEvt = null;
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.installEvt = e; });
    this.wire();
  }

  /* ------------------------------------------------------------ */
  wire() {
    const e = this.el, a = this.app;
    e.menu.innerHTML = icon('menu'); e.undo.innerHTML = icon('undo'); e.redo.innerHTML = icon('redo');
    e.cmp.innerHTML = icon('compare'); e.share.innerHTML = icon('share');
    e.cancel.innerHTML = icon('close'); e.apply.innerHTML = icon('check');
    e.menu.onclick = () => this.menuSheet();
    e.undo.onclick = () => a.undo(); e.redo.onclick = () => a.redo();
    e.share.onclick = () => a.share();
    e.cancel.onclick = () => a.closeTool(false);
    e.apply.onclick = () => a.closeTool(true);
    // press-and-hold compare (pointer capture keeps it working if the finger slides)
    e.cmp.addEventListener('pointerdown', ev => { ev.preventDefault(); try { e.cmp.setPointerCapture(ev.pointerId); } catch (_) {} a.setComparing(true); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => e.cmp.addEventListener(n, () => a.setComparing(false)));
    e.cmp.addEventListener('contextmenu', ev => ev.preventDefault());
    $('#wOpen').innerHTML = icon('photo') + '<span>Open Photo</span>';
    $('#wOpen').onclick = () => a.io.pick();
    document.addEventListener('keydown', ev => {
      if (ev.target && /input|textarea/i.test(ev.target.tagName) && ev.target.type !== 'range') return;
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); ev.shiftKey ? a.redo() : a.undo(); }
      else if (ev.key === 'Escape') { if (this.closeTop()) return; if (a.tool) a.closeTool(false); }
      else if (ev.key === 'Enter' && a.tool && !this.layerOpen()) a.closeTool(true);
      else if (ev.key === ' ' && !ev.repeat && !this.layerOpen()) { ev.preventDefault(); a.setComparing(true); }
    });
    document.addEventListener('keyup', ev => { if (ev.key === ' ') a.setComparing(false); });
    // stop iOS rubber-banding / double-tap zoom on chrome areas
    document.addEventListener('dblclick', ev => ev.preventDefault(), { passive: false });
  }

  buildToolbar(tools) {
    const bar = this.el.toolbar; bar.innerHTML = '';
    for (const T of tools) {
      const b = h('button', { class: 'tool', 'data-tool': T.id, 'aria-label': T.title, html: icon(T.icon || T.id) + `<span>${T.title}</span>` });
      b.onclick = () => this.app.openTool(T.id);
      bar.append(b);
    }
  }

  /* ------------------------------------------------------------ */
  showHome() {
    const e = this.el;
    document.body.classList.remove('in-tool');
    e.toolui.hidden = true; e.toolbar.hidden = false;
    e.brand.hidden = false; e.title.hidden = true;
    e.share.hidden = false; e.menu.hidden = false;
    this.dialSpec = null; this.dialSig = null;
    this.refreshHistory();
  }
  showTool(tool) {
    const e = this.el;
    document.body.classList.add('in-tool');
    e.title.textContent = tool.title;
    this.thumbCache.clear(); this.scrolls.clear(); this.thumbJobs.clear(); this._thumbsStarted = false;
    this.refreshTool(true);
    e.toolbar.hidden = true; e.toolui.hidden = false;
    e.brand.hidden = true; e.title.hidden = false;
    e.share.hidden = true; e.menu.hidden = true;
    this.refreshHistory();
  }
  setLoaded(loaded) {
    this.el.welcome.hidden = loaded;
    document.body.classList.toggle('loaded', loaded);
    this.el.toolbar.classList.toggle('disabled', !loaded);
    this.refreshHistory();
  }
  refreshHistory() {
    const a = this.app, t = a.tool, e = this.el;
    e.undo.disabled = t ? !t.canUndo : !a.doc.canUndo;
    e.redo.disabled = t ? !t.canRedo : !a.doc.canRedo;
    e.cmp.disabled = !a.doc.loaded; e.share.disabled = !a.doc.loaded;
  }

  /**
   * Update the tool's controls. The panel is built off-screen and then patched into the live DOM,
   * so choosing a filter / colour / frame only flips the changed classes — no rebuild, no flicker,
   * thumbnails and scroll positions stay exactly where they are.
   */
  refreshTool(first) {
    const t = this.app.tool; if (!t) return;
    const e = this.el;
    const f = { strip: h('div'), actions: h('div'), modes: h('div') };
    this.pendingDial = null;
    t.buildPanel(this.panelBuilder(f));
    if (first) {
      e.strip.replaceChildren(...f.strip.childNodes); e.actions.replaceChildren(...f.actions.childNodes); e.modes.replaceChildren(...f.modes.childNodes);
      this.dialSig = null;
      e.toolui.classList.add('enter'); clearTimeout(this._enterT); this._enterT = setTimeout(() => e.toolui.classList.remove('enter'), 400);
    } else { morph(e.strip, f.strip); morph(e.actions, f.actions); morph(e.modes, f.modes); }
    e.modes.classList.toggle('many', e.modes.childElementCount > 3);
    this.dialSpec = this.pendingDial;
    this.renderDial();
    e.strip.hidden = !e.strip.childElementCount;
    e.actions.hidden = !e.actions.childElementCount;
    e.strip.querySelectorAll('[data-sk]').forEach(r => this.centerOn(r));
    this.flushThumbs();
    // keep the panel height steady inside a tool (no photo jump when switching tabs)
    const H = e.toolui.getBoundingClientRect().height;
    if (first) this.panelMin = 0;
    this.panelMin = Math.max(this.panelMin || 0, H);
    e.toolui.style.minHeight = this.panelMin ? this.panelMin + 'px' : '';
  }

  panelBuilder(f) {
    const ui = this;
    let rowN = 0;
    const scrollRow = (cls) => h('div', { class: cls + ' hscroll', 'data-sk': cls + (rowN++), 'data-k': cls + (rowN) });
    return {
      tabs(list, cur, cb) {
        const row = scrollRow('cats');
        list.forEach(t => {
          if (t.sep) row.append(h('i', { class: 'sep' }));
          row.append(h('button', { class: 'cat' + (t.id === cur ? ' on' : '') + (t.mark ? ' mark' : ''), 'data-k': 'c' + t.id, onclick: () => cb(t.id) }, t.label));
        });
        f.strip.append(row);
      },
      items(list, cur, cb, o = {}) {
        const row = scrollRow('items'); row.dataset.k = 'items:' + (o.cacheKey || '');
        list.forEach(it => {
          const key = (o.cacheKey || '') + ':' + it.id;
          const img = h('div', { class: 'th', 'data-key': key });
          const b = h('button', { class: 'item' + (it.id === cur ? ' on' : ''), 'data-k': key, onclick: () => cb(it.id) }, img, h('span', {}, it.name));
          if (ui.thumbCache.has(key)) img.style.backgroundImage = `url(${ui.thumbCache.get(key)})`;
          else if (it.thumb) ui.thumbJobs.set(key, it.thumb);
          row.append(b);
        });
        f.strip.append(row);
      },
      swatches(list, cur, cb) {
        const row = scrollRow('swatches');
        list.forEach(s => row.append(h('button', { class: 'swatch' + (s.id === cur ? ' on' : ''), 'data-k': 's' + s.id, title: s.name, 'aria-label': s.name, style: { background: s.hex }, onclick: () => cb(s) })));
        f.strip.append(row);
      },
      chips(list, cur, cb, o = {}) {
        const row = scrollRow(o.params ? 'chips params' : 'chips'); row.dataset.k += ':' + list.map(c => c.id).join('|');
        list.forEach(c => row.append(h('button', { class: 'chip' + (c.id === cur ? ' on' : '') + (c.mark ? ' mark' : ''), 'data-id': c.id, 'data-k': 'p' + c.id, onclick: () => cb(c.id) }, c.label)));
        f.strip.append(row);
      },
      note(text) { f.strip.append(h('p', { class: 'note' }, text)); },
      dial(targets, sel, onSel) { ui.pendingDial = { targets, sel: targets.find(t => t.id === sel) ? sel : targets[0].id, onSel }; },
      action(label, ic, cb, o = {}) {
        f.actions.append(h('button', { class: 'act' + (o.on ? ' on' : ''), 'data-k': 'a' + label, 'aria-pressed': o.on ? 'true' : null, onclick: cb, html: icon(ic) + `<span>${label}</span>` }));
      },
      modes(list, cur, cb) {
        list.forEach(m => f.modes.append(h('button', { class: 'mode' + (m.id === cur ? ' on' : ''), 'data-k': 'm' + m.id, 'aria-pressed': m.id === cur ? 'true' : 'false', onclick: () => { if (m.id !== cur) cb(m.id); }, html: icon(m.icon) + `<span>${m.label}</span>` })));
      },
    };
  }

  /** Scroll a horizontal row so the selected element is visible (first build only). */
  centerOn(row) {
    if (row._centered) return; row._centered = true;
    requestAnimationFrame(() => {
      const on = row.querySelector('.on'); if (!on) return;
      const l = on.offsetLeft - row.offsetLeft, w = on.offsetWidth;
      if (l + w > row.clientWidth - 12) row.scrollLeft = l - row.clientWidth / 2 + w / 2;
    });
  }
  /** Thumbnails render in idle slices so the panel appears instantly. */
  flushThumbs() {
    if (!this.thumbJobs.size || this._thumbRun) return;
    this._thumbRun = true;
    const tool = this.app.tool;
    const step = () => {
      if (this.app.tool !== tool) { this.thumbJobs.clear(); this._thumbRun = false; return; }
      if (this.app.gestures.busy || this.app.view._anim) { setTimeout(step, 120); return; }   // never compete with motion
      const t0 = performance.now();
      for (const [key, fn] of this.thumbJobs) {
        if (performance.now() - t0 > 8) break;
        this.thumbJobs.delete(key);
        const el = this.el.strip.querySelector(`.th[data-key="${CSS.escape(key)}"]`);
        if (!el || this.thumbCache.has(key)) continue;
        try { const url = fn().toDataURL('image/jpeg', 0.8); this.thumbCache.set(key, url); el.style.backgroundImage = `url(${url})`; } catch (err) { console.warn(err); }
      }
      if (this.thumbJobs.size) setTimeout(step, 16); else this._thumbRun = false;
    };
    setTimeout(step, this._thumbsStarted ? 16 : 320);   // first batch waits for the panel slide-in
    this._thumbsStarted = true;
  }

  /* ---------- the single slider ---------- */
  renderDial() {
    const d = this.el.dial, spec = this.dialSpec;
    if (!spec) { d.hidden = true; d.innerHTML = ''; this.dialSig = null; this.dialTarget = null; return; }
    d.hidden = false;
    const t = spec.targets.find(x => x.id === spec.sel);
    const sig = spec.targets.map(x => x.id + ':' + x.label).join(',') + '|' + spec.sel + '|' + (t.options ? t.options.map(o => o.v).join(',') : t.min + '-' + t.max);
    this.dialTarget = t;
    if (sig === this.dialSig && d.childElementCount) {        // same control: keep the DOM, update value only
      if (t.options) d.querySelectorAll('.dopts button').forEach(b => b.classList.toggle('on', +b.dataset.v === t.get()));
      else { this.dialInput.disabled = !!t.disabled; this.syncDial(); }
      return;
    }
    this.dialSig = sig;
    const parts = [];
    if (spec.targets.length > 1) {
      const seg = h('div', { class: 'dseg' });
      spec.targets.forEach(x => seg.append(h('button', { class: x.id === spec.sel ? 'on' : '', onclick: () => { spec.sel = x.id; if (spec.onSel) spec.onSel(x.id); this.renderDial(); } }, x.label)));
      parts.push(seg);
    } else parts.push(h('span', { class: 'dlabel' }, t.label));
    if (t.options) {
      const row = h('div', { class: 'dopts' });
      t.options.forEach(o => row.append(h('button', { class: t.get() === o.v ? 'on' : '', 'data-v': o.v, onclick: () => { const tt = this.dialTarget; tt.set(o.v); row.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === o.v)); } }, o.n)));
      parts.push(row);
      d.replaceChildren(...parts);
      return;
    }
    const fmt = v => { const tt = this.dialTarget; return tt.fmt ? tt.fmt(v) : String(v); };
    const out = h('button', { class: 'dval', title: 'Reset' }, fmt(t.get()));
    const input = h('input', { type: 'range', min: t.min, max: t.max, step: t.step || 1, value: t.get(), disabled: !!t.disabled });
    if (t.center) input.classList.add('center');
    let live = false;
    input.addEventListener('input', () => { const tt = this.dialTarget; if (!live) { live = true; if (tt.start) tt.start(); } const v = +input.value; out.textContent = fmt(v); tt.set(v); });
    const end = () => { const tt = this.dialTarget; if (live) { live = false; if (tt.done) tt.done(); } };
    input.addEventListener('change', end); input.addEventListener('pointerup', end); input.addEventListener('touchend', end);
    out.onclick = () => { const tt = this.dialTarget; if (tt.def === undefined || tt.disabled) return; input.value = tt.def; out.textContent = fmt(tt.def); tt.set(tt.def); };
    parts.push(h('div', { class: 'dtrack' }, input), out);
    d.replaceChildren(...parts);
    this.dialInput = input; this.dialOut = out;
  }
  syncDial() {
    const t = this.dialTarget; if (!t || !this.dialInput || !this.dialInput.isConnected) return;
    const v = t.get(); if (+this.dialInput.value !== v) this.dialInput.value = v; const txt = t.fmt ? t.fmt(v) : String(v); if (this.dialOut.textContent !== txt) this.dialOut.textContent = txt;
  }
  markParam(id, on) { const c = this.el.strip.querySelector(`.params .chip[data-id="${id}"]`); if (c) c.classList.toggle('mark', on); }

  /* ------------------------------------------------------------ */
  toast(msg, ms = 2400) {
    const t = this.el.toast; t.innerHTML = msg; t.classList.add('on');
    clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('on'), ms);
  }
  hud(html, ms = 900) {
    const t = this.el.hud; t.innerHTML = html; t.classList.add('on');
    clearTimeout(this._ht); this._ht = setTimeout(() => t.classList.remove('on'), ms);
  }
  /** Non-dimming activity indicator: input is blocked at once, the pill appears only if work takes a while. */
  busy(on, text) {
    clearTimeout(this._bt);
    const b = this.el.busy;
    if (on) { this.el.busyTxt.textContent = text || 'Working'; b.classList.add('block'); this._bt = setTimeout(() => b.classList.add('on'), 280); }
    else b.classList.remove('on', 'block');
  }

  /* ---------- modal layer ---------- */
  layerOpen() { return this.el.layer.childElementCount > 0; }
  closeTop() { const last = this.el.layer.lastElementChild; if (!last) return false; last._close ? last._close() : last.remove(); return true; }
  modal(node, { sheet = false, onClose } = {}) {
    const wrap = h('div', { class: 'modal' + (sheet ? ' sheet' : '') }, h('div', { class: 'scrim' }), node);
    const close = () => { wrap.classList.remove('on'); setTimeout(() => wrap.remove(), 240); if (onClose) onClose(); };
    wrap._close = close;
    wrap.querySelector('.scrim').onclick = close;
    this.el.layer.append(wrap);
    requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('on')));
    return close;
  }
  confirm(title, text, okLabel = 'OK', cancelLabel = 'Cancel', danger = false) {
    return new Promise(res => {
      let done = false;
      const fin = v => { if (done) return; done = true; close(); res(v); };
      const card = h('div', { class: 'dialog' },
        h('h3', {}, title), text ? h('p', {}, text) : null,
        h('div', { class: 'row' },
          h('button', { class: 'btn ghost', onclick: () => fin(false) }, cancelLabel),
          h('button', { class: 'btn' + (danger ? ' danger' : ' pri'), onclick: () => fin(true) }, okLabel)));
      const close = this.modal(card, { onClose: () => { if (!done) { done = true; res(false); } } });
    });
  }
  choose(title, text, options) {
    return new Promise(res => {
      let done = false;
      const fin = v => { if (done) return; done = true; close(); res(v); };
      const card = h('div', { class: 'dialog' }, h('h3', {}, title), text ? h('p', {}, text) : null,
        h('div', { class: 'col' }, ...options.map((o, i) => h('button', { class: 'btn' + (i === 0 ? ' pri' : ' ghost'), onclick: () => fin(o.value) }, o.label, o.sub ? h('small', {}, o.sub) : null))));
      const close = this.modal(card, { onClose: () => { if (!done) { done = true; res(null); } } });
    });
  }

  get standalone() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }

  menuSheet() {
    const a = this.app, loaded = a.doc.loaded;
    const item = (ic, label, fn, dis) => h('button', { class: 'mi', disabled: dis, onclick: () => { close(); fn(); }, html: icon(ic) + `<span>${label}</span>` });
    const card = h('div', { class: 'panel-sheet' },
      h('div', { class: 'grab' }),
      h('div', { class: 'brand-lg', html: '<b>FACEWAVEE</b>' }),
      item('photo', 'Open Photo', () => a.io.pick()),
      item('reload', 'Reload Original', async () => { if (await this.confirm('Reload original?', 'All edits will be replaced by the original photo. You can still undo this.', 'Reload')) a.reloadOriginal(); }, !loaded),
      item('trash', 'Close Photo', async () => { if (!a.doc.canUndo || await this.confirm('Close photo?', 'Unsaved changes will be lost.', 'Close Photo', 'Cancel', true)) a.closePhoto(); }, !loaded),
      h('hr'),
      !this.standalone ? item('download', 'Install App', () => this.install()) : null,
      item('pinch', 'Gestures', () => this.gestureGuide()),
      item('gear', 'Settings', () => this.settingsSheet()),
    );
    const close = this.modal(card, { sheet: true });
  }
  async install() {
    if (this.installEvt) { this.installEvt.prompt(); try { await this.installEvt.userChoice; } catch (_) {} this.installEvt = null; return; }
    const items = isIOS
      ? [['share', 'In Safari, tap the Share button'], ['download', 'Choose “Add to Home Screen”'], ['check', 'Open Facewavee from your Home Screen — it runs full-screen and offline']]
      : [['menu', 'Open the browser menu'], ['download', 'Choose “Install app” or “Add to Home screen”'], ['check', 'Launch it from your Home Screen']];
    const card = h('div', { class: 'dialog help' }, h('h3', {}, 'Install Facewavee'), h('ul', {}, ...items.map(([g, t]) => h('li', { html: icon(g) + `<span>${t}</span>` }))), h('button', { class: 'btn pri wide', onclick: () => close() }, 'OK'));
    const close = this.modal(card);
  }

  settingsSheet() {
    const seg = (key, opts, def) => {
      const cur = store.get(key, def);
      const row = h('div', { class: 'seg' });
      opts.forEach(([v, l]) => row.append(h('button', { class: v === cur ? 'on' : '', onclick: ev => { store.set(key, v); [...row.children].forEach(b => b.classList.toggle('on', b === ev.currentTarget)); } }, l)));
      return row;
    };
    const L = this.app.io.limits();
    const card = h('div', { class: 'panel-sheet' },
      h('div', { class: 'grab' }),
      h('h3', {}, 'Settings'),
      h('div', { class: 'set' }, h('label', {}, 'Export quality'), seg('quality', [['high', 'High'], ['normal', 'Normal'], ['compact', 'Compact']], 'high'), h('small', {}, 'High = JPEG 100 · Normal = JPEG 95 · Compact = JPEG 75')),
      h('div', { class: 'set' }, h('label', {}, 'Working size for large photos'), seg('size', [['ask', 'Ask'], ['recommended', 'Recommended'], ['maximum', 'Maximum']], 'ask'), h('small', {}, `Recommended ${L.rec}px · Maximum ${L.max}px on this device`)),
      h('p', { class: 'about' }, `Facewavee ${VERSION} · All editing happens on this device. Photos are never uploaded.`),
    );
    this.modal(card, { sheet: true });
  }
  gestureGuide() {
    const items = [['brush', 'One finger paints or adjusts with the active tool'], ['pinch', 'Two fingers zoom and move the photo'], ['tap2', 'Double-tap to zoom in, again to fit'], ['compare', 'Hold the compare button to see the original'], ['swipe', 'In Filters, swipe sideways to change the selected setting'], ['undo', 'Undo and redo work inside every tool']];
    const card = h('div', { class: 'dialog help' }, h('h3', {}, 'Gestures'), h('ul', {}, ...items.map(([g, t]) => h('li', { html: icon(g) + `<span>${t}</span>` }))), h('button', { class: 'btn pri wide', onclick: () => close() }, 'Got It'));
    const close = this.modal(card);
  }

  /** Save / share sheet for an exported JPEG. */
  saveSheet(blob, file, canShare) {
    const url = URL.createObjectURL(blob);
    const img = h('img', { src: url, alt: 'Edited photo', class: 'save-img' });
    const kb = blob.size > 1048576 ? (blob.size / 1048576).toFixed(1) + ' MB' : Math.round(blob.size / 1024) + ' KB';
    const shareBtn = h('button', { class: 'btn pri wide', html: icon('download') + '<span>Save to Photos</span>' });
    shareBtn.onclick = async () => {
      try { await navigator.share({ files: [file] }); this.toast('Done'); }
      catch (err) { if (err && err.name !== 'AbortError') this.toast('Sharing failed — long-press the picture to save it'); }
    };
    const dl = h('a', { class: 'btn ghost wide', href: url, download: file.name, html: icon('download') + '<span>Download</span>' });
    const tip = isIOS
      ? (canShare ? 'Tap <b>Save to Photos</b>, then choose <b>Save Image</b>. ' : '') + 'Or long-press the picture and choose <b>Save to Photos</b>.'
      : (canShare ? 'Save to Photos opens the system share sheet. ' : '') + 'Download saves the JPEG to your downloads folder.';
    const card = h('div', { class: 'panel-sheet save' },
      h('div', { class: 'grab' }),
      h('div', { class: 'save-head' }, h('h3', {}, 'Save Photo'), h('span', {}, kb)),
      img, canShare ? shareBtn : null, dl, h('p', { class: 'hint', html: tip }));
    this.modal(card, { sheet: true, onClose: () => setTimeout(() => URL.revokeObjectURL(url), 60000) });
  }
}

/** Minimal DOM patch: keep matching nodes (same tag + data-k), sync classes / attributes / text / onclick. */
function morph(live, next) {
  const a = [...live.childNodes], b = [...next.childNodes];
  if (a.length !== b.length || a.some((x, i) => !same(x, b[i]))) {
    // structure changed: keep nodes whose key still exists (rows keep their scroll), replace the rest
    const byKey = new Map(a.filter(n => n.dataset && n.dataset.k).map(n => [n.dataset.k, n]));
    const out = b.map(n => { const o = n.dataset && n.dataset.k && byKey.get(n.dataset.k); if (o && same(o, n)) { patch(o, n); return o; } return n; });
    live.replaceChildren(...out);
    return;
  }
  a.forEach((x, i) => patch(x, b[i]));
}
function same(x, y) { return x.nodeType === y.nodeType && x.nodeName === y.nodeName && (x.dataset ? x.dataset.k : undefined) === (y.dataset ? y.dataset.k : undefined); }
function patch(x, y) {
  if (x.nodeType === 3) { if (x.data !== y.data) x.data = y.data; return; }
  if (x.nodeType !== 1) return;
  for (const at of [...y.attributes]) {
    if (at.name === 'style' && x.classList.contains('th')) continue;          // thumbnails keep their image
    if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
  }
  for (const at of [...x.attributes]) if (!y.hasAttribute(at.name) && !(at.name === 'style' && x.classList.contains('th'))) x.removeAttribute(at.name);
  if (x.classList.contains('th') && !x.style.backgroundImage && y.style.backgroundImage) x.style.backgroundImage = y.style.backgroundImage;
  if (y.onclick || x.onclick) x.onclick = y.onclick;
  if (x.namespaceURI === 'http://www.w3.org/2000/svg' && x.nodeName === 'svg') { if (x.innerHTML !== y.innerHTML) x.innerHTML = y.innerHTML; return; }
  morph(x, y);
}
