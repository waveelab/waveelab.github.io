// Facewavee Pro — Retro display / analog effects (ported from the user's "retro editor").
// Parameters keep the editor's 0–100 scale and defaults; the shader logic follows the original,
// running as an off-screen pass at full image resolution so exports match the preview.

const S = (id, label, def, full) => ({ id, label, def, full: full || label, type: 'slider' });
const SEL = (id, label, opts, def) => ({ id, label, def, opts, type: 'select', full: label });

export const RETRO_MODULES = [
  { id: 'gel', name: 'Gel', params: [
    S('gelHue', 'Hue', 0, 'Gel Hue (Color)'), S('gelSat', 'Saturation', 100, 'Gel Saturation'), S('gelDens', 'Density', 0, 'Density (Absorption)'),
    S('gelEmit', 'Emission', 20, 'Luminous Emission'), S('gelLuma', 'Contrast Keep', 75, 'Contrast Preservation'),
    S('gelGlow', 'Edge Glow', 0, '0.3MP Edge Glow (Blue)'), S('glowBlur', 'Glow Spread', 50, 'Edge Glow Spread'), S('glowSoftness', 'Glow Softness', 0, 'Glow Pure Blur (Softness)'),
  ] },
  { id: 'ntsc', name: 'NTSC', params: [
    S('ntscCross', 'Crosstalk', 0, 'Y/C Crosstalk (Rainbow)'), S('ntscI', 'Chroma I', 100, 'Chroma Band I (Org/Cya)'), S('ntscQ', 'Chroma Q', 100, 'Chroma Band Q (Pur/Grn)'),
    S('ntscLuma', 'Luma Sharp', 100, 'Luma Bandwidth (Sharp)'), S('ntscPhase', 'Phase', 50, 'Burst Phase Shift'), S('ntscJitter', 'Jitter', 0, 'TBC Jitter (Sync Error)'),
  ] },
  { id: 'crt', name: 'CRT', params: [
    SEL('crtMaskType', 'Phosphor', [{ v: 0, n: 'Off' }, { v: 1, n: 'Aperture' }, { v: 2, n: 'Shadow' }, { v: 3, n: 'Slot' }], 0),
    S('crtMaskSize', 'Mask Scale', 50, 'Mask Scale (Grid Size)'), S('crtRes', 'Downsample', 0, 'Hardware Downsample'), S('crtBlur', 'Pixel Blur', 0, 'Phosphor Pixel Blur'),
    S('crtScan', 'Scanlines', 0, 'Adaptive Scanlines'), S('crtMaskStr', 'Mask Contrast', 70, 'Phosphor Contrast'),
    S('crtVignette', 'Vignette', 0, 'Screen Vignette (Dark Edges)'), S('crtCurve', 'Curvature', 0, 'Glass Curvature & Bezel'),
  ] },
  { id: 'led', name: 'LED', params: [
    SEL('ledType', 'Matrix', [{ v: 0, n: 'RGB' }, { v: 1, n: 'BGR' }, { v: 2, n: 'PenTile' }], 0),
    S('ledPitch', 'Resolution', 0, 'Matrix Resolution'), S('ledShape', 'Shape', 50, 'Diode Shape (Sq <> Rnd)'), S('ledGap', 'Gap', 30, 'Black Matrix Gap'),
    S('ledBlur', 'Diffusion', 0, 'Pixel Diffusion (Blur)'), S('ledSub', 'Subpixel', 0, 'Subpixel Detail'), S('ledGlow', 'Glow', 0, 'Diode Glow'),
  ] },
  { id: 'bloom', name: 'Bloom', params: [
    S('imageBlur', 'Blur', 0, 'Pure Gaussian Blur'), S('bloomInt', 'Intensity', 0, 'Diffusion Intensity'), S('bloomRad', 'Radius', 40, 'Scatter Radius'),
    S('bloomThresh', 'Threshold', 75, 'Highlight Threshold'), S('bloomFlare', 'Flare', 0, 'Anamorphic Flare (Streak)'), S('bloomHal', 'Halation', 0, 'Film Halation (Red Fringe)'),
  ] },
  { id: 'noise', name: 'Noise', params: [
    S('noiseLuma', 'Grain', 0, 'Film Grain (Luma)'), S('noiseChroma', 'Chroma', 0, 'Analog Noise (Chroma)'), S('noiseScale', 'Scale', 20, 'Grain Scale (Size)'),
    S('noiseDust', 'Dust', 0, 'Film Dust & Specks'), S('noiseScratch', 'Scratches', 0, 'Vertical Scratches'),
  ] },
  { id: 'angle', name: 'Angle', params: [
    S('angleDistort', 'Distortion', 50, 'Lens Distortion (Fisheye)'), S('angleCenterX', 'Focus X', 50, 'Distort Focus X'), S('angleCenterY', 'Focus Y', 50, 'Distort Focus Y'),
    S('angleYaw', 'Yaw', 50, 'Perspective Pan (Yaw)'), S('anglePitch', 'Pitch', 50, 'Perspective Tilt (Pitch)'), S('angleScale', 'Zoom', 0, 'Zoom Scale (Fill Edges)'),
  ] },
  { id: 'adjust', name: 'Adjust', params: [
    S('adjExpo', 'Exposure', 50, 'Film Exposure'), S('adjBright', 'Brightness', 50), S('adjCont', 'Contrast', 50), S('adjSat', 'Saturation', 50),
    S('adjSharpen', 'Sharpen', 0, 'DV Sharpening (Halo)'), S('adjLofi', 'Lo-Fi', 0, 'Lo-Fi Degradation'),
  ] },
];

export const RETRO_PARAMS = RETRO_MODULES.flatMap(m => m.params.map(p => ({ ...p, module: m.id })));

export function retroDefaults() { const o = {}; RETRO_PARAMS.forEach(p => { o[p.id] = p.def; }); return o; }
export function moduleIsDefault(mod, st) { return mod.params.every(p => st[p.id] === p.def); }
export function retroIsIdentity(st) { return RETRO_PARAMS.every(p => st[p.id] === p.def); }

/** One-tap starting points (combinations of the module parameters above). */
export const RETRO_PRESETS = [
  { id: 'none', name: 'None', set: {} },
  { id: 'vhs', name: 'VHS', set: { ntscCross: 35, ntscI: 30, ntscQ: 25, ntscLuma: 55, ntscJitter: 30, noiseLuma: 14, noiseChroma: 18, adjSat: 58, crtScan: 18 } },
  { id: 'trinitron', name: 'Trinitron', set: { crtMaskType: 1, crtMaskSize: 60, crtScan: 45, crtMaskStr: 70, crtVignette: 30, crtCurve: 25, bloomInt: 22 } },
  { id: 'arcade', name: 'Arcade', set: { crtMaskType: 2, crtRes: 55, crtScan: 60, crtMaskStr: 80, crtCurve: 45, crtVignette: 40, bloomInt: 35, bloomThresh: 60 } },
  { id: 'slot', name: 'Slot Mask', set: { crtMaskType: 3, crtMaskSize: 45, crtScan: 30, crtMaskStr: 65, crtVignette: 25, bloomInt: 18 } },
  { id: 'ledwall', name: 'LED Wall', set: { ledType: 0, ledPitch: 70, ledGap: 40, ledShape: 70, ledSub: 60, ledGlow: 30 } },
  { id: 'pentile', name: 'PenTile', set: { ledType: 2, ledPitch: 45, ledSub: 70, ledGap: 25 } },
  { id: 'dream', name: 'Dream Glow', set: { bloomInt: 45, bloomRad: 70, bloomThresh: 55, bloomHal: 25, imageBlur: 10 } },
  { id: 'halation', name: 'Halation', set: { bloomHal: 60, bloomThresh: 60, bloomRad: 50, noiseLuma: 10 } },
  { id: 'anamorph', name: 'Anamorphic', set: { bloomFlare: 70, bloomRad: 60, bloomThresh: 65, bloomInt: 20 } },
  { id: 'bluegel', name: 'Blue Gel', set: { gelHue: 62, gelDens: 45, gelEmit: 30 } },
  { id: 'redgel', name: 'Red Gel', set: { gelHue: 0, gelDens: 45, gelEmit: 25 } },
  { id: 'edgeglow', name: 'Edge Glow', set: { gelGlow: 55, glowBlur: 50 } },
  { id: 'oldfilm', name: 'Old Film', set: { noiseLuma: 30, noiseDust: 60, noiseScratch: 50, noiseScale: 30, adjSat: 35, adjCont: 55, crtVignette: 45 } },
  { id: 'fisheye', name: 'Fisheye', set: { angleDistort: 25, angleScale: 12 } },
  { id: 'lofi', name: 'Lo-Fi', set: { adjLofi: 45, adjSharpen: 30, ntscI: 60 } },
  { id: 'dvcam', name: 'DV Cam', set: { adjSharpen: 55, adjSat: 56, noiseChroma: 10, ntscQ: 70 } },
];

/** Uniform values, using the same scaling as the original editor. */
export function retroUniforms(st, time) {
  const u = { u_time: time };
  for (const p of RETRO_PARAMS) {
    const v = st[p.id];
    if (p.type === 'select') u['u_' + p.id] = v;
    else if (p.id === 'ntscPhase') u['u_' + p.id] = (v - 50) / 50;
    else u['u_' + p.id] = v / 100;
  }
  return u;
}

/** The retro pipeline as a full-image pass: v_uv.y = 0 is the top of the photo. */
export const RETRO_FS = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_res;
uniform float u_time;
uniform float u_angleDistort, u_angleCenterX, u_angleCenterY, u_angleYaw, u_anglePitch, u_angleScale;
uniform float u_adjExpo, u_adjBright, u_adjCont, u_adjSat, u_adjSharpen, u_adjLofi;
uniform float u_gelHue, u_gelSat, u_gelDens, u_gelEmit, u_gelLuma, u_gelGlow, u_glowBlur, u_glowSoftness;
uniform float u_ntscLuma, u_ntscI, u_ntscQ, u_ntscPhase, u_ntscCross, u_ntscJitter;
uniform float u_crtMaskType, u_crtMaskSize, u_crtRes, u_crtBlur, u_crtScan, u_crtMaskStr, u_crtCurve, u_crtVignette;
uniform float u_ledType, u_ledPitch, u_ledGap, u_ledSub, u_ledGlow, u_ledShape, u_ledBlur;
uniform float u_bloomInt, u_bloomRad, u_bloomThresh, u_bloomFlare, u_bloomHal, u_imageBlur;
uniform float u_noiseLuma, u_noiseChroma, u_noiseScale, u_noiseDust, u_noiseScratch;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
vec3 hsv2rgb(vec3 c) { vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0); vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www); return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y); }
float getLuma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float getI(vec3 c) { return dot(c, vec3(0.596, -0.274, -0.322)); }
float getQ(vec3 c) { return dot(c, vec3(0.211, -0.523, 0.312)); }
vec3 yiqToRgb(float y, float i, float q) { return vec3(y + 0.956 * i + 0.621 * q, y - 0.272 * i - 0.647 * q, y - 1.106 * i + 1.703 * q); }

vec3 safeBlur(vec2 uv, float rad) {
  vec2 px = 1.0 / max(u_res, vec2(1.0)); vec3 c = vec3(0.0);
  c += texture2D(u_tex, uv + vec2(0.0, 1.0) * rad * px).rgb; c += texture2D(u_tex, uv + vec2(0.707, 0.707) * rad * px).rgb;
  c += texture2D(u_tex, uv + vec2(1.0, 0.0) * rad * px).rgb; c += texture2D(u_tex, uv + vec2(0.707, -0.707) * rad * px).rgb;
  c += texture2D(u_tex, uv + vec2(0.0, -1.0) * rad * px).rgb; c += texture2D(u_tex, uv + vec2(-0.707, -0.707) * rad * px).rgb;
  c += texture2D(u_tex, uv + vec2(-1.0, 0.0) * rad * px).rgb; c += texture2D(u_tex, uv + vec2(-0.707, 0.707) * rad * px).rgb;
  return c * 0.125;
}

void main() {
  vec2 safeRes = max(u_res, vec2(1.0));
  float aspect = safeRes.x / safeRes.y;
  vec2 uv = v_uv;

  // --- ANGLE: lens / perspective ---
  vec2 cUv = uv - 0.5;
  cUv.x *= aspect;
  float scale = mix(1.0, 0.15, u_angleScale);
  cUv *= scale;
  float pitch = (u_anglePitch - 0.5) * 2.5;
  float yaw = -(u_angleYaw - 0.5) * 2.5;
  vec3 p3d = vec3(cUv, 0.0);
  float yRot = p3d.y * cos(pitch) - p3d.z * sin(pitch);
  float zRot = p3d.y * sin(pitch) + p3d.z * cos(pitch);
  p3d.y = yRot; p3d.z = zRot;
  float xRot = p3d.x * cos(yaw) + p3d.z * sin(yaw);
  zRot = -p3d.x * sin(yaw) + p3d.z * cos(yaw);
  p3d.x = xRot; p3d.z = zRot;
  float focalLength = 1.2;
  float zDepth = max(focalLength + p3d.z, 0.001);
  cUv = p3d.xy * (focalLength / zDepth);
  vec2 distCenter = vec2((u_angleCenterX - 0.5) * aspect * 2.0, (u_angleCenterY - 0.5) * 2.0);
  float distort = -(u_angleDistort - 0.5) * 4.0;
  cUv -= distCenter;
  float r2 = dot(cUv, cUv);
  cUv *= 1.0 + distort * r2 + (distort * 0.25) * r2 * r2;
  cUv += distCenter;
  cUv.x /= aspect;
  uv = cUv + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }

  vec2 crtUv = uv;
  float safeTime = mod(u_time, 100.0) + 1.0;
  if (u_crtCurve > 0.0) {
    vec2 dc = uv - 0.5; crtUv += dc * dot(dc, dc) * (u_crtCurve * 0.5);
    if (abs(crtUv.x - 0.5) > 0.5 || abs(crtUv.y - 0.5) > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  }
  if (u_ntscJitter > 0.0) {
    float j = noise(vec2(safeTime * 20.0, crtUv.y * 10.0)) - 0.5;
    crtUv.x += j * u_ntscJitter * 0.03 * step(0.9, hash(vec2(safeTime, crtUv.y)));
  }

  vec2 sampleUv = crtUv; vec2 grid = vec2(0.0); float pxCount = 0.0;
  if (u_ledPitch > 0.0) { pxCount = max(20.0, 500.0 - u_ledPitch * 480.0); }
  else if (u_crtRes > 0.0) { pxCount = max(50.0, 1000.0 - u_crtRes * 950.0); }
  if (pxCount > 0.0) {
    vec2 pxSize = vec2(pxCount * (safeRes.x / safeRes.y), pxCount);
    sampleUv = floor(sampleUv * pxSize) / pxSize;
    grid = fract(crtUv * pxSize);
  }

  vec3 rawCol = texture2D(u_tex, sampleUv).rgb;
  vec2 px = 1.0 / safeRes;

  // --- ADJUST ---
  if (u_imageBlur > 0.0) rawCol = mix(rawCol, safeBlur(sampleUv, mix(2.0, 24.0, u_imageBlur)), u_imageBlur);
  if (u_adjSharpen > 0.0) {
    vec3 pBlurCol = safeBlur(sampleUv, mix(1.0, 4.0, u_adjSharpen));
    vec3 diff = rawCol - pBlurCol;
    rawCol = clamp(rawCol + diff * u_adjSharpen * 6.0, 0.0, 1.0);
  }
  float expMap = (u_adjExpo - 0.5) * 4.0;
  rawCol *= exp2(expMap);
  rawCol += (u_adjBright - 0.5) * 1.5;
  if (u_adjCont != 0.5) {
    float cp = (u_adjCont - 0.5) * 2.0;
    if (cp > 0.0) rawCol = mix(rawCol, smoothstep(0.0, 1.0, rawCol), cp);
    else rawCol = mix(rawCol, (rawCol - 0.5) * 0.5 + 0.5, -cp);
  }
  float satLuma = dot(rawCol, vec3(0.299, 0.587, 0.114));
  rawCol = mix(vec3(satLuma), rawCol, u_adjSat * 2.0);
  if (u_adjLofi > 0.0) {
    float steps = mix(256.0, 4.0, u_adjLofi);
    rawCol = floor(rawCol * steps) / steps;
    vec3 lofiWash = vec3(0.08, 0.03, 0.12) * u_adjLofi;
    vec3 lofiTint = vec3(1.0, 0.95, 0.85);
    rawCol = mix(rawCol, lofiTint, u_adjLofi * 0.15 * satLuma);
    rawCol += max(vec3(0.0), 1.0 - rawCol) * lofiWash;
  }
  vec3 col = clamp(rawCol, 0.0, 1.0);

  // --- GEL & EDGE GLOW ---
  if (u_gelDens > 0.0) {
    vec3 targetCol = hsv2rgb(vec3(u_gelHue, u_gelSat, 1.0)); float luma = getLuma(col);
    vec3 absorb = exp((targetCol - 1.0) * (u_gelDens * 4.0)); vec3 filtered = col * absorb;
    filtered = mix(filtered, normalize(filtered + 0.001) * luma, u_gelLuma);
    vec3 emission = targetCol * (u_gelEmit * 2.0) * luma * u_gelDens;
    col = clamp(filtered + emission, 0.0, 1.0);
  }
  if (u_gelGlow > 0.0) {
    float blurRad = mix(4.0, 60.0, u_glowBlur);
    vec3 bCol = safeBlur(sampleUv, blurRad);
    float origL = getLuma(col);
    if (u_glowSoftness > 0.0) {
      vec3 softCol = safeBlur(sampleUv, u_glowSoftness * 25.0);
      origL = mix(origL, getLuma(softCol), u_glowSoftness);
    }
    float blurL = getLuma(bCol);
    float fringe = smoothstep(0.01, 0.3 + u_glowSoftness * 0.4, blurL - origL);
    vec3 fringeCol = hsv2rgb(vec3(0.66, 0.9, 1.0));
    vec3 glowEmission = fringeCol * bCol * fringe * u_gelGlow * 3.5;
    vec3 baseBloom = bCol * u_gelGlow * 0.3;
    col = clamp(col + glowEmission + baseBloom, 0.0, 1.0);
  }

  // --- NTSC ---
  if (u_ntscLuma < 1.0 || u_ntscI < 1.0 || u_ntscQ < 1.0 || u_ntscPhase != 0.0 || u_ntscCross > 0.0) {
    float y = getLuma(col); float i = getI(col); float q = getQ(col);
    if (u_ntscCross > 0.0) {
      float yRight = getLuma(texture2D(u_tex, sampleUv + vec2(px.x * 3.0, 0.0)).rgb);
      float edge = y - yRight; float rainbow = edge * u_ntscCross * 15.0;
      i += sin(sampleUv.x * safeRes.x * 0.8 + safeTime * 20.0) * rainbow;
      q += cos(sampleUv.x * safeRes.x * 0.8 + safeTime * 20.0) * rainbow;
    }
    if (u_ntscLuma < 1.0) {
      float b = (1.0 - u_ntscLuma) * 15.0 * px.x;
      y = y * 0.5 + (getLuma(texture2D(u_tex, sampleUv - vec2(b, 0.0)).rgb) + getLuma(texture2D(u_tex, sampleUv + vec2(b, 0.0)).rgb)) * 0.25;
    }
    if (u_ntscI < 1.0) {
      float sp = (1.0 - u_ntscI) * 40.0 * px.x;
      i = i * 0.5 + (getI(texture2D(u_tex, sampleUv - vec2(sp, 0.0)).rgb) + getI(texture2D(u_tex, sampleUv + vec2(sp, 0.0)).rgb)) * 0.25;
    }
    if (u_ntscQ < 1.0) {
      float sp = (1.0 - u_ntscQ) * 60.0 * px.x;
      q = q * 0.5 + (getQ(texture2D(u_tex, sampleUv - vec2(sp, 0.0)).rgb) + getQ(texture2D(u_tex, sampleUv + vec2(sp, 0.0)).rgb)) * 0.25;
    }
    if (u_ntscPhase != 0.0) {
      float ang = u_ntscPhase * 3.1415;
      float nI = i * cos(ang) - q * sin(ang); float nQ = i * sin(ang) + q * cos(ang);
      i = nI; q = nQ;
    }
    col = clamp(yiqToRgb(y, i, q), 0.0, 1.0);
  }

  // --- BLOOM & HALATION ---
  if (u_bloomInt > 0.0 || u_bloomHal > 0.0) {
    vec3 bCol = safeBlur(sampleUv, mix(10.0, 60.0, max(u_bloomRad, u_bloomHal)));
    vec3 t = vec3(u_bloomThresh);
    if (u_bloomInt > 0.0) {
      vec3 high = max(bCol - t, vec3(0.0)) / max(1.0 - u_bloomThresh, 0.0001);
      col += high * u_bloomInt * 2.0;
    }
    if (u_bloomHal > 0.0) {
      vec3 hal = max(bCol - vec3(u_bloomThresh * 0.8), vec3(0.0));
      col += hal * vec3(1.0, 0.1, 0.0) * u_bloomHal * 1.5;
    }
  }
  if (u_bloomFlare > 0.0) {
    vec3 flare = vec3(0.0); vec3 t = vec3(u_bloomThresh);
    flare += max(texture2D(u_tex, sampleUv + vec2(u_bloomRad * 16.0 * px.x, 0.0)).rgb - t, vec3(0.0)) * 0.15;
    flare += max(texture2D(u_tex, sampleUv + vec2(u_bloomRad * 8.0 * px.x, 0.0)).rgb - t, vec3(0.0)) * 0.35;
    flare += max(texture2D(u_tex, sampleUv - vec2(u_bloomRad * 8.0 * px.x, 0.0)).rgb - t, vec3(0.0)) * 0.35;
    flare += max(texture2D(u_tex, sampleUv - vec2(u_bloomRad * 16.0 * px.x, 0.0)).rgb - t, vec3(0.0)) * 0.15;
    col += flare * u_bloomFlare * vec3(0.1, 0.4, 1.0);
  }

  // --- LED & CRT masks ---
  float baseLuma = getLuma(col);
  if (u_ledPitch > 0.0) {
    vec2 sub = abs(grid - 0.5) * 2.0;
    float shapeDist = mix(max(sub.x, sub.y), length(sub), u_ledShape);
    float edgeSoft = u_ledBlur * 1.5;
    if (u_ledType > 1.5) {
      float diodeMask = smoothstep(1.3 + u_ledBlur, 1.3 - u_ledGap * 0.5 - edgeSoft, sub.x + sub.y);
      col *= mix(vec3(0.05), vec3(1.0), diodeMask);
      if (u_ledSub > 0.0) {
        vec3 ledMask = vec3(0.0);
        float row = mod(floor(crtUv.y * safeRes.y / pxCount), 2.0);
        if (row < 1.0) { if (grid.x < 0.5) ledMask = vec3(1.0, 0.0, 0.0); else ledMask = vec3(0.0, 1.0, 0.0); }
        else { if (grid.x < 0.5) ledMask = vec3(0.0, 0.0, 1.0); else ledMask = vec3(0.0, 1.0, 0.0); }
        ledMask = mix(ledMask, vec3(1.0), u_ledBlur * 0.8);
        col *= mix(vec3(1.0), ledMask * 2.2, u_ledSub);
      }
    } else {
      float diodeMask = smoothstep(1.0 + u_ledBlur, 1.0 - u_ledGap * 0.5 - edgeSoft, shapeDist);
      col *= mix(vec3(0.05), vec3(1.0), diodeMask);
      if (u_ledSub > 0.0) {
        vec3 ledMask = vec3(1.0);
        if (u_ledType < 0.5) { if (grid.x < 0.33) ledMask = vec3(1.0, 0.0, 0.0); else if (grid.x < 0.66) ledMask = vec3(0.0, 1.0, 0.0); else ledMask = vec3(0.0, 0.0, 1.0); }
        else { if (grid.x < 0.33) ledMask = vec3(0.0, 0.0, 1.0); else if (grid.x < 0.66) ledMask = vec3(0.0, 1.0, 0.0); else ledMask = vec3(1.0, 0.0, 0.0); }
        ledMask = mix(ledMask, vec3(1.0), u_ledBlur * 0.8);
        col *= mix(vec3(1.0), ledMask * 2.2, u_ledSub);
      }
    }
    // diode glow: light bleeding from lit diodes into the black matrix
    if (u_ledGlow > 0.0) col += safeBlur(sampleUv, mix(3.0, 14.0, u_ledGlow)) * u_ledGlow * 0.45;
  }

  if (u_crtMaskType > 0.0 || u_crtScan > 0.0 || u_crtVignette > 0.0 || u_crtBlur > 0.0) {
    if (u_crtBlur > 0.0) col = mix(col, safeBlur(sampleUv, u_crtBlur * 12.0), u_crtBlur);
    if (u_crtScan > 0.0) {
      float scanScale = mix(3.0, 0.2, u_crtMaskSize);
      float s = sin(crtUv.y * safeRes.y * scanScale * 3.1415);
      float weight = mix(0.9, 0.15, baseLuma * baseLuma);
      col *= mix(1.0, s * 0.5 + 0.5, u_crtScan * weight);
    }
    if (u_crtMaskStr > 0.0 && u_crtMaskType > 0.0) {
      float maskScale = mix(3.0, 0.2, u_crtMaskSize);
      vec2 frag = uv * safeRes * maskScale; vec3 mask = vec3(1.0);
      float x = mod(frag.x, 3.0); float y = mod(frag.y, 3.0);
      if (u_crtMaskType < 1.5) { if (x < 1.0) mask = vec3(1.0, 0.2, 0.2); else if (x < 2.0) mask = vec3(0.2, 1.0, 0.2); else mask = vec3(0.2, 0.2, 1.0); }
      else if (u_crtMaskType < 2.5) { if (y < 1.5) { if (x < 1.0) mask = vec3(1.0, 0.2, 0.2); else if (x < 2.0) mask = vec3(0.2, 1.0, 0.2); else mask = vec3(0.2, 0.2, 1.0); } else { if (x < 1.5) mask = vec3(0.2, 1.0, 0.2); else if (x < 2.5) mask = vec3(0.2, 0.2, 1.0); else mask = vec3(1.0, 0.2, 0.2); } }
      else { float xOff = mod(frag.x + mod(floor(frag.y / 3.0), 2.0) * 1.5, 3.0); if (xOff < 1.0) mask = vec3(1.0, 0.3, 0.3); else if (xOff < 2.0) mask = vec3(0.3, 1.0, 0.3); else mask = vec3(0.3, 0.3, 1.0); if (mod(frag.y, 9.0) < 1.0) mask *= 0.5; }
      col *= mix(vec3(1.0), mask, u_crtMaskStr);
    }
    if (u_crtVignette > 0.0) {
      vec2 dc = crtUv - 0.5; float dist = dot(dc, dc);
      float vig = 1.0 - smoothstep(0.1, 0.5, dist);
      col *= mix(1.0, vig, u_crtVignette);
    }
  }

  // --- NOISE (fixed seed so the export matches the preview) ---
  if (u_noiseScale > 0.0 || u_noiseDust > 0.0 || u_noiseScratch > 0.0) {
    vec2 nUv = crtUv * mix(1.0, 4.0, u_noiseScale);
    if (u_noiseLuma > 0.0 || u_noiseChroma > 0.0) {
      float n = hash(nUv * safeTime) - 0.5;
      col += n * u_noiseLuma * 0.4;
      if (u_noiseChroma > 0.0) {
        vec3 cn = vec3(hash(nUv * safeTime * 1.1), hash(nUv * safeTime * 1.2), hash(nUv * safeTime * 1.3)) - 0.5;
        col += cn * u_noiseChroma * 0.4;
      }
    }
    if (u_noiseDust > 0.0) {
      float d = step(0.999 - u_noiseDust * 0.005, hash(nUv + safeTime));
      col += d; col -= d * 2.0 * step(0.5, hash(nUv - safeTime));
    }
    if (u_noiseScratch > 0.0) {
      float line = step(0.999 - u_noiseScratch * 0.005, hash(vec2(nUv.x, floor(safeTime * 5.0))));
      col += line * 0.4 * max(0.0, sin(crtUv.y * 10.0 + safeTime));
    }
  }
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;
