// Facewavee Pro — DOM user interface: toolbar, tool panels, sheets, dialogs, help.
import { h, $, store, wait } from '../core/util.js';
import { icon } from './icons.js';

const VERSION = '2.0.0';

export class UI {
  constructor(app) {
    this.app = app;
    this.el = {
      top: $('#topbar'), brand: $('#brand'), title: $('#tooltitle'),
      undo: $('#bUndo'), redo: $('#bRedo'), cmp: $('#bCompare'), share: $('#bShare'), menu: $('#bMenu'),
      toolbar: $('#toolbar'), toolui: $('#toolui'), strip: $('#strip'), modes: $('#modes'), adv: $('#advanced'),
      cancel: $('#tCancel'), apply: $('#tApply'), help: $('#tHelp'), advBtn: $('#tAdv'),
      toast: $('#toast'), hud: $('#hud'), busy: $('#busy'), busyTxt: $('#busyTxt'), welcome: $('#welcome'),
      layer: $('#layer'),
    };
    this.thumbCache = new Map();
    this.sliders = new Map();
    this.advOpen = store.get('advOpen', false);
    this.wire();
  }

  /* ------------------------------------------------------------ */
  wire() {
    const e = this.el, a = this.app;
    e.menu.innerHTML = icon('menu'); e.undo.innerHTML = icon('undo'); e.redo.innerHTML = icon('redo');
    e.cmp.innerHTML = icon('compare'); e.share.innerHTML = icon('share');
    e.cancel.innerHTML = icon('close'); e.apply.innerHTML = icon('check'); e.help.innerHTML = icon('help'); e.advBtn.innerHTML = icon('sliders');
    e.menu.onclick = () => this.menuSheet();
    e.undo.onclick = () => a.undo(); e.redo.onclick = () => a.redo();
    e.share.onclick = () => a.share();
    e.cancel.onclick = () => a.closeTool(false);
    e.apply.onclick = () => a.closeTool(true);
    e.help.onclick = () => a.tool && this.help(a.tool.constructor, true);
    e.advBtn.onclick = () => { this.advOpen = !this.advOpen; store.set('advOpen', this.advOpen); this.syncAdv(); };
    // press-and-hold compare
    const on = ev => { ev.preventDefault(); a.setComparing(true); }, off = () => a.setComparing(false);
    e.cmp.addEventListener('pointerdown', on); ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => e.cmp.addEventListener(n, off));
    e.cmp.addEventListener('contextmenu', ev => ev.preventDefault());
    $('#wOpen').innerHTML = icon('photo') + '<span>Open Photo</span>';
    $('#wCamera').innerHTML = icon('camera') + '<span>Camera</span>';
    $('#wOpen').onclick = () => a.io.pick(false); $('#wCamera').onclick = () => a.io.pick(true);
    document.addEventListener('keydown', ev => {
      if (ev.target && /input|textarea/i.test(ev.target.tagName)) return;
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); ev.shiftKey ? a.redo() : a.undo(); }
      else if (ev.key === 'Escape') { if (this.closeTop()) return; if (a.tool) a.closeTool(false); }
      else if (ev.key === 'Enter' && a.tool && !this.layerOpen()) a.closeTool(true);
      else if (ev.key === ' ' && !ev.repeat) { a.setComparing(true); }
    });
    document.addEventListener('keyup', ev => { if (ev.key === ' ') a.setComparing(false); });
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
    this.refreshHistory();
  }
  showTool(tool) {
    const e = this.el;
    document.body.classList.add('in-tool');
    e.toolbar.hidden = true; e.toolui.hidden = false;
    e.brand.hidden = true; e.title.hidden = false; e.title.textContent = tool.title;
    e.share.hidden = true; e.menu.hidden = true;
    e.apply.innerHTML = icon(tool.applyIcon || 'check');
    this.thumbCache.clear();
    this.refreshTool(true);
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
  syncAdv() {
    const has = this.el.adv.childElementCount > 0;
    this.el.advBtn.hidden = !has;
    this.el.adv.hidden = !(has && this.advOpen);
    this.el.advBtn.classList.toggle('on', this.advOpen && has);
    requestAnimationFrame(() => this.app.layout());
  }

  /** Rebuild the tool's controls (keeps strip scroll position and thumbnails). */
  refreshTool(first) {
    const t = this.app.tool; if (!t) return;
    const e = this.el;
    const scroll = first ? 0 : (e.strip.querySelector('.items') || {}).scrollLeft || 0;
    e.strip.innerHTML = ''; e.modes.innerHTML = ''; e.adv.innerHTML = '';
    this.sliders.clear();
    t.buildPanel(this.panelBuilder());
    e.strip.hidden = !e.strip.childElementCount;
    const items = e.strip.querySelector('.items'); if (items && scroll) items.scrollLeft = scroll;
    this.syncAdv();
  }
  syncSlider(key, v) { const s = this.sliders.get(key); if (s) s.set(v); }

  panelBuilder() {
    const e = this.el, ui = this;
    const place = (node, adv) => (adv ? e.adv : e.modes).append(node);
    return {
      tabs(list, cur, cb) {
        const row = h('div', { class: 'tabs' });
        list.forEach(t => row.append(h('button', { class: 'tab' + (t.id === cur ? ' on' : ''), onclick: () => cb(t.id) }, t.label)));
        e.strip.append(row);
      },
      modes(list, cur, cb) {
        list.forEach(m => e.modes.append(h('button', { class: 'mode' + (m.id === cur ? ' on' : ''), 'aria-pressed': m.id === cur ? 'true' : 'false', onclick: () => cb(m.id), html: icon(m.icon) + `<span>${m.label}</span>` })));
      },
      button(label, ic, cb, o = {}) { place(h('button', { class: o.advanced ? 'abtn' : 'mode', onclick: cb, html: icon(ic) + `<span>${label}</span>` }), o.advanced); },
      note(text) { e.strip.append(h('p', { class: 'note' }, text)); },
      items(list, cur, cb, o = {}) {
        const row = h('div', { class: 'items' });
        const queue = [];
        list.forEach(it => {
          const key = (o.cacheKey || '') + ':' + it.id;
          const img = h('div', { class: 'th' });
          const b = h('button', { class: 'item' + (it.id === cur ? ' on' : ''), onclick: () => cb(it.id) }, img, h('span', {}, it.name));
          if (ui.thumbCache.has(key)) img.style.backgroundImage = `url(${ui.thumbCache.get(key)})`;
          else if (it.thumb) queue.push([key, img, it.thumb]);
          row.append(b);
        });
        e.strip.append(row);
        // render thumbnails progressively so the UI stays responsive
        (async () => {
          for (const [key, img, fn] of queue) {
            await wait(0);
            if (!img.isConnected && ui.app.tool == null) return;
            try { const c = fn(); const url = c.toDataURL('image/jpeg', 0.82); ui.thumbCache.set(key, url); img.style.backgroundImage = `url(${url})`; } catch (err) { console.warn(err); }
          }
        })();
        requestAnimationFrame(() => { const on = row.querySelector('.on'); if (on && !row.dataset.scrolled) { row.dataset.scrolled = 1; if (on.offsetLeft > row.clientWidth * 0.7) row.scrollLeft = on.offsetLeft - row.clientWidth / 2 + on.clientWidth / 2; } });
      },
      swatches(list, cur, cb) {
        const row = h('div', { class: 'swatches' });
        list.forEach(s => row.append(h('button', { class: 'swatch' + (s.id === cur ? ' on' : ''), title: s.name, style: { background: s.hex }, onclick: () => cb(s) })));
        e.strip.append(row);
        requestAnimationFrame(() => { const on = row.querySelector('.on'); if (on && on.offsetLeft > row.clientWidth * 0.7) row.scrollLeft = on.offsetLeft - row.clientWidth / 2; });
      },
      chips(list, cur, cb) {
        const row = h('div', { class: 'chips' });
        list.forEach(c => row.append(h('button', { class: 'chip' + (c.id === cur ? ' on' : ''), onclick: () => cb(c.id) }, c.label)));
        e.strip.append(row);
      },
      slider(label, min, max, val, cb, o = {}) {
        const out = h('output', {}, o.fmt ? o.fmt(val) : val);
        const input = h('input', { type: 'range', min, max, value: val, step: o.step || 1 });
        if (o.center) input.classList.add('center');
        input.addEventListener('input', () => { const v = +input.value; out.textContent = o.fmt ? o.fmt(v) : v; cb(v); });
        input.addEventListener('dblclick', () => { if (o.center) { input.value = 0; input.dispatchEvent(new Event('input')); } });
        const row = h('label', { class: 'slider' }, h('span', {}, label), input, out);
        if (o.key) ui.sliders.set(o.key, { set: v => { input.value = v; out.textContent = o.fmt ? o.fmt(v) : v; } });
        if (o.advanced) e.adv.append(row); else e.strip.append(row);
      },
      toggle(label, val, cb, o = {}) {
        const sw = h('button', { class: 'switch' + (val ? ' on' : ''), role: 'switch', 'aria-checked': val ? 'true' : 'false' }, h('i'));
        sw.onclick = () => { val = !val; sw.classList.toggle('on', val); sw.setAttribute('aria-checked', val); cb(val); };
        const row = h('div', { class: 'toggle' }, h('span', {}, label), sw);
        if (o.advanced) e.adv.append(row); else e.strip.append(row);
      },
    };
  }

  /* ------------------------------------------------------------ */
  toast(msg, ms = 2400) {
    const t = this.el.toast; t.innerHTML = msg; t.classList.add('on');
    clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('on'), ms);
  }
  hud(html, ms = 900) {
    const t = this.el.hud; t.innerHTML = html; t.classList.add('on');
    clearTimeout(this._ht); this._ht = setTimeout(() => t.classList.remove('on'), ms);
  }
  busy(on, text) {
    clearTimeout(this._bt);
    if (on) { this.el.busyTxt.textContent = text || 'Processing'; this._bt = setTimeout(() => this.el.busy.classList.add('on'), 80); }
    else this.el.busy.classList.remove('on');
  }

  /* ---------- modal layer ---------- */
  layerOpen() { return this.el.layer.childElementCount > 0; }
  closeTop() { const last = this.el.layer.lastElementChild; if (!last) return false; last._close ? last._close() : last.remove(); return true; }
  modal(node, { sheet = false, onClose } = {}) {
    const wrap = h('div', { class: 'modal' + (sheet ? ' sheet' : '') }, h('div', { class: 'scrim' }), node);
    const close = () => { wrap.classList.remove('on'); setTimeout(() => wrap.remove(), 220); if (onClose) onClose(); };
    wrap._close = close;
    wrap.querySelector('.scrim').onclick = close;
    this.el.layer.append(wrap);
    requestAnimationFrame(() => wrap.classList.add('on'));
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
        h('div', { class: 'col' }, ...options.map((o, i) => h('button', { class: 'btn' + (i === 0 ? ' pri' : ''), onclick: () => fin(o.value) }, o.label, o.sub ? h('small', {}, o.sub) : null))));
      const close = this.modal(card, { onClose: () => { if (!done) { done = true; res(null); } } });
    });
  }

  menuSheet() {
    const a = this.app, loaded = a.doc.loaded;
    const item = (ic, label, fn, dis) => h('button', { class: 'mi', disabled: dis, onclick: () => { close(); fn(); }, html: icon(ic) + `<span>${label}</span>` });
    const card = h('div', { class: 'panel-sheet' },
      h('div', { class: 'grab' }),
      h('div', { class: 'brand-lg', html: '<b>FACEWAVEE</b><i>PRO</i>' }),
      item('photo', 'Open Photo', () => a.io.pick(false)),
      item('camera', 'Take Photo', () => a.io.pick(true)),
      item('reload', 'Reload Original', async () => { if (await this.confirm('Reload original?', 'All edits will be replaced by the original photo. You can still undo this.', 'Reload')) a.reloadOriginal(); }, !loaded),
      item('trash', 'Close Photo', async () => { if (!a.doc.canUndo || await this.confirm('Close photo?', 'Unsaved changes will be lost.', 'Close Photo', 'Cancel', true)) a.closePhoto(); }, !loaded),
      h('hr'),
      item('help', 'How It Works', () => this.gestureGuide()),
      item('gear', 'Settings', () => this.settingsSheet()),
    );
    const close = this.modal(card, { sheet: true });
  }

  settingsSheet() {
    const seg = (key, opts, def) => {
      const cur = store.get(key, def);
      const row = h('div', { class: 'seg' });
      opts.forEach(([v, l]) => row.append(h('button', { class: v === cur ? 'on' : '', onclick: ev => { store.set(key, v); [...row.children].forEach(b => b.classList.toggle('on', b === ev.currentTarget)); } }, l)));
      return row;
    };
    const tips = store.get('tips', true);
    const sw = h('button', { class: 'switch' + (tips ? ' on' : ''), onclick: () => { const v = !store.get('tips', true); store.set('tips', v); sw.classList.toggle('on', v); } }, h('i'));
    const card = h('div', { class: 'panel-sheet' },
      h('div', { class: 'grab' }),
      h('h3', {}, 'Settings'),
      h('div', { class: 'set' }, h('label', {}, 'Export quality'), seg('quality', [['high', 'High'], ['normal', 'Normal'], ['compact', 'Compact']], 'high'), h('small', {}, 'High = JPEG 100 · Normal = JPEG 95 · Compact = JPEG 75')),
      h('div', { class: 'set' }, h('label', {}, 'Working size for large photos'), seg('size', [['ask', 'Ask'], ['recommended', 'Recommended'], ['maximum', 'Maximum']], 'ask'), h('small', {}, `Recommended ${this.app.io.limits().rec}px · Maximum ${this.app.io.limits().max}px on this device`)),
      h('div', { class: 'set row' }, h('label', {}, 'Show tips'), sw),
      h('button', { class: 'btn ghost wide', onclick: () => { store.keys().filter(k => k.startsWith('help.') || k.startsWith('tip.')).forEach(k => store.del(k)); this.toast('Help screens will show again'); } }, 'Reset help screens'),
      h('p', { class: 'about' }, `Facewavee Pro ${VERSION} · All editing happens on this device. Photos are never uploaded.`),
    );
    this.modal(card, { sheet: true });
  }

  /** First-run help card for a tool. */
  help(T, force) {
    const key = 'help.' + T.id;
    if (!force && (store.get(key, false) || !store.get('tips', true))) return;
    store.set(key, true);
    const H = T.help; if (!H) return;
    const card = h('div', { class: 'dialog help' },
      h('div', { class: 'help-ic', html: icon(T.icon || T.id) }),
      h('h3', {}, H.title),
      h('ul', {}, ...H.items.map(([g, t]) => h('li', { html: icon(g) + `<span>${t}</span>` }))),
      h('button', { class: 'btn pri wide', onclick: () => close() }, 'Got It'));
    const close = this.modal(card);
  }
  gestureGuide() {
    const items = [['brush', 'One finger paints with the active tool'], ['pinch', 'Two fingers zoom and move the photo'], ['tap2', 'Double-tap to zoom in quickly, again to fit'], ['compare', 'Hold the compare button to see the original'], ['undo', 'Undo and redo every change, even inside a tool'], ['share', 'Save to Photos from the share button']];
    const card = h('div', { class: 'dialog help' }, h('h3', {}, 'How It Works'), h('ul', {}, ...items.map(([g, t]) => h('li', { html: icon(g) + `<span>${t}</span>` }))), h('button', { class: 'btn pri wide', onclick: () => close() }, 'Got It'));
    const close = this.modal(card);
  }

  /** Save / share sheet for an exported JPEG. */
  saveSheet(blob, file, canShare, isIOS) {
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
