// Facewavee Pro — thin WebGL wrapper (works on WebGL2 and WebGL1, GLSL ES 1.00 everywhere)
//
// Orientation convention used across the whole engine:
//   * every texture stores image row 0 (top of the photo) in memory row 0;
//   * off-screen passes map v_uv.y = 0 to memory row 0, so orientation is preserved;
//   * only the on-screen vertex shaders flip Y when projecting to the canvas.

const ATTRS = { a_pos: 0, a_src: 1, a_dab: 1, a_p: 2 };

export const QUAD_VS = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main(){ v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;

/** Same quad, projected through the view transform (for drawing onto the screen). */
export const VIEW_VS = `
attribute vec2 a_pos;
uniform vec2 u_img;      // image size in image px
uniform vec3 u_view;     // scale, tx, ty (device px)
uniform vec2 u_screen;   // framebuffer size (device px)
varying vec2 v_uv;
void main(){
  vec2 uv = a_pos * 0.5 + 0.5;
  v_uv = uv;
  vec2 p = uv * u_img * u_view.x + u_view.yz;
  gl_Position = vec4(p.x / u_screen.x * 2.0 - 1.0, 1.0 - p.y / u_screen.y * 2.0, 0.0, 1.0);
}`;

export class Tex {
  constructor(glw, w, h, opts = {}) {
    this.glw = glw; const gl = glw.gl;
    this.w = w; this.h = h; this.opts = opts;
    this.id = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.id);
    const f = opts.filter === 'nearest' ? gl.NEAREST : gl.LINEAR;
    const wr = opts.wrap === 'repeat' ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
    if (opts.source) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, opts.source);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, opts.data || null);
    }
    this.fbo = null;
    if (opts.target) {
      this.fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.id, 0);
      const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Framebuffer incomplete (' + st + ')');
    }
    glw.live.add(this);
  }
  get bytes() { return this.w * this.h * 4; }
  /** Replace the contents with pixels or a DOM image source. Size may change for DOM sources. */
  upload(src) {
    const gl = this.glw.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.id);
    if (src instanceof Uint8Array || src instanceof Uint8ClampedArray) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.w, this.h, 0, gl.RGBA, gl.UNSIGNED_BYTE,
        src instanceof Uint8Array ? src : new Uint8Array(src.buffer, src.byteOffset, src.length));
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      this.w = src.width; this.h = src.height;
    }
    return this;
  }
  dispose() {
    if (!this.id) return;
    const gl = this.glw.gl;
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    gl.deleteTexture(this.id);
    this.id = null; this.fbo = null;
    this.glw.live.delete(this);
  }
}

class Program {
  constructor(glw, prog) {
    this.glw = glw; this.p = prog; const gl = glw.gl;
    this.u = {};
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(prog, i);
      const name = info.name.replace(/\[0\]$/, '');
      this.u[name] = { loc: gl.getUniformLocation(prog, info.name), type: info.type, size: info.size };
    }
  }
  use() { this.glw.gl.useProgram(this.p); return this; }
  /** Set uniforms by name; Tex values are bound to consecutive texture units. */
  set(vals) {
    const gl = this.glw.gl; let unit = 0;
    for (const k in vals) {
      const u = this.u[k]; if (!u) continue;
      const v = vals[k];
      switch (u.type) {
        case gl.SAMPLER_2D:
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, v ? v.id : null);
          gl.uniform1i(u.loc, unit); unit++; break;
        case gl.FLOAT: u.size > 1 ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, v | 0); break;
        case gl.FLOAT_MAT2: gl.uniformMatrix2fv(u.loc, false, v); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, v); break;
        default: break;
      }
    }
    return this;
  }
}

export class GLW {
  constructor(canvas) {
    this.canvas = canvas;
    const attrs = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: /[?&]pdb\b/.test(location.search), powerPreference: 'high-performance' };
    let gl = canvas.getContext('webgl2', attrs);
    this.v2 = !!gl;
    if (!gl) gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
    if (!gl) throw new Error('WebGL is not available on this device');
    this.gl = gl;
    this.live = new Set();
    this.lost = false;
    this.init();
  }
  init() {
    const gl = this.gl;
    this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.uint = this.v2 || !!gl.getExtension('OES_element_index_uint');
    const mm = this.v2 ? { MAX: gl.MAX, MIN: gl.MIN } : (e => e ? { MAX: e.MAX_EXT, MIN: e.MIN_EXT } : null)(gl.getExtension('EXT_blend_minmax'));
    this.minmax = mm;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.PACK_ALIGNMENT, 1);
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    this.progs = new Map();
    this.live.clear();
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
  }
  /** Called after a context restore: everything GPU-side must be rebuilt by the owner. */
  reset() { this.init(); }

  compile(type, src) {
    const gl = this.gl, s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      console.error(src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n'));
      throw new Error('Shader compile error: ' + log);
    }
    return s;
  }
  program(key, vs, fs) {
    if (this.progs.has(key)) return this.progs.get(key);
    const gl = this.gl, p = gl.createProgram();
    gl.attachShader(p, this.compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, this.compile(gl.FRAGMENT_SHADER, fs));
    for (const a in ATTRS) gl.bindAttribLocation(p, ATTRS[a], a);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Program link error (' + key + '): ' + gl.getProgramInfoLog(p));
    const prog = new Program(this, p);
    this.progs.set(key, prog);
    return prog;
  }
  /** Program for an off-screen full-image pass. */
  passProgram(key, fs) { return this.program('pass:' + key, QUAD_VS, fs); }
  /** Program drawing the image quad onto the screen through the view transform. */
  viewProgram(key, fs) { return this.program('view:' + key, VIEW_VS, fs); }

  tex(w, h, opts = {}) { return new Tex(this, Math.max(1, w | 0), Math.max(1, h | 0), opts); }
  target(w, h, opts = {}) { return new Tex(this, Math.max(1, w | 0), Math.max(1, h | 0), { ...opts, target: true }); }
  fromSource(src, opts = {}) { return new Tex(this, src.width, src.height, { ...opts, source: src, target: !!opts.target }); }

  bindQuad() {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2);
  }
  bindTarget(t) {
    const gl = this.gl;
    if (t) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, t.w, t.h); }
    else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); }
  }
  /** Full-screen quad pass into target (null = screen). */
  pass(prog, target, uniforms = {}, opts = {}) {
    const gl = this.gl;
    this.bindTarget(target);
    prog.use().set(uniforms);
    if (opts.blend) { gl.enable(gl.BLEND); opts.blend(gl); } else gl.disable(gl.BLEND);
    this.bindQuad();
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.BLEND);
  }
  clear(target, r = 0, g = 0, b = 0, a = 0) {
    const gl = this.gl; this.bindTarget(target);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(r, g, b, a); gl.clear(gl.COLOR_BUFFER_BIT);
  }
  read(target, x = 0, y = 0, w = target.w, h = target.h) {
    const gl = this.gl; const out = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return out;
  }
  /** Total bytes of live textures (diagnostics). */
  memory() { let b = 0; for (const t of this.live) b += t.bytes; return b; }
}
