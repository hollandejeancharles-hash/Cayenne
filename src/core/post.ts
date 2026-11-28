// Post-traitement WebGL2 : la scène pixel art, sa carte de lumière et son calque lumineux sont
// assemblés en haute dynamique (les lumières fortes peuvent surexposer), puis viennent les effets
// haute définition (particules teintées de l'atlas, en additif ou en fondu), un bloom à plusieurs
// niveaux, des traînées anamorphiques et des rais de lumière, et une dernière passe : distorsion
// des ondes de choc et de la chaleur, aberration chromatique, flou radial, flou de bascule
// (« tilt-shift ») en haut et en bas, courbe douce des hautes lumières, étalonnage, brume,
// vignette et grain. Si WebGL2 manque, le moteur garde l'assemblage en Canvas 2D.

const FS_HEAD = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 o;
`;

const VS_FULL = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** Assemblage : pixel art au plus proche, lumière et calque lumineux lissés. */
const FS_COMPOSE = `${FS_HEAD}
uniform sampler2D uScene, uLight, uGlow;
uniform vec2 uRes, uSceneSize, uLightSize, uFrac;
uniform float uScale, uLightDiv, uHdr, uGlowK;
void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 st = (px + uFrac) / uScale;
  vec3 sc = texture(uScene, (floor(st) + 0.5) / uSceneSize).rgb;
  vec3 li = texture(uLight, px / (uScale * uLightDiv) / uLightSize).rgb;
  vec3 gw = texture(uGlow, st / uSceneSize).rgb;
  float lum = dot(li, vec3(0.299, 0.587, 0.114));
  // Les lumières fortes surexposent ce qu'elles touchent (c'est ce qui nourrit le bloom).
  vec3 lit = sc * li * (1.0 + uHdr * smoothstep(0.8, 1.0, lum));
  o = vec4(lit + gw * uGlowK, 1.0);
}`;

/** Effets haute définition : cases de l'atlas teintées ; `add` = 1 additif, 0 fondu. */
const VS_SPRITE = `#version 300 es
in vec2 aPos;
in vec2 aUv;
in vec4 aCol;
in float aAdd;
uniform vec2 uRes;
out vec2 vUv;
out vec4 vCol;
out float vAdd;
void main() {
  vUv = aUv;
  vCol = aCol;
  vAdd = aAdd;
  vec2 c = aPos / uRes * 2.0 - 1.0;
  gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
}`;
const FS_SPRITE = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vCol;
in float vAdd;
uniform sampler2D uAtlas;
out vec4 o;
void main() {
  float m = texture(uAtlas, vUv).r * vCol.a;
  o = vec4(vCol.rgb * m, m * (1.0 - vAdd));
}`;

/** Seuil doux du bloom, moyenne pondérée de Karis (un point isolé très clair ne scintille pas). */
const FS_PREFILTER = `${FS_HEAD}
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uThr, uKnee;
vec4 k(vec2 p) { vec3 c = texture(uSrc, p).rgb; float w = 1.0 / (1.0 + max(c.r, max(c.g, c.b))); return vec4(c * w, w); }
void main() {
  vec4 s = k(uv + uTexel * vec2(-1.0, -1.0)) + k(uv + uTexel * vec2(1.0, -1.0)) + k(uv + uTexel * vec2(-1.0, 1.0)) + k(uv + uTexel * vec2(1.0, 1.0));
  vec3 c = s.rgb / s.a;
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThr + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  o = vec4(c * max(soft, br - uThr) / max(br, 1e-4), 1.0);
}`;

/** Réduction et agrandissement « dual filter » (Kawase) : un flou large pour très peu d'échantillons. */
const FS_DOWN = `${FS_HEAD}
uniform sampler2D uSrc;
uniform vec2 uTexel;
void main() {
  vec2 h = uTexel * 0.5;
  vec3 s = texture(uSrc, uv).rgb * 4.0;
  s += texture(uSrc, uv - h).rgb + texture(uSrc, uv + h).rgb;
  s += texture(uSrc, uv + vec2(h.x, -h.y)).rgb + texture(uSrc, uv - vec2(h.x, -h.y)).rgb;
  o = vec4(s / 8.0, 1.0);
}`;
const FS_UP = `${FS_HEAD}
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uGain;
void main() {
  vec2 h = uTexel * 0.5;
  vec3 s = texture(uSrc, uv + vec2(-h.x * 2.0, 0.0)).rgb + texture(uSrc, uv + vec2(h.x * 2.0, 0.0)).rgb;
  s += texture(uSrc, uv + vec2(0.0, h.y * 2.0)).rgb + texture(uSrc, uv + vec2(0.0, -h.y * 2.0)).rgb;
  s += (texture(uSrc, uv + vec2(-h.x, h.y)).rgb + texture(uSrc, uv + vec2(h.x, h.y)).rgb) * 2.0;
  s += (texture(uSrc, uv + vec2(h.x, -h.y)).rgb + texture(uSrc, uv + vec2(-h.x, -h.y)).rgb) * 2.0;
  o = vec4(s / 12.0 * uGain, 1.0);
}`;

/** Flou d'un seul côté (traînées anamorphiques : horizontal, de plus en plus large). */
const FS_LINE = `${FS_HEAD}
uniform sampler2D uSrc;
uniform vec2 uStep;
void main() {
  vec3 s = texture(uSrc, uv).rgb * 0.22;
  s += (texture(uSrc, uv + uStep).rgb + texture(uSrc, uv - uStep).rgb) * 0.18;
  s += (texture(uSrc, uv + uStep * 2.0).rgb + texture(uSrc, uv - uStep * 2.0).rgb) * 0.13;
  s += (texture(uSrc, uv + uStep * 3.0).rgb + texture(uSrc, uv - uStep * 3.0).rgb) * 0.08;
  o = vec4(s, 1.0);
}`;

/** Copie réduite sans seuil (le flou de bascule part de l'image entière). */
const FS_COPY = `${FS_HEAD}
uniform sampler2D uSrc;
void main() { o = vec4(texture(uSrc, uv).rgb, 1.0); }`;

const MAX_SHOCKS = 8;

const FS_FINAL = `${FS_HEAD}
uniform sampler2D uA, uBloom, uStreak, uBlur;
uniform vec2 uRes;
uniform float uTime;
uniform vec4 uShock[${MAX_SHOCKS}];
uniform int uShockN;
uniform float uHeat, uCA, uZoom, uBloomK, uStreakK, uTilt, uRays, uFocus, uVig, uGrain, uSat, uContrast;
uniform vec2 uZoomC, uRayDir;
uniform vec3 uBloomTint, uStreakTint, uLift, uGain, uVigCol;
uniform vec4 uFlash, uFogTop, uFogBot;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 shoulder(vec3 c) { vec3 x = max(c - 0.78, 0.0); return min(c, vec3(0.78)) + x / (1.0 + x / 0.3); }

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 off = vec2(0.0);
  float edge = 0.0;
  for (int i = 0; i < ${MAX_SHOCKS}; i++) {
    if (i >= uShockN) break;
    vec4 s = uShock[i];
    vec2 d = px - s.xy;
    float r = length(d);
    float w = max(10.0, s.z * 0.16);
    float x = (r - s.z) / w;
    float band = exp(-x * x) * s.w;
    off -= d / max(r, 1.0) * band * w * 0.55;
    edge += band;
  }
  if (uHeat > 0.0) {
    float y = px.y / uRes.y;
    float k = uHeat * (0.35 + 0.65 * (1.0 - y));
    off += vec2(sin(px.y * 0.045 + uTime * 2.7) + sin(px.y * 0.11 - uTime * 4.1) * 0.5, cos(px.x * 0.03 + uTime * 1.9)) * k * uRes.y * 0.0016;
  }
  vec2 q = (px + off) / uRes;
  vec2 dc = q - 0.5;
  float ca = uCA + edge * 0.006;
  vec2 cad = dc * ca * (0.4 + dot(dc, dc) * 2.4);
  vec3 col;
  if (uZoom > 0.001) {
    vec3 acc = vec3(0.0);
    vec2 zd = (q - uZoomC) * uZoom * 0.06;
    for (int i = 0; i < 10; i++) {
      float t = float(i) / 9.0;
      vec2 p = q - zd * t;
      acc += vec3(texture(uA, p + cad).r, texture(uA, p).g, texture(uA, p - cad).b);
    }
    col = acc / 10.0;
  } else {
    col = vec3(texture(uA, q + cad).r, texture(uA, q).g, texture(uA, q - cad).b);
  }
  // Flou de bascule : haut et bas de l'image, comme une maquette vue de près.
  if (uTilt > 0.0) {
    float t = smoothstep(0.56, 1.0, abs(q.y - 0.5) * 2.0) * uTilt;
    col = mix(col, texture(uBlur, q).rgb, t);
  }
  vec3 bloom = texture(uBloom, q).rgb;
  col += bloom * uBloomK * uBloomTint;
  col += texture(uStreak, q).rgb * uStreakK * uStreakTint;
  if (uRays > 0.0) {
    vec3 acc = vec3(0.0);
    float wsum = 0.0;
    for (int i = 1; i <= 12; i++) {
      float t = float(i) / 12.0;
      float w = (1.0 - t) * (1.0 - t);
      acc += texture(uBloom, q - uRayDir * t * 0.22).rgb * w;
      wsum += w;
    }
    col += acc / wsum * uRays;
  }
  col = shoulder(col);
  // Étalonnage de la terre : ombres teintées, hautes lumières teintées, saturation, contraste.
  col = col * uGain + uLift * (1.0 - col);
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, uSat);
  col = (col - 0.5) * uContrast + 0.5;
  // Ralenti de l'esquive parfaite : le monde se fige, froid et désaturé.
  if (uFocus > 0.0) {
    float fl = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(col, vec3(fl) * vec3(0.8, 0.93, 1.15), uFocus * 0.45);
  }
  col += uFlash.rgb * uFlash.a;
  float fy = 1.0 - gl_FragCoord.y / uRes.y;
  col = mix(col, uFogTop.rgb, uFogTop.a * (1.0 - smoothstep(0.0, 0.3, fy)));
  col = mix(col, uFogBot.rgb, uFogBot.a * smoothstep(0.78, 1.0, fy));
  vec2 vq = (gl_FragCoord.xy / uRes - 0.5) * 2.0;
  float vr = length(vq) / 1.4142;
  float v = smoothstep(0.45, 1.0, vr);
  col = mix(col, uVigCol, clamp(v * v * 0.95 * uVig + uFocus * v * 0.35, 0.0, 0.9));
  float n = hash(gl_FragCoord.xy + fract(uTime * 7.3) * 91.0) - 0.5;
  col += n * (uGrain + 1.5 / 255.0);
  o = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

/** Réglages d'une image (tout ce qui change d'une terre ou d'un instant à l'autre). */
export interface PostFrame {
  /** Surexposition des lumières fortes, gain du calque lumineux. */
  hdr: number;
  glow: number;
  bloom: number;
  bloomTint: [number, number, number];
  threshold: number;
  streak: number;
  streakTint: [number, number, number];
  rays: number;
  rayDir: [number, number];
  tilt: number;
  heat: number;
  ca: number;
  zoom: number;
  zoomC: [number, number];
  focus: number;
  flash: [number, number, number, number];
  lift: [number, number, number];
  gain: [number, number, number];
  sat: number;
  contrast: number;
  fogTop: [number, number, number, number];
  fogBot: [number, number, number, number];
  vignette: number;
  vigCol: [number, number, number];
  grain: number;
  /** Ondes de choc : centre (pixels écran, origine en haut à gauche), rayon (pixels), force. */
  shocks: [number, number, number, number][];
  time: number;
}

interface Target {
  fb: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

const SPRITE_FLOATS = 9; // x, y, u, v, r, g, b, a, add

export class Post {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private progs: Record<string, Prog> = {};
  private texScene: WebGLTexture;
  private texLight: WebGLTexture;
  private texGlow: WebGLTexture;
  private texAtlas: WebGLTexture | null = null;
  private A: Target | null = null;
  private bloom: Target[] = [];
  private streak: Target[] = [];
  private blur: Target | null = null;
  private W = 0;
  private H = 0;
  private hdrFormat: { internal: number; type: number };
  private vao: WebGLVertexArrayObject;
  private spriteVao: WebGLVertexArrayObject;
  private spriteBuf: WebGLBuffer;
  private verts = new Float32Array(SPRITE_FLOATS * 6 * 1024);
  private count = 0;
  lost = false;

  /** Nombre maximal d'effets haute définition par image. */
  static MAX_SPRITES = 6000;

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas;
    this.gl = gl;
    const half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    this.hdrFormat = half ? { internal: gl.RGBA16F, type: gl.HALF_FLOAT } : { internal: gl.RGBA8, type: gl.UNSIGNED_BYTE };
    gl.getExtension('OES_texture_float_linear');
    this.progs.compose = this.prog(VS_FULL, FS_COMPOSE);
    this.progs.sprite = this.prog(VS_SPRITE, FS_SPRITE);
    this.progs.pre = this.prog(VS_FULL, FS_PREFILTER);
    this.progs.down = this.prog(VS_FULL, FS_DOWN);
    this.progs.up = this.prog(VS_FULL, FS_UP);
    this.progs.line = this.prog(VS_FULL, FS_LINE);
    this.progs.copy = this.prog(VS_FULL, FS_COPY);
    this.progs.final = this.prog(VS_FULL, FS_FINAL);
    this.texScene = this.inputTex(gl.NEAREST);
    this.texLight = this.inputTex(gl.LINEAR);
    this.texGlow = this.inputTex(gl.LINEAR);
    this.vao = gl.createVertexArray()!;
    this.spriteVao = gl.createVertexArray()!;
    this.spriteBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.spriteVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuf);
    const sp = this.progs.sprite.p;
    const stride = SPRITE_FLOATS * 4;
    const attr = (name: string, size: number, offset: number) => {
      const loc = gl.getAttribLocation(sp, name);
      if (loc < 0) return;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset * 4);
    };
    attr('aPos', 2, 0);
    attr('aUv', 2, 2);
    attr('aCol', 4, 4);
    attr('aAdd', 1, 8);
    gl.bindVertexArray(null);
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
  }

  /** Le post-traitement, ou null si le navigateur n'a pas WebGL2 (ou s'il échoue à compiler). */
  static create(): Post | null {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
      if (!gl) return null;
      return new Post(canvas, gl);
    } catch (err) {
      console.warn('[post] WebGL2 indisponible, rendu Canvas 2D', err);
      return null;
    }
  }

  private prog(vs: string, fs: string): Prog {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    const u: Record<string, WebGLUniformLocation | null> = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i)!;
      const name = info.name.replace(/\[0\]$/, '');
      u[name] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  }

  private inputTex(filter: number): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  /** L'atlas des effets (une image en niveaux de gris). */
  setAtlas(img: TexImageSource): void {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.texAtlas = t;
  }

  private target(w: number, h: number, hdr = true): Target {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const f = hdr ? this.hdrFormat : { internal: gl.RGBA8, type: gl.UNSIGNED_BYTE };
    gl.texImage2D(gl.TEXTURE_2D, 0, f.internal, w, h, 0, gl.RGBA, f.type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fb, tex, w, h };
  }

  private drop(t: Target | null): void {
    if (!t) return;
    this.gl.deleteFramebuffer(t.fb);
    this.gl.deleteTexture(t.tex);
  }

  resize(W: number, H: number): void {
    if (W === this.W && H === this.H) return;
    this.W = W;
    this.H = H;
    this.canvas.width = W;
    this.canvas.height = H;
    this.drop(this.A);
    for (const t of [...this.bloom, ...this.streak]) this.drop(t);
    this.drop(this.blur);
    this.A = this.target(W, H);
    this.bloom = [];
    let w = Math.max(1, W >> 1);
    let h = Math.max(1, H >> 1);
    for (let i = 0; i < 6 && w > 2 && h > 2; i++) {
      this.bloom.push(this.target(w, h));
      w = Math.max(1, w >> 1);
      h = Math.max(1, h >> 1);
    }
    const sw = Math.max(2, W >> 2);
    const sh = Math.max(2, H >> 4);
    this.streak = [this.target(sw, sh), this.target(sw, sh)];
    this.blur = this.target(Math.max(2, W >> 2), Math.max(2, H >> 2));
  }

  // ── Effets haute définition ────────────────────────────────────────────────

  /** Une case de l'atlas, centrée en (x, y) pixels écran, de taille w × h, tournée de `rot`. */
  sprite(uv: readonly number[], x: number, y: number, w: number, h: number, rot: number, r: number, g: number, b: number, a: number, add: number): void {
    if (a <= 0.003 || this.count >= Post.MAX_SPRITES) return;
    const need = (this.count + 1) * 6 * SPRITE_FLOATS;
    if (need > this.verts.length) {
      const nv = new Float32Array(this.verts.length * 2);
      nv.set(this.verts);
      this.verts = nv;
    }
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const hw = w / 2;
    const hh = h / 2;
    const ax = -hw * c + hh * s;
    const ay = -hw * s - hh * c;
    const bx = hw * c + hh * s;
    const by = hw * s - hh * c;
    // coins : (−,−) (+,−) (+,+) (−,+)
    const x0 = x + ax;
    const y0 = y + ay;
    const x1 = x + bx;
    const y1 = y + by;
    const x2 = x - ax;
    const y2 = y - ay;
    const x3 = x - bx;
    const y3 = y - by;
    const [u0, v0, u1, v1] = uv;
    const v = this.verts;
    let o = this.count * 6 * SPRITE_FLOATS;
    const put = (px: number, py: number, u: number, vv: number) => {
      v[o] = px;
      v[o + 1] = py;
      v[o + 2] = u;
      v[o + 3] = vv;
      v[o + 4] = r;
      v[o + 5] = g;
      v[o + 6] = b;
      v[o + 7] = a;
      v[o + 8] = add;
      o += SPRITE_FLOATS;
    };
    put(x0, y0, u0, v0);
    put(x1, y1, u1, v0);
    put(x2, y2, u1, v1);
    put(x0, y0, u0, v0);
    put(x2, y2, u1, v1);
    put(x3, y3, u0, v1);
    this.count++;
  }

  // ── Une image ──────────────────────────────────────────────────────────────

  private use(name: string): Prog {
    const pr = this.progs[name];
    this.gl.useProgram(pr.p);
    return pr;
  }

  private bindTex(unit: number, tex: WebGLTexture, loc: WebGLUniformLocation | null | undefined): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (loc) gl.uniform1i(loc, unit);
  }

  private into(t: Target | null): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
    gl.viewport(0, 0, t ? t.w : this.W, t ? t.h : this.H);
  }

  private tri(): void {
    this.gl.bindVertexArray(this.vao);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }

  private upload(tex: WebGLTexture, src: HTMLCanvasElement): void {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  }

  render(
    scene: HTMLCanvasElement,
    light: HTMLCanvasElement,
    glow: HTMLCanvasElement,
    view: { scale: number; lightDiv: number; fracX: number; fracY: number },
    f: PostFrame,
  ): void {
    const gl = this.gl;
    if (!this.A) return;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    this.upload(this.texScene, scene);
    this.upload(this.texLight, light);
    this.upload(this.texGlow, glow);

    // 1. Assemblage en haute dynamique.
    this.into(this.A);
    let p = this.use('compose');
    this.bindTex(0, this.texScene, p.u.uScene);
    this.bindTex(1, this.texLight, p.u.uLight);
    this.bindTex(2, this.texGlow, p.u.uGlow);
    gl.uniform2f(p.u.uRes, this.W, this.H);
    gl.uniform2f(p.u.uSceneSize, scene.width, scene.height);
    gl.uniform2f(p.u.uLightSize, light.width, light.height);
    gl.uniform2f(p.u.uFrac, view.fracX, view.fracY);
    gl.uniform1f(p.u.uScale, view.scale);
    gl.uniform1f(p.u.uLightDiv, view.lightDiv);
    gl.uniform1f(p.u.uHdr, f.hdr);
    gl.uniform1f(p.u.uGlowK, f.glow);
    this.tri();

    // 2. Effets haute définition, par-dessus (fondu prémultiplié : additif quand alpha = 0).
    if (this.count && this.texAtlas) {
      p = this.use('sprite');
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.bindTex(0, this.texAtlas, p.u.uAtlas);
      gl.uniform2f(p.u.uRes, this.W, this.H);
      gl.bindVertexArray(this.spriteVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.verts.subarray(0, this.count * 6 * SPRITE_FLOATS), gl.STREAM_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, this.count * 6);
      gl.disable(gl.BLEND);
    }
    this.count = 0;

    // 3. Bloom : seuil doux, réductions successives, puis remontée en additionnant.
    const B = this.bloom;
    this.into(B[0]);
    p = this.use('pre');
    this.bindTex(0, this.A.tex, p.u.uSrc);
    gl.uniform2f(p.u.uTexel, 1 / this.W, 1 / this.H);
    gl.uniform1f(p.u.uThr, f.threshold);
    gl.uniform1f(p.u.uKnee, Math.max(0.05, f.threshold * 0.5));
    this.tri();
    p = this.use('down');
    for (let i = 1; i < B.length; i++) {
      this.into(B[i]);
      this.bindTex(0, B[i - 1].tex, p.u.uSrc);
      gl.uniform2f(p.u.uTexel, 1 / B[i - 1].w, 1 / B[i - 1].h);
      this.tri();
    }
    p = this.use('up');
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = B.length - 1; i > 0; i--) {
      this.into(B[i - 1]);
      this.bindTex(0, B[i].tex, p.u.uSrc);
      gl.uniform2f(p.u.uTexel, 1 / B[i].w, 1 / B[i].h);
      gl.uniform1f(p.u.uGain, 0.9);
      this.tri();
    }
    gl.disable(gl.BLEND);

    // 4. Traînées anamorphiques : le seuil du bloom, écrasé en hauteur et étiré à l'horizontale.
    const S = this.streak;
    if (f.streak > 0 && B.length > 1) {
      this.into(S[0]);
      p = this.use('copy');
      this.bindTex(0, B[1].tex, p.u.uSrc);
      this.tri();
      p = this.use('line');
      let src = 0;
      for (const step of [1.5, 4, 10, 22]) {
        this.into(S[1 - src]);
        this.bindTex(0, S[src].tex, p.u.uSrc);
        gl.uniform2f(p.u.uStep, step / S[0].w, 0);
        this.tri();
        src = 1 - src;
      }
      if (src !== 0) {
        this.into(S[0]);
        p = this.use('copy');
        this.bindTex(0, S[1].tex, p.u.uSrc);
        this.tri();
      }
    }

    // 5. Image floue entière, pour le flou de bascule.
    if (f.tilt > 0 && this.blur) {
      this.into(this.blur);
      p = this.use('down');
      this.bindTex(0, this.A.tex, p.u.uSrc);
      gl.uniform2f(p.u.uTexel, 3 / this.W, 3 / this.H);
      this.tri();
    }

    // 6. Passe finale vers l'écran.
    this.into(null);
    p = this.use('final');
    this.bindTex(0, this.A.tex, p.u.uA);
    this.bindTex(1, B[0].tex, p.u.uBloom);
    this.bindTex(2, S[0].tex, p.u.uStreak);
    this.bindTex(3, (this.blur ?? this.A).tex, p.u.uBlur);
    gl.uniform2f(p.u.uRes, this.W, this.H);
    gl.uniform1f(p.u.uTime, f.time);
    const shocks = f.shocks.slice(0, MAX_SHOCKS);
    const arr = new Float32Array(MAX_SHOCKS * 4);
    shocks.forEach(([x, y, r, k], i) => arr.set([x, this.H - y, r, k], i * 4));
    gl.uniform4fv(p.u.uShock, arr);
    gl.uniform1i(p.u.uShockN, shocks.length);
    gl.uniform1f(p.u.uHeat, f.heat);
    gl.uniform1f(p.u.uCA, f.ca);
    gl.uniform1f(p.u.uZoom, f.zoom);
    gl.uniform2f(p.u.uZoomC, f.zoomC[0] / this.W, 1 - f.zoomC[1] / this.H);
    gl.uniform1f(p.u.uBloomK, f.bloom);
    gl.uniform1f(p.u.uStreakK, f.streak);
    gl.uniform1f(p.u.uTilt, f.tilt);
    gl.uniform1f(p.u.uRays, f.rays);
    gl.uniform2f(p.u.uRayDir, f.rayDir[0], -f.rayDir[1]);
    gl.uniform1f(p.u.uFocus, f.focus);
    gl.uniform1f(p.u.uVig, f.vignette);
    gl.uniform1f(p.u.uGrain, f.grain);
    gl.uniform1f(p.u.uSat, f.sat);
    gl.uniform1f(p.u.uContrast, f.contrast);
    gl.uniform3fv(p.u.uBloomTint, f.bloomTint);
    gl.uniform3fv(p.u.uStreakTint, f.streakTint);
    gl.uniform3fv(p.u.uLift, f.lift);
    gl.uniform3fv(p.u.uGain, f.gain);
    gl.uniform3fv(p.u.uVigCol, f.vigCol);
    gl.uniform4fv(p.u.uFlash, f.flash);
    gl.uniform4fv(p.u.uFogTop, f.fogTop);
    gl.uniform4fv(p.u.uFogBot, f.fogBot);
    this.tri();
  }
}
