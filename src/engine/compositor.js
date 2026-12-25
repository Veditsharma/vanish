var VERT = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
var BASE_FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uLive, uPlate, uMask;
uniform int uMode; uniform vec3 uGain; uniform float uTime, uGrain;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
void main() {
  vec3 live = texture(uLive, uv).rgb;
  vec3 plate = texture(uPlate, uv).rgb;
  float g = (hash(gl_FragCoord.xy) - 0.5) * uGrain;
  if (uMode == 2) { o = vec4(clamp(plate + g, 0.0, 1.0), 1.0); return; }
  if (uMode == 1) {
    float m = smoothstep(0.2, 0.8, texture(uMask, uv).r);
    vec3 fill = clamp(plate * uGain + g, 0.0, 1.0);
    o = vec4(mix(live, fill, m), 1.0); return;
  }
  o = vec4(live, 1.0);
}`;
var SNAP_COMMON = `
const float L = 0.5;                          // how long a grain lives, in animation units
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float tau(vec2 cid, float dir, vec2 grid) {
  float x = (cid.x + 0.5) / grid.x; x = dir > 0.0 ? x : 1.0 - x;
  return clamp(0.55 * x + 0.45 * hash(cid), 0.001, 0.9999);
}`;
var STATUE_FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uSnap, uSnapMask;
uniform float uP, uDir; uniform vec2 uGrid;
${SNAP_COMMON}
void main() {
  vec2 cid = vec2(floor(uv.x * uGrid.x), floor((1.0 - uv.y) * uGrid.y));
  if (!(uP * (1.0 + L) < tau(cid, uDir, uGrid))) discard;      // this cell already crumbled
  float a = smoothstep(0.3, 0.7, texture(uSnapMask, uv).r);
  if (a <= 0.0) discard;
  o = vec4(texture(uSnap, uv).rgb, a);
}`;
var DUST_VERT = `#version 300 es
precision highp float;
uniform sampler2D uSnap, uSnapMask;
uniform float uP, uDir, uPx; uniform vec2 uGrid;
out vec3 vCol; out float vA; out float vU;
${SNAP_COMMON}
void main() {
  int gx = int(uGrid.x);
  vec2 cid = vec2(float(gl_VertexID % gx), float(gl_VertexID / gx));
  vec2 uv0 = vec2((cid.x + 0.5) / uGrid.x, 1.0 - (cid.y + 0.5) / uGrid.y);
  float u = (uP * (1.0 + L) - tau(cid, uDir, uGrid)) / L;      // 0 = just crumbled, 1 = gone
  gl_PointSize = 1.0; vCol = vec3(0.0); vA = 0.0; vU = 0.0;
  if (texture(uSnapMask, uv0).r < 0.5 || u <= 0.0 || u >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float r1 = hash(cid), r2 = hash(cid + 17.3), r3 = hash(cid + 91.7);
  vec2 dir = normalize(vec2(uDir, 0.25) + (vec2(r1, r2) - 0.5) * 1.4);
  vec2 d = dir * (0.18 + 0.45 * r3) * pow(u, 1.4);
  d += vec2(sin(u * 6.0 + r1 * 6.28), cos(u * 5.0 + r2 * 6.28)) * 0.015 * u;   // wobble
  d.y += 0.08 * u * u;                                                          // dust rises
  gl_Position = vec4((uv0 + d) * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = mix(5.0, 2.0, u) * uPx;
  vec3 c = texture(uSnap, uv0).rgb;
  vCol = mix(c, vec3(dot(c, vec3(0.299, 0.587, 0.114)) * 0.85), u * 0.6);       // fades to ash
  vA = 1.0 - smoothstep(0.55, 1.0, u); vU = u;
}`;
var DUST_FRAG = `#version 300 es
precision highp float;
in vec3 vCol; in float vA; in float vU; out vec4 o;
void main() {
  if (vU > 0.1 && length(gl_PointCoord - 0.5) > 0.5) discard;   // square at first (matches the statue), round later
  o = vec4(vCol, vA);
}`;
class Compositor {
  constructor(w2, h2) {
    this.w = w2;
    this.h = h2;
    this.canvas = new OffscreenCanvas(w2, h2);
    this.canvas.addEventListener('webglcontextlost', (e2) => {
      e2.preventDefault();
      this.lost = true;
      this.snapValid = false;
      this.onLost?.();
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.init();
      this.lost = false;
    });
    this.init();
  }
  canvas;
  lost = false;
  snapValid = false;
  gl;
  progs;
  tex;
  plateData = null;
  onLost;
  compile(vert, frag) {
    let gl = this.gl;
    let sh = (type, src) => {
      let s2 = gl.createShader(type);
      gl.shaderSource(s2, src);
      gl.compileShader(s2);
      if (!gl.getShaderParameter(s2, gl.COMPILE_STATUS)) {
        throw new Error('shader: ' + gl.getShaderInfoLog(s2));
      }
      return s2;
    };
    let p2 = gl.createProgram();
    gl.attachShader(p2, sh(gl.VERTEX_SHADER, vert));
    gl.attachShader(p2, sh(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(p2);
    if (!gl.getProgramParameter(p2, gl.LINK_STATUS)) {
      throw new Error('link: ' + gl.getProgramInfoLog(p2));
    }
    return p2;
  }
  u(p2, n2) {
    return this.gl.getUniformLocation(p2, n2);
  }
  init() {
    let gl = this.canvas.getContext('webgl2', {
      premultipliedAlpha: false,
      antialias: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      throw new Error('webgl2 unavailable');
    }
    this.gl = gl;
    this.snapValid = false;
    this.progs = {
      base: this.compile(VERT, BASE_FRAG),
      statue: this.compile(VERT, STATUE_FRAG),
      dust: this.compile(DUST_VERT, DUST_FRAG),
    };
    let mk = (unit) => {
      let t2 = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t2);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t2;
    };
    this.tex = {
      live: mk(0),
      plate: mk(1),
      mask: mk(2),
      snap: mk(3),
      snapMask: mk(4),
    };
    let bind = (p2, names) => {
      gl.useProgram(p2);
      for (let [n2, unit] of Object.entries(names)) {
        gl.uniform1i(this.u(p2, n2), unit);
      }
    };
    bind(this.progs.base, {
      uLive: 0,
      uPlate: 1,
      uMask: 2,
    });
    bind(this.progs.statue, {
      uSnap: 3,
      uSnapMask: 4,
    });
    bind(this.progs.dust, {
      uSnap: 3,
      uSnapMask: 4,
    });
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.viewport(0, 0, this.w, this.h);
    if (this.plateData) {
      this.setPlate(this.plateData);
    }
  }
  setPlate(img) {
    this.plateData = img;
    let gl = this.gl;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.plate);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  }
  /** Freeze the current person (live frame + mask) as the "statue" that will crumble or assemble. */
  setSnapshot(live, mask) {
    let gl = this.gl;
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.snap);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, live);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.snapMask);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 320, 180, 0, gl.RED, gl.UNSIGNED_BYTE, mask);
    this.snapValid = true;
  }
  draw(live, mask, mode, gain, timeSec, grain) {
    let gl = this.gl;
    let p2 = this.progs.base;
    if (this.lost || gl.isContextLost()) {
      throw new Error('webgl context lost');
    }
    gl.useProgram(p2);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.live);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, live);
    if (mask) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.tex.mask);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 320, 180, 0, gl.RED, gl.UNSIGNED_BYTE, mask);
    }
    gl.uniform1i(this.u(p2, 'uMode'), mode);
    gl.uniform3f(this.u(p2, 'uGain'), gain[0], gain[1], gain[2]);
    gl.uniform1f(this.u(p2, 'uTime'), timeSec % 100);
    gl.uniform1f(this.u(p2, 'uGrain'), grain);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** Draw the snap on top of the base pass. P: 0 = person intact, 1 = fully turned to dust. dir: sweep side (+1 / -1). */
  drawSnap(P2, dir) {
    let gl = this.gl;
    if (this.lost || gl.isContextLost() || !this.snapValid) {
      throw new Error('snap unavailable');
    }
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
    let set = (p2) => {
      gl.useProgram(p2);
      gl.uniform1f(this.u(p2, 'uP'), P2);
      gl.uniform1f(this.u(p2, 'uDir'), dir);
      gl.uniform2f(this.u(p2, 'uGrid'), 320, 180);
    };
    set(this.progs.statue);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    set(this.progs.dust);
    gl.uniform1f(this.u(this.progs.dust, 'uPx'), this.w / 1280);
    gl.drawArrays(gl.POINTS, 0, 57600);
    gl.disable(gl.BLEND);
  }
};

export { Compositor };
