// Facewavee Pro — GPU effect generators. Every function returns a NEW target owned by the caller.
import * as S from './shaders.js';

export class Effects {
  constructor(glw) { this.g = glw; }
  P(key, fs) { return this.g.passProgram(key, fs); }

  copy(src, opts = {}) {
    const t = this.g.target(src.w, src.h, opts);
    this.g.pass(this.P('copy', S.COPY), t, { u_tex: src });
    return t;
  }
  resize(src, w, h) {
    const t = this.g.target(w, h);
    this.g.pass(this.P('copy', S.COPY), t, { u_tex: src });
    return t;
  }
  /** Halve resolution; bilinear sampling at the destination centre averages 2x2 texels. */
  half(src) { return this.resize(src, Math.max(1, Math.ceil(src.w / 2)), Math.max(1, Math.ceil(src.h / 2))); }

  /** Downscale with repeated halving so no texels are skipped (no aliasing). */
  downscale(src, w, h) {
    let cur = src, temps = [];
    while (cur.w / 2 >= w && cur.h / 2 >= h) { cur = this.half(cur); temps.push(cur); }
    const out = this.resize(cur, w, h);
    temps.forEach(t => t.dispose());
    return out;
  }

  /** Gaussian blur of any sigma (image px). Large sigmas run on a pyramid level. */
  blur(src, sigma, keepSize = true) {
    const g = this.g, prog = this.P('gauss', S.GAUSS);
    let level = src, f = 1; const temps = [];
    while (sigma / f > 3.6 && level.w > 16 && level.h > 16) { level = this.half(level); temps.push(level); f *= 2; }
    const s = Math.max(0.35, sigma / f);
    const a = g.target(level.w, level.h), b = g.target(level.w, level.h);
    g.pass(prog, a, { u_tex: level, u_dir: [1 / level.w, 0], u_sigma: s });
    g.pass(prog, b, { u_tex: a, u_dir: [0, 1 / level.h], u_sigma: s });
    a.dispose(); temps.forEach(t => t.dispose());
    if (f === 1 || !keepSize) return b;
    // smooth upsampling: one extra tiny blur at mid resolution avoids bilinear "diamond" artefacts
    let up = b;
    while (up.w * 2 < src.w && up.h * 2 < src.h) {
      const n = this.resize(up, up.w * 2, up.h * 2);
      up.dispose(); up = n;
    }
    const out = this.resize(up, src.w, src.h);
    up.dispose();
    return out;
  }

  bilateral(src, radius, sigR, seed = 0) {
    const t = this.g.target(src.w, src.h);
    this.g.pass(this.P('bilateral', S.BILATERAL), t, { u_tex: src, u_texel: [1 / src.w, 1 / src.h], u_radius: radius, u_sigR: sigR, u_seed: seed });
    return t;
  }

  /** Skin smoothing. strong=false -> "Smooth", strong=true -> "Smoother". */
  skinSmooth(src, strong) {
    const s = Math.min(src.w, src.h);
    const rad = Math.max(3, s * (strong ? 0.021 : 0.0105));
    const sigR = strong ? 0.16 : 0.085;
    const b1 = this.bilateral(src, rad, sigR, 17.3);
    const b2 = this.bilateral(b1, rad * 0.45, sigR * 0.85, 91.7);
    b1.dispose();
    const fine = this.blur(src, Math.max(0.9, s * 0.0007));
    const out = this.g.target(src.w, src.h);
    this.g.pass(this.P('smoothc', S.SMOOTH_COMBINE), out, { u_orig: src, u_low: b2, u_fine: fine, u_keep: strong ? 0.18 : 0.42, u_glow: strong ? 0.35 : 0.2 });
    b2.dispose(); fine.dispose();
    return out;
  }

  whiten(src, amount = 1) {
    const t = this.g.target(src.w, src.h);
    this.g.pass(this.P('whiten', S.WHITEN), t, { u_tex: src, u_amount: amount });
    return t;
  }

  details(src) {
    const s = Math.min(src.w, src.h);
    const g1 = this.blur(src, Math.max(1, s * 0.0009));
    const g2 = this.blur(src, Math.max(3, s * 0.006));
    const t = this.g.target(src.w, src.h);
    this.g.pass(this.P('details', S.DETAILS), t, { u_orig: src, u_g1: g1, u_g2: g2, u_a1: 1.55, u_a2: 0.55 });
    g1.dispose(); g2.dispose();
    return t;
  }

  colorize(src, rgb, mode) {
    const t = this.g.target(src.w, src.h);
    this.g.pass(this.P('colorize', S.COLORIZE), t, { u_tex: src, u_color: rgb, u_mode: mode });
    return t;
  }

  /** Lens blur at half resolution (radius in full-res px), returned at half resolution. */
  bokeh(src, radius) {
    const half = this.half(src);
    const t = this.g.target(half.w, half.h);
    this.g.pass(this.P('bokeh', S.BOKEH), t, { u_tex: half, u_texel: [1 / half.w, 1 / half.h], u_radius: radius / 2, u_boost: 9.0 });
    half.dispose();
    // a tiny gaussian removes residual sampling pattern while keeping the disc shape
    const out = this.blur(t, 0.8);
    t.dispose();
    return out;
  }

  brightPass(src, th) {
    const small = this.downscale(src, Math.max(1, Math.round(src.w / 4)), Math.max(1, Math.round(src.h / 4)));
    const bp = this.g.target(small.w, small.h);
    this.g.pass(this.P('bright', S.BRIGHTPASS), bp, { u_tex: small, u_th: th });
    small.dispose();
    const out = this.blur(bp, Math.max(4, Math.min(src.w, src.h) * 0.012));
    bp.dispose();
    return out;
  }

  eyeFix(src, x, y, r, mode) {
    const t = this.g.target(src.w, src.h);
    this.g.pass(this.P('eyefix', S.EYEFIX), t, { u_tex: src, u_img: [src.w, src.h], u_c: [x, y, r], u_mode: mode });
    return t;
  }

  fill(target, rgba) { this.g.pass(this.P('fill', S.FILL), target, { u_color: rgba }); }
}
