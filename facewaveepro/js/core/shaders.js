// Facewavee Pro — GLSL ES 1.00 shader library (original implementation)

export const HEADER = `
precision highp float;
varying vec2 v_uv;
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float lum3(vec3 c){ return dot(c, vec3(0.3, 0.59, 0.11)); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 clipColor(vec3 c){
  float l = lum3(c); float n = min(min(c.r, c.g), c.b); float x = max(max(c.r, c.g), c.b);
  if (n < 0.0) c = l + (c - l) * l / max(l - n, 1e-5);
  if (x > 1.0) c = l + (c - l) * (1.0 - l) / max(x - l, 1e-5);
  return c;
}
vec3 setLum(vec3 c, float l){ return clipColor(c + (l - lum3(c))); }
vec3 softLight(vec3 b, vec3 s){
  vec3 d = mix(sqrt(max(b, 0.0)), ((16.0 * b - 12.0) * b + 4.0) * b, step(b, vec3(0.25)));
  return mix(b - (1.0 - 2.0 * s) * b * (1.0 - b), b + (2.0 * s - 1.0) * (d - b), step(0.5, s));
}
vec3 overlayB(vec3 b, vec3 s){ return mix(2.0 * b * s, 1.0 - 2.0 * (1.0 - b) * (1.0 - s), step(0.5, b)); }
vec3 screenB(vec3 b, vec3 s){ return 1.0 - (1.0 - b) * (1.0 - s); }
`;

/** Wrap a `vec4 compose(vec2 uv)` body into a full fragment shader with loupe clipping and
 *  optional 4-tap supersampling for zoomed-out display. */
export const wrapCompose = body => HEADER + body + `
uniform vec4 u_clip;
uniform vec2 u_ss;
void main(){
  if (u_clip.z > 0.0 && distance(gl_FragCoord.xy, u_clip.xy) > u_clip.z) discard;
  vec4 c;
  if (u_ss.x > 0.0) {
    c = 0.25 * (compose(v_uv + vec2(-u_ss.x, -u_ss.y)) + compose(v_uv + vec2(u_ss.x, -u_ss.y))
              + compose(v_uv + vec2(-u_ss.x, u_ss.y)) + compose(v_uv + u_ss));
  } else c = compose(v_uv);
  gl_FragColor = vec4(c.rgb, 1.0);
}`;

/* ------------------------------------------------------------------ */
/* Generic passes                                                       */
/* ------------------------------------------------------------------ */
export const COPY = HEADER + `
uniform sampler2D u_tex;
void main(){ gl_FragColor = texture2D(u_tex, v_uv); }`;

export const FILL = HEADER + `
uniform vec4 u_color;
void main(){ gl_FragColor = u_color; }`;

/** Separable Gaussian, sigma <= 4 texels (bigger blurs go through the pyramid). */
export const GAUSS = HEADER + `
uniform sampler2D u_tex; uniform vec2 u_dir; uniform float u_sigma;
void main(){
  vec4 acc = vec4(0.0); float ws = 0.0;
  for (int i = -12; i <= 12; i++) {
    float fi = float(i);
    float w = exp(-fi * fi / (2.0 * u_sigma * u_sigma));
    acc += texture2D(u_tex, v_uv + u_dir * fi) * w; ws += w;
  }
  gl_FragColor = acc / ws;
}`;

/** Edge-preserving smoothing: joint range/spatial weights over a Vogel-spiral disc. */
export const BILATERAL = HEADER + `
uniform sampler2D u_tex; uniform vec2 u_texel; uniform float u_radius; uniform float u_sigR; uniform float u_seed;
const int N = 44;
void main(){
  vec3 c0 = texture2D(u_tex, v_uv).rgb;
  vec3 acc = c0; float ws = 1.0;
  float rot = hash12(gl_FragCoord.xy + u_seed) * 6.2831853;
  float ss = u_radius * 0.62; float inv2s = 1.0 / (2.0 * ss * ss);
  float inv2r = 1.0 / (2.0 * u_sigR * u_sigR);
  for (int i = 1; i < N; i++) {
    float fi = float(i);
    float r = sqrt(fi / float(N)) * u_radius;
    float a = fi * 2.39996323 + rot;
    vec3 c = texture2D(u_tex, v_uv + vec2(cos(a), sin(a)) * r * u_texel).rgb;
    vec3 d = c - c0;
    // chroma differences are weighted more than luminance to keep lips/eyes crisp
    float dl = luma(d); vec3 dc = d - dl;
    float range = dl * dl + 2.2 * dot(dc, dc);
    float w = exp(-range * inv2r - r * r * inv2s);
    acc += c * w; ws += w;
  }
  gl_FragColor = vec4(acc / ws, 1.0);
}`;

/** Re-inject a controlled amount of fine texture so smoothed skin does not look plastic. */
export const SMOOTH_COMBINE = HEADER + `
uniform sampler2D u_orig; uniform sampler2D u_low; uniform sampler2D u_fine; uniform float u_keep; uniform float u_glow;
void main(){
  vec3 o = texture2D(u_orig, v_uv).rgb;
  vec3 l = texture2D(u_low, v_uv).rgb;
  vec3 f = texture2D(u_fine, v_uv).rgb;
  float grain = luma(o - f);
  vec3 r = l + grain * u_keep;
  // a whisper of luminous glow typical of retouched skin
  r = mix(r, screenB(r, r * 0.18), u_glow);
  gl_FragColor = vec4(clamp(r, 0.0, 1.0), 1.0);
}`;

export const WHITEN = HEADER + `
uniform sampler2D u_tex; uniform float u_amount;
void main(){
  vec3 c = texture2D(u_tex, v_uv).rgb;
  float y = max(0.0, min(c.r, c.g) - c.b);           // yellow cast
  c.b += y * 0.8;
  c.r -= max(0.0, c.r - c.g) * 0.25;                  // tame red gums / blood vessels a touch
  float l = luma(c);
  c = mix(vec3(l), c, 0.62);                           // desaturate stains
  c = c + 0.62 * c * (1.0 - c) * u_amount + 0.035 * u_amount; // lift mid-tones, keep texture
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export const DETAILS = HEADER + `
uniform sampler2D u_orig; uniform sampler2D u_g1; uniform sampler2D u_g2; uniform float u_a1; uniform float u_a2;
void main(){
  vec3 o = texture2D(u_orig, v_uv).rgb;
  vec3 g1 = texture2D(u_g1, v_uv).rgb;
  vec3 g2 = texture2D(u_g2, v_uv).rgb;
  float d = clamp(luma(o - g1) * u_a1, -0.22, 0.22) + clamp(luma(o - g2) * u_a2, -0.18, 0.18);
  vec3 r = o + d;
  float L = luma(r); r = mix(vec3(L), r, 1.07);
  gl_FragColor = vec4(clamp(r, 0.0, 1.0), 1.0);
}`;

/** Tones: colour / light / shade paint, luminance-preserving so skin texture survives. */
export const COLORIZE = HEADER + `
uniform sampler2D u_tex; uniform vec3 u_color; uniform float u_mode;
void main(){
  vec3 b = texture2D(u_tex, v_uv).rgb; vec3 r;
  if (u_mode < 0.5) {
    float l = lum3(b);
    vec3 col = setLum(u_color, l);
    vec3 sl = softLight(b, u_color);
    r = mix(sl, col, 0.55);
  } else if (u_mode < 1.5) {
    r = screenB(b, vec3(0.30));
    r = mix(r, softLight(r, vec3(0.78)), 0.35);
  } else {
    r = b * (0.52 + 0.3 * b);
  }
  gl_FragColor = vec4(clamp(r, 0.0, 1.0), 1.0);
}`;

/** Lens-style disc blur: uniform disc kernel + highlight weighting gives round bokeh. */
export const BOKEH = HEADER + `
uniform sampler2D u_tex; uniform vec2 u_texel; uniform float u_radius; uniform float u_boost;
const int N = 112;
void main(){
  vec3 acc = vec3(0.0); float ws = 0.0;
  for (int i = 0; i < N; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) / float(N)) * u_radius;
    float a = fi * 2.39996323;
    vec3 s = texture2D(u_tex, v_uv + vec2(cos(a), sin(a)) * r * u_texel).rgb;
    float l = luma(s);
    float w = 1.0 + u_boost * l * l * l * l * l;
    acc += s * w; ws += w;
  }
  gl_FragColor = vec4(acc / ws, 1.0);
}`;

/** Red-eye / white-eye fix inside one soft circle. */
export const EYEFIX = HEADER + `
uniform sampler2D u_tex; uniform vec2 u_img; uniform vec3 u_c; uniform float u_mode;
void main(){
  vec3 c = texture2D(u_tex, v_uv).rgb;
  vec2 p = v_uv * u_img;
  float d = length(p - u_c.xy) / u_c.z;
  float m = 1.0 - smoothstep(0.72, 1.0, d);
  if (m > 0.0) {
    if (u_mode < 0.5) {
      // red pupils are far redder than skin (skin r/avg(g,b) ~1.3-1.6, red-eye > 2.2)
      float avg = (c.g + c.b) * 0.5;
      float ratio = c.r / max(avg, 0.02);
      float w = smoothstep(1.75, 2.5, ratio) * smoothstep(0.12, 0.3, c.r) * m;
      float v = (c.g + c.b) * 0.5;
      vec3 f = vec3(v, c.g, c.b) * 0.88;
      c = mix(c, f, w);
    } else {
      float l = luma(c);
      float w = smoothstep(0.36, 0.72, l) * m;
      float keep = smoothstep(0.93, 1.0, l) * (1.0 - smoothstep(0.0, 0.35, d)); // tiny catch-light
      vec3 f = vec3(0.045) + c * 0.06;
      c = mix(c, f, w * 0.96 * (1.0 - keep));
    }
  }
  gl_FragColor = vec4(c, 1.0);
}`;

/* ------------------------------------------------------------------ */
/* Brush mask                                                           */
/* ------------------------------------------------------------------ */
export const DAB_VS = `
attribute vec2 a_pos; attribute vec3 a_dab; attribute vec2 a_p;
uniform vec2 u_size;
varying vec2 v_d; varying vec2 v_p;
void main(){
  v_d = (a_pos - a_dab.xy) / a_dab.z;
  v_p = a_p;
  gl_Position = vec4(a_pos / u_size * 2.0 - 1.0, 0.0, 1.0);
}`;
export const DAB_FS = `
precision highp float;
varying vec2 v_d; varying vec2 v_p;
void main(){
  float d = length(v_d);
  float a = (1.0 - smoothstep(v_p.y, 1.0, d)) * v_p.x;
  gl_FragColor = vec4(a);
}`;

export const MASK_MERGE = HEADER + `
uniform sampler2D u_mask; uniform sampler2D u_stroke; uniform float u_strength; uniform float u_erase; uniform vec4 u_chan;
void main(){
  vec4 m = texture2D(u_mask, v_uv); float s = texture2D(u_stroke, v_uv).r;
  if (u_erase > 0.5) gl_FragColor = m * (1.0 - s);
  else gl_FragColor = mix(m, max(m, vec4(s * u_strength)), u_chan);
}`;

/** Shared by every brush composite. */
export const BRUSH_COMMON = `
uniform sampler2D u_mask; uniform sampler2D u_stroke;
uniform float u_strength; uniform float u_erase; uniform float u_active; uniform float u_showMask; uniform vec4 u_chan;
vec4 effMask(vec2 uv){
  vec4 m = texture2D(u_mask, uv);
  if (u_active < 0.5) return m;
  float s = texture2D(u_stroke, uv).r;
  if (u_erase > 0.5) return m * (1.0 - s);
  return mix(m, max(m, vec4(s * u_strength)), u_chan);
}
vec3 tintMask(vec3 c, vec4 m){
  float a = max(max(m.r, m.g), m.b);
  return u_showMask > 0.5 ? mix(c, vec3(1.0, 0.18, 0.32), a * 0.5) : c;
}`;

export const BRUSH_COMPOSE = wrapCompose(BRUSH_COMMON + `
uniform sampler2D u_base; uniform sampler2D u_e1; uniform sampler2D u_e2;
vec4 compose(vec2 uv){
  vec4 m = effMask(uv);
  vec3 c = texture2D(u_base, uv).rgb;
  c = mix(c, texture2D(u_e1, uv).rgb, m.r);
  c = mix(c, texture2D(u_e2, uv).rgb, m.g);
  return vec4(tintMask(c, m), 1.0);
}`);

/** Plain image (no tool). */
export const IMAGE_COMPOSE = wrapCompose(`
uniform sampler2D u_base;
vec4 compose(vec2 uv){ return texture2D(u_base, uv); }`);

/** Image with a straight-alpha overlay (frames). */
export const OVERLAY_COMPOSE = wrapCompose(`
uniform sampler2D u_base; uniform sampler2D u_over; uniform float u_paper; uniform vec2 u_img;
vec4 compose(vec2 uv){
  vec3 b = texture2D(u_base, uv).rgb;
  vec4 o = texture2D(u_over, uv);
  vec3 oc = o.rgb;
  if (u_paper > 0.5) {
    vec2 p = uv * u_img;
    float n = hash12(floor(p)) * 0.6 + hash12(floor(p * 0.25)) * 0.4;
    oc *= 0.9 + 0.12 * n;
  }
  return vec4(mix(b, oc, o.a), 1.0);
}`);

/* ------------------------------------------------------------------ */
/* Patch (healing clone with low-frequency colour transfer)             */
/* ------------------------------------------------------------------ */
export const PATCH_COMPOSE = wrapCompose(`
uniform sampler2D u_base; uniform sampler2D u_low; uniform vec2 u_img;
uniform vec4 u_pt;   // target xy, source xy (image px)
uniform vec4 u_pp;   // radius, cos, sin, mirror (+1 / -1)
uniform float u_feather;
vec4 compose(vec2 uv){
  vec3 b = texture2D(u_base, uv).rgb;
  if (u_pp.x <= 0.0) return vec4(b, 1.0);
  vec2 p = uv * u_img;
  vec2 rel = p - u_pt.xy;
  float d = length(rel) / u_pp.x;
  if (d >= 1.0) return vec4(b, 1.0);
  rel.x *= u_pp.w;
  vec2 rr = vec2(rel.x * u_pp.y - rel.y * u_pp.z, rel.x * u_pp.z + rel.y * u_pp.y);
  vec2 sp = (u_pt.zw + rr) / u_img;
  vec3 s = texture2D(u_base, sp).rgb;
  vec3 corr = texture2D(u_low, uv).rgb - texture2D(u_low, sp).rgb;
  vec3 healed = clamp(s + corr, 0.0, 1.0);
  float m = 1.0 - smoothstep(1.0 - u_feather, 1.0, d);
  return vec4(mix(b, healed, m), 1.0);
}`);

/* ------------------------------------------------------------------ */
/* Reshape: displaced mesh                                              */
/* ------------------------------------------------------------------ */
export const MESH_VS = `
attribute vec2 a_pos; attribute vec2 a_src;
uniform vec2 u_img; uniform vec3 u_view; uniform vec2 u_screen; uniform float u_fbo;
varying vec2 v_uv;
void main(){
  v_uv = a_src / u_img;
  if (u_fbo > 0.5) {
    gl_Position = vec4(a_pos / u_img * 2.0 - 1.0, 0.0, 1.0);
  } else {
    vec2 p = a_pos * u_view.x + u_view.yz;
    gl_Position = vec4(p.x / u_screen.x * 2.0 - 1.0, 1.0 - p.y / u_screen.y * 2.0, 0.0, 1.0);
  }
}`;
export const MESH_FS = HEADER + `
uniform sampler2D u_base; uniform vec4 u_clip; uniform float u_grid;
void main(){
  if (u_clip.z > 0.0 && distance(gl_FragCoord.xy, u_clip.xy) > u_clip.z) discard;
  vec3 c = texture2D(u_base, v_uv).rgb;
  gl_FragColor = vec4(c, 1.0);
}`;

/* ------------------------------------------------------------------ */
/* Filters: lens (curves + toning) x lighting x texture                 */
/* ------------------------------------------------------------------ */
export const FILTER_COMPOSE = wrapCompose(BRUSH_COMMON + `
uniform sampler2D u_base; uniform sampler2D u_curve; uniform sampler2D u_tone;
uniform sampler2D u_light; uniform sampler2D u_tex; uniform sampler2D u_grain; uniform sampler2D u_glow;
uniform vec4 u_lens;  // amount, toneMix, toneMode(0 none,1 map,2 split), saturation
uniform vec4 u_lt;    // amount, mode(0 none,1 screen,2 multiply,3 overlay,4 glow,5 soft), rotation, flip
uniform vec4 u_tx;    // amount, mode(0 none,1 overlay,2 multiply,3 screen,4 grain,5 soft), rotation, flip
uniform vec4 u_gr;    // grain size px, grain colour amount, grain contrast, -
uniform vec2 u_img;
vec2 rotUV(vec2 uv, float r, float f){
  if (f > 0.5) uv.x = 1.0 - uv.x;
  if (r > 2.5) uv = vec2(uv.y, 1.0 - uv.x);
  else if (r > 1.5) uv = 1.0 - uv;
  else if (r > 0.5) uv = vec2(1.0 - uv.y, uv.x);
  return uv;
}
float lut(float v, float ch){
  vec4 t = texture2D(u_curve, vec2((clamp(v, 0.0, 1.0) * 255.0 + 0.5) / 256.0, 0.5));
  return ch < 0.5 ? t.r : (ch < 1.5 ? t.g : t.b);
}
vec3 lens(vec3 c){
  vec3 k = vec3(lut(c.r, 0.0), lut(c.g, 1.0), lut(c.b, 2.0));
  if (u_lens.z > 0.5) {
    float l = luma(k);
    vec3 t = texture2D(u_tone, vec2((l * 255.0 + 0.5) / 256.0, 0.5)).rgb;
    if (u_lens.z < 1.5) k = mix(k, t, u_lens.y);
    else k = mix(k, softLight(k, t), u_lens.y);
  }
  float L = luma(k);
  k = mix(vec3(L), k, 1.0 + u_lens.w);
  return clamp(k, 0.0, 1.0);
}
vec3 blendMode(vec3 b, vec3 s, float mode){
  if (mode < 1.5) return screenB(b, s);
  if (mode < 2.5) return b * s;
  if (mode < 3.5) return overlayB(b, s);
  return softLight(b, s);
}
vec4 compose(vec2 uv){
  vec3 b = texture2D(u_base, uv).rgb;
  vec3 c = mix(b, lens(b), u_lens.x);
  if (u_lt.y > 0.5) {
    vec3 L = u_lt.y > 3.5 && u_lt.y < 4.5 ? texture2D(u_glow, uv).rgb : texture2D(u_light, rotUV(uv, u_lt.z, u_lt.w)).rgb;
    vec3 r = (u_lt.y > 3.5 && u_lt.y < 4.5) ? screenB(c, L) : blendMode(c, L, u_lt.y > 4.5 ? 4.0 : u_lt.y);
    c = mix(c, r, u_lt.x);
  }
  if (u_tx.y > 0.5) {
    vec3 r;
    if (u_tx.y > 3.5 && u_tx.y < 4.5) {
      vec2 gp = uv * u_img / (u_gr.x * 512.0);
      vec3 n = texture2D(u_grain, gp).rgb;
      vec3 g = mix(vec3(n.r), n, u_gr.y) - 0.5;
      float mid = 1.0 - abs(luma(c) - 0.5) * 1.2;
      r = clamp(c + g * u_gr.z * (0.55 + 0.45 * mid), 0.0, 1.0);
    } else {
      vec3 T = texture2D(u_tex, rotUV(uv, u_tx.z, u_tx.w)).rgb;
      r = blendMode(c, T, u_tx.y < 1.5 ? 3.0 : (u_tx.y < 2.5 ? 2.0 : (u_tx.y < 3.5 ? 1.0 : 4.0)));
    }
    c = mix(c, r, u_tx.x);
  }
  vec4 m = effMask(uv);
  return vec4(tintMask(mix(b, c, m.r), m), 1.0);
}`);

/** Bright-pass for the Glow lighting effect. */
export const BRIGHTPASS = HEADER + `
uniform sampler2D u_tex; uniform float u_th;
void main(){ vec3 c = texture2D(u_tex, v_uv).rgb; float l = luma(c); gl_FragColor = vec4(c * smoothstep(u_th, 1.0, l) * 1.4, 1.0); }`;

/** Solid disc (loupe background). */
export const DISC = `precision highp float;
uniform vec4 u_clip; uniform vec4 u_color;
void main(){ if (distance(gl_FragCoord.xy, u_clip.xy) > u_clip.z) discard; gl_FragColor = u_color; }`;
