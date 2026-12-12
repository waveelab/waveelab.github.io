// Facewavee Pro — opening photos (gallery / camera) and exporting JPEGs.
import { store, makeCanvas, isIOS, pixelsToCanvas } from './util.js';

export class IO {
  constructor(app) {
    this.app = app;
    this.gallery = document.getElementById('fileGallery');
    this.camera = document.getElementById('fileCamera');
    const onPick = inp => () => { const f = inp.files && inp.files[0]; inp.value = ''; if (f) this.open(f); };
    this.gallery.addEventListener('change', onPick(this.gallery));
    this.camera.addEventListener('change', onPick(this.camera));
    // drag & drop and paste (desktop)
    const stage = document.getElementById('stage');
    ['dragenter', 'dragover'].forEach(n => document.addEventListener(n, e => { e.preventDefault(); stage.classList.add('drop'); }));
    ['dragleave', 'drop'].forEach(n => document.addEventListener(n, e => { e.preventDefault(); stage.classList.remove('drop'); }));
    document.addEventListener('drop', e => { const f = e.dataTransfer && [...e.dataTransfer.files].find(f => f.type.startsWith('image/')); if (f) this.open(f); });
    document.addEventListener('paste', e => { const it = [...((e.clipboardData || {}).items || [])].find(i => i.type.startsWith('image/')); if (it) this.open(it.getAsFile()); });
  }
  async pick(camera) {
    if (this.app.tool) await this.app.closeTool(false);
    if (this.app.doc.canUndo && !(await this.app.ui.confirm('Open a new photo?', 'Unsaved changes to the current photo will be lost.', 'Open'))) return;
    (camera ? this.camera : this.gallery).click();
  }
  limits() {
    const g = this.app.glw, mem = navigator.deviceMemory || 4;
    const max = Math.min(g.maxTex, isIOS ? 4096 : 6000);
    const rec = Math.min(max, mem >= 6 && !isIOS ? 3072 : 2048);
    return { rec, max, recPix: rec * rec * 0.75, maxPix: Math.min(max * max, isIOS ? 16.7e6 : 36e6) };
  }
  decode(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.decoding = 'async';
      img.onload = () => { res({ img, w: img.naturalWidth, h: img.naturalHeight, url }); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('This file could not be opened as an image.')); };
      img.src = url;
    });
  }
  async open(file) {
    const ui = this.app.ui;
    let d;
    try { ui.busy(true, 'Loading'); d = await this.decode(file); }
    catch (err) { ui.busy(false); ui.toast(err.message); return; }
    ui.busy(false);
    const L = this.limits();
    const long = Math.max(d.w, d.h);
    let side = L.rec, pix = L.recPix;
    if (long > L.rec) {
      let mode = store.get('size', 'ask');
      if (mode === 'ask') {
        mode = await ui.choose('Very large photo', `This photo is ${d.w} × ${d.h}. Editing at the recommended size is faster and more stable on this device.`, [
          { label: 'Use Recommended Size', sub: `${L.rec} px`, value: 'recommended' },
          { label: 'Use Maximum Size', sub: `up to ${L.max} px`, value: 'maximum' },
        ]);
        if (!mode) { URL.revokeObjectURL(d.url); return; }
      }
      if (mode === 'maximum') { side = L.max; pix = L.maxPix; }
    }
    const k = Math.min(1, side / long, Math.sqrt(pix / (d.w * d.h)));
    const w = Math.max(1, Math.round(d.w * k)), h = Math.max(1, Math.round(d.h * k));
    ui.busy(true, 'Loading');
    await new Promise(r => setTimeout(r, 30));
    try {
      const c = makeCanvas(w, h), g = c.getContext('2d');
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      // step-down resampling keeps fine detail when shrinking a lot
      let src = d.img, sw = d.w, sh = d.h;
      while (sw / 2 > w * 1.2) {
        const t = makeCanvas(Math.round(sw / 2), Math.round(sh / 2)); const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high';
        tg.drawImage(src, 0, 0, t.width, t.height); src = t; sw = t.width; sh = t.height;
      }
      g.drawImage(src, 0, 0, w, h);
      this.app.loadCanvas(c, file.name || 'photo');
      if (w * h < 0.5e6) ui.toast('Small photo — results look best on images larger than 0.5 megapixels', 3600);
    } catch (err) { console.error(err); ui.toast('Could not open this photo: ' + err.message); }
    finally { ui.busy(false); URL.revokeObjectURL(d.url); }
  }

  quality() { return { high: 1.0, normal: 0.95, compact: 0.75 }[store.get('quality', 'high')] ?? 1.0; }
  toBlob(canvas, q) { return new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error('Export failed')), 'image/jpeg', q)); }
  async exportCanvas(canvas, name) {
    const blob = await this.toBlob(canvas, this.quality());
    const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '').replace(/^(\d{8})(\d{6})$/, '$1-$2');
    const file = new File([blob], `${name}-${stamp}.jpg`, { type: 'image/jpeg' });
    let canShare = false; try { canShare = !!(navigator.canShare && navigator.canShare({ files: [file] })); } catch (_) {}
    this.app.ui.saveSheet(blob, file, canShare, isIOS);
  }
  async exportDoc() {
    const s = this.app.doc.current();
    await this.exportCanvas(pixelsToCanvas(s.data, s.w, s.h), this.app.doc.name);
  }
}
