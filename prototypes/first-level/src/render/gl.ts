import { computeLayout, type Layout } from './layout';
import type { ScreenPass } from './screen';

/**
 * WebGL2 renderer with two resolutions:
 *
 *   pixel layer   an RGBA8 framebuffer at art resolution, (grid.w + 1) x (grid.h + 1).
 *                 The extra column and row cover the gap when `present` shifts the
 *                 layer by the fractional camera position.
 *   present       draws the layer to the canvas, scaled by a whole factor with NEAREST
 *                 sampling, clipped to the centred view on a #05060c frame.
 *
 * A second layer of the same size, the UI layer, holds the HUD and texts. It starts transparent
 * every frame and `present` composites it last, unshifted, so light and post-processing never
 * touch it.
 *
 * Between the two, `present` runs an ordered list of full-resolution passes (fog, weather, glow;
 * later light and post-processing) that draw straight into the canvas over the upscaled world, at
 * device resolution, clipped to the view (see `screen.ts`).
 *
 * A frame: `beginPixels()`, any number of `rect(...)` / `sprite(...)`, `endPixels()`, optionally
 * `beginUi()`, more `rect` / `sprite` calls, `endUi()`, then `present(fracX, fracY, passes)`. `rect`
 * and `sprite` draw into the layer that was begun last.
 */

/** A texture on the GPU. Sheet pixel (0, 0) is the top left of the image. */
export interface Tex {
  tex: WebGLTexture;
  w: number;
  h: number;
}

export interface Renderer {
  /** The context, for full-resolution passes that bring their own shader programs. */
  readonly gl: WebGL2RenderingContext;
  /** Pixel grid size in layer pixels, 320 x 180 or 640 x 360. The pixel layer is one larger in each direction. */
  grid: { w: number; h: number };
  /** Layer pixels per world pixel: 1 for the 320 x 180 grid, 2 for 640 x 360. */
  density: 1 | 2;
  /** The part of the world the grid shows, in world pixels: always 320 x 180. */
  view: { w: number; h: number };
  /** Sets the canvas backing size to `round(css * dpr)` and recomputes the layout. */
  resize(cssW: number, cssH: number, dpr: number): void;
  /** Starts drawing into the pixel layer and clears it to opaque black. */
  beginPixels(): void;
  /**
   * Queues a solid rectangle in pixel-layer pixels, origin at the top left, y down.
   * `rgba` is packed as 0xRRGGBBAA; alpha below 0xff blends over what is already there.
   */
  rect(x: number, y: number, w: number, h: number, rgba: number): void;
  /** Draws the queued rectangles and sprites. */
  endPixels(): void;
  /** Uploads an image. NEAREST sampling, no mipmaps, straight (not premultiplied) alpha. */
  createTexture(img: ImageBitmap | HTMLImageElement | ImageData): Tex;
  /**
   * Queues the sheet region `sx, sy, sw, sh` at whole pixel position `dx, dy` (rounded), top left,
   * mirrored when `flipX`. Drawn in call order together with `rect`, batched per texture.
   * `tint` (0xRRGGBBAA, default white) multiplies the colour channels and the alpha; `flash` draws the opaque
   * pixels of the sprite solid white instead. `scale` (whole, default 1) enlarges it with
   * NEAREST sampling, for art that only exists at the lower density.
   */
  sprite(
    tex: Tex,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    flipX: boolean,
    tint?: number,
    flash?: boolean,
    scale?: number,
  ): void;
  /** Starts drawing into the UI layer and clears it to transparent. */
  beginUi(): void;
  /** Draws the queued UI rectangles and sprites. */
  endUi(): void;
  /**
   * Draws the pixel layer to the canvas, shifted left and up by `frac * scale` device
   * pixels (rounded to whole device pixels). `fracX` and `fracY` are the fractional
   * camera position in art pixels, in [0, 1). Then `passes` draw in order over the world, at full
   * resolution and clipped to the view. The UI layer, if drawn this frame, goes on top of everything
   * without the shift.
   */
  present(fracX: number, fracY: number, passes?: readonly ScreenPass[]): void;
  /**
   * The pixel layer as RGBA bytes, (grid.w + 1) x (grid.h + 1) pixels, rows from the TOP
   * down: pixel (x, y) starts at index ((y * (grid.w + 1)) + x) * 4, with y = 0 the top row
   * as drawn by `rect`. (The layer texture is stored top row first, so GL's bottom-up
   * `readPixels` order already is top-down image order.)
   */
  readPixels(): Uint8Array;
  /**
   * The UI layer in the same layout as `readPixels`. Transparent where nothing was drawn;
   * colours are premultiplied by alpha (identical for opaque pixels).
   */
  readUiPixels(): Uint8Array;
}

/** Device-pixel colour outside the view. */
const FRAME = [0x05 / 255, 0x06 / 255, 0x0c / 255] as const;

export function createRenderer(canvas: HTMLCanvasElement, grid: { w: number; h: number }): Renderer {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) throw new Error('WebGL2 is not available');

  const density: 1 | 2 = grid.w >= 640 ? 2 : 1;
  const layer = createPixelLayer(gl, grid.w + 1, grid.h + 1);
  const uiLayer = createPixelLayer(gl, grid.w + 1, grid.h + 1);
  const quads = new QuadBatch(gl);
  const sprites = new SpriteBatch(gl);
  // Which batch holds the newest draw call: a call to the other one flushes first, so the
  // draw order is the call order.
  let last: 'quads' | 'sprites' | null = null;
  let uiDrawn = false;
  const flush = (): void => {
    quads.flush();
    sprites.flush();
    last = null;
  };
  const begin = (target: PixelLayer, alpha: number): void => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    gl.viewport(0, 0, target.w, target.h);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, alpha);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    quads.begin(target.w, target.h);
    sprites.begin(target.w, target.h);
    last = null;
  };
  const end = (): void => {
    flush();
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
  const read = (target: PixelLayer): Uint8Array => {
    const out = new Uint8Array(target.w * target.h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    gl.readPixels(0, 0, target.w, target.h, gl.RGBA, gl.UNSIGNED_BYTE, out);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return out;
  };
  const presentPass = new PresentPass(gl);
  let layout: Layout = computeLayout(canvas.width, canvas.height, grid.w, grid.h);

  return {
    gl,
    grid: { w: grid.w, h: grid.h },
    density,
    view: { w: grid.w / density, h: grid.h / density },

    resize(cssW, cssH, dpr) {
      const w = Math.round(cssW * dpr);
      const h = Math.round(cssH * dpr);
      // Assigning the size clears the canvas, so only do it on a change.
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      layout = computeLayout(w, h, grid.w, grid.h);
    },

    beginPixels() {
      uiDrawn = false;
      begin(layer, 1);
    },

    rect(x, y, w, h, rgba) {
      if (last === 'sprites') flush();
      last = 'quads';
      quads.rect(x, y, w, h, rgba);
    },

    sprite(tex, sx, sy, sw, sh, dx, dy, flipX, tint = 0xffffffff, flash = false, scale = 1) {
      if (last === 'quads') flush();
      last = 'sprites';
      sprites.add(tex, sx, sy, sw, sh, Math.round(dx), Math.round(dy), flipX, tint, flash, scale);
    },

    endPixels: end,

    createTexture(img) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_2D, null);
      return { tex, w: img.width, h: img.height };
    },

    beginUi() {
      uiDrawn = true;
      begin(uiLayer, 0);
    },

    endUi: end,

    present(fracX, fracY, passes = []) {
      presentPass.draw(layer, uiDrawn ? uiLayer : null, layout, canvas.width, canvas.height, fracX, fracY, density, passes);
    },

    readPixels: () => read(layer),
    readUiPixels: () => read(uiLayer),
  };
}

// ---------------------------------------------------------------------------
// Shader programs

function compileShader(gl: WebGL2RenderingContext, type: GLenum, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Could not create a shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader compile failed: ${log}`);
  }
  return shader;
}

/** Compiles and links a GLSL ES 3.00 program. Throws with the info log on failure. */
export function createProgram(gl: WebGL2RenderingContext, vsSource: string, fsSource: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  // The shaders stay alive while attached; this only flags them for deletion.
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Program link failed: ${gl.getProgramInfoLog(program)}`);
  }
  return program;
}

export function uniform(gl: WebGL2RenderingContext, program: WebGLProgram, name: string): WebGLUniformLocation {
  const loc = gl.getUniformLocation(program, name);
  if (!loc) throw new Error(`Uniform ${name} not found`);
  return loc;
}

// ---------------------------------------------------------------------------
// Pixel layer

interface PixelLayer {
  /** RGBA8, NEAREST, row 0 is the TOP row of the image. */
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
}

function createPixelLayer(gl: WebGL2RenderingContext, w: number, h: number): PixelLayer {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error(`Pixel layer framebuffer incomplete: 0x${status.toString(16)}`);
  }
  return { tex, fbo, w, h };
}

// ---------------------------------------------------------------------------
// Solid quad batch

const QUAD_VS = `#version 300 es
layout(location = 0) in vec2 a_pos;
layout(location = 1) in vec4 a_color;
uniform vec2 u_size;
flat out vec4 v_color;
void main() {
  v_color = a_color;
  // Pixel-layer y = 0 maps to clip y = -1, framebuffer row 0: the texture is stored top row first.
  gl_Position = vec4(a_pos / u_size * 2.0 - 1.0, 0.0, 1.0);
}`;

const QUAD_FS = `#version 300 es
precision highp float;
flat in vec4 v_color;
out vec4 o_color;
void main() {
  o_color = v_color;
}`;

const MAX_QUADS = 2048;
/** x and y as float32, then r, g, b, a as normalised bytes. */
const VERTEX_BYTES = 12;

/** Collects solid rectangles into one vertex buffer and draws them with one call. */
class QuadBatch {
  private readonly program: WebGLProgram;
  private readonly uSize: WebGLUniformLocation;
  private readonly vao: WebGLVertexArrayObject;
  private readonly vbo: WebGLBuffer;
  private readonly data = new ArrayBuffer(MAX_QUADS * 4 * VERTEX_BYTES);
  private readonly f32 = new Float32Array(this.data);
  private readonly u8 = new Uint8Array(this.data);
  private count = 0;
  private targetW = 1;
  private targetH = 1;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.program = createProgram(gl, QUAD_VS, QUAD_FS);
    this.uSize = uniform(gl, this.program, 'u_size');

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, VERTEX_BYTES, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, VERTEX_BYTES, 8);

    // Two triangles per quad: 0 1 2, 2 1 3.
    const indices = new Uint16Array(MAX_QUADS * 6);
    for (let q = 0; q < MAX_QUADS; q++) {
      const v = q * 4;
      indices.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], q * 6);
    }
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  /** Starts a batch for a render target of `w` x `h` pixels. */
  begin(w: number, h: number): void {
    this.count = 0;
    this.targetW = w;
    this.targetH = h;
  }

  rect(x: number, y: number, w: number, h: number, rgba: number): void {
    if (w <= 0 || h <= 0) return;
    if (this.count === MAX_QUADS) this.flush();
    const r = (rgba >>> 24) & 0xff;
    const g = (rgba >>> 16) & 0xff;
    const b = (rgba >>> 8) & 0xff;
    const a = rgba & 0xff;
    const v = this.count * 4;
    this.vertex(v, x, y, r, g, b, a);
    this.vertex(v + 1, x + w, y, r, g, b, a);
    this.vertex(v + 2, x, y + h, r, g, b, a);
    this.vertex(v + 3, x + w, y + h, r, g, b, a);
    this.count++;
  }

  /** Draws the queued rectangles into the bound framebuffer and empties the batch. */
  flush(): void {
    if (this.count === 0) return;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.uSize, this.targetW, this.targetH);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.u8, 0, this.count * 4 * VERTEX_BYTES);
    gl.drawElements(gl.TRIANGLES, this.count * 6, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
    this.count = 0;
  }

  private vertex(i: number, x: number, y: number, r: number, g: number, b: number, a: number): void {
    const f = i * (VERTEX_BYTES / 4);
    this.f32[f] = x;
    this.f32[f + 1] = y;
    const c = i * VERTEX_BYTES + 8;
    this.u8[c] = r;
    this.u8[c + 1] = g;
    this.u8[c + 2] = b;
    this.u8[c + 3] = a;
  }
}

// ---------------------------------------------------------------------------
// Sprite batch

const SPRITE_VS = `#version 300 es
layout(location = 0) in vec2 a_pos;
layout(location = 1) in vec2 a_texel;
layout(location = 2) in vec4 a_tint;
layout(location = 3) in float a_flash;
uniform vec2 u_size;
out vec2 v_texel;
flat out vec4 v_tint;
flat out float v_flash;
void main() {
  v_texel = a_texel;
  v_tint = a_tint;
  v_flash = a_flash;
  gl_Position = vec4(a_pos / u_size * 2.0 - 1.0, 0.0, 1.0);
}`;

const SPRITE_FS = `#version 300 es
precision highp float;
uniform sampler2D u_tex;
in vec2 v_texel;
flat in vec4 v_tint;
flat in float v_flash;
out vec4 o_color;
void main() {
  // Fetch by whole texel: at a pixel centre the interpolated coordinate is the texel plus one half.
  vec4 c = texelFetch(u_tex, ivec2(floor(v_texel)), 0);
  if (v_flash > 0.5) c.rgb = vec3(1.0);
  o_color = vec4(c.rgb * v_tint.rgb, c.a * v_tint.a);
}`;

const MAX_SPRITES = 1024;
/** x, y, texel x, texel y as float32; r, g, b, a as normalised bytes; flash as float32. */
const SPRITE_VERTEX_BYTES = 24;

/** Collects textured quads of one texture at a time; a different texture flushes first. */
class SpriteBatch {
  private readonly program: WebGLProgram;
  private readonly uSize: WebGLUniformLocation;
  private readonly uTex: WebGLUniformLocation;
  private readonly vao: WebGLVertexArrayObject;
  private readonly vbo: WebGLBuffer;
  private readonly data = new ArrayBuffer(MAX_SPRITES * 4 * SPRITE_VERTEX_BYTES);
  private readonly f32 = new Float32Array(this.data);
  private readonly u8 = new Uint8Array(this.data);
  private count = 0;
  private tex: Tex | null = null;
  private targetW = 1;
  private targetH = 1;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.program = createProgram(gl, SPRITE_VS, SPRITE_FS);
    this.uSize = uniform(gl, this.program, 'u_size');
    this.uTex = uniform(gl, this.program, 'u_tex');

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, SPRITE_VERTEX_BYTES, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, SPRITE_VERTEX_BYTES, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, SPRITE_VERTEX_BYTES, 16);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, SPRITE_VERTEX_BYTES, 20);

    const indices = new Uint16Array(MAX_SPRITES * 6);
    for (let q = 0; q < MAX_SPRITES; q++) {
      const v = q * 4;
      indices.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], q * 6);
    }
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  begin(w: number, h: number): void {
    this.count = 0;
    this.tex = null;
    this.targetW = w;
    this.targetH = h;
  }

  add(
    tex: Tex,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    flipX: boolean,
    tint: number,
    flash: boolean,
    scale: number,
  ): void {
    if (sw <= 0 || sh <= 0) return;
    if (this.tex !== tex || this.count === MAX_SPRITES) this.flush();
    this.tex = tex;
    const u0 = flipX ? sx + sw : sx;
    const u1 = flipX ? sx : sx + sw;
    const v = this.count * 4;
    this.vertex(v, dx, dy, u0, sy, tint, flash);
    const dw = sw * scale;
    const dh = sh * scale;
    this.vertex(v + 1, dx + dw, dy, u1, sy, tint, flash);
    this.vertex(v + 2, dx, dy + dh, u0, sy + sh, tint, flash);
    this.vertex(v + 3, dx + dw, dy + dh, u1, sy + sh, tint, flash);
    this.count++;
  }

  flush(): void {
    if (this.count === 0 || !this.tex) return;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.uSize, this.targetW, this.targetH);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.tex);
    gl.uniform1i(this.uTex, 0);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.u8, 0, this.count * 4 * SPRITE_VERTEX_BYTES);
    gl.drawElements(gl.TRIANGLES, this.count * 6, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
    this.count = 0;
  }

  private vertex(i: number, x: number, y: number, u: number, v: number, tint: number, flash: boolean): void {
    const f = i * (SPRITE_VERTEX_BYTES / 4);
    this.f32[f] = x;
    this.f32[f + 1] = y;
    this.f32[f + 2] = u;
    this.f32[f + 3] = v;
    const c = i * SPRITE_VERTEX_BYTES + 16;
    this.u8[c] = (tint >>> 24) & 0xff;
    this.u8[c + 1] = (tint >>> 16) & 0xff;
    this.u8[c + 2] = (tint >>> 8) & 0xff;
    this.u8[c + 3] = tint & 0xff;
    this.f32[f + 5] = flash ? 1 : 0;
  }
}

// ---------------------------------------------------------------------------
// Present pass

const PRESENT_VS = `#version 300 es
// left, top, right, bottom in clip space
uniform vec4 u_rect;
out vec2 v_uv;
void main() {
  // Triangle strip: top left, top right, bottom left, bottom right.
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  v_uv = corner;
  gl_Position = vec4(mix(u_rect.xy, u_rect.zw, corner), 0.0, 1.0);
}`;

const PRESENT_FS = `#version 300 es
precision highp float;
uniform sampler2D u_layer;
in vec2 v_uv;
out vec4 o_color;
void main() {
  o_color = texture(u_layer, v_uv);
}`;

/**
 * Draws the pixel layer to the canvas at the layout's whole-number scale, then the full-resolution
 * passes, then the UI layer.
 */
class PresentPass {
  private readonly program: WebGLProgram;
  private readonly uRect: WebGLUniformLocation;
  private readonly uLayer: WebGLUniformLocation;
  /** Empty: the vertices come from gl_VertexID. */
  private readonly vao: WebGLVertexArrayObject;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.program = createProgram(gl, PRESENT_VS, PRESENT_FS);
    this.uRect = uniform(gl, this.program, 'u_rect');
    this.uLayer = uniform(gl, this.program, 'u_layer');
    this.vao = gl.createVertexArray();
  }

  draw(
    layer: PixelLayer,
    ui: PixelLayer | null,
    l: Layout,
    canvasW: number,
    canvasH: number,
    fracX: number,
    fracY: number,
    density: 1 | 2,
    passes: readonly ScreenPass[],
  ): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvasW, canvasH);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(FRAME[0], FRAME[1], FRAME[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Clip to the view, intersected with the canvas. GL scissor y counts from the bottom.
    const x0 = Math.max(0, l.offX);
    const y0 = Math.max(0, l.offY);
    const x1 = Math.min(canvasW, l.offX + l.viewW);
    const y1 = Math.min(canvasH, l.offY + l.viewH);
    if (x1 <= x0 || y1 <= y0) return;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(x0, canvasH - y1, x1 - x0, y1 - y0);

    // Whole device pixels, so every art pixel covers exactly scale x scale device pixels.
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    const left = l.offX - Math.round(fracX * l.scale);
    const top = l.offY - Math.round(fracY * l.scale);
    this.drawLayer(layer, l, canvasW, canvasH, left, top);
    if (passes.length > 0) {
      const frame = { gl, canvasW, canvasH, layout: l, originX: left, originY: top, density };
      // Each pass sets its own program, buffers and blending; the scissor stays on the view.
      for (const pass of passes) pass.draw(frame);
      gl.disable(gl.BLEND);
      gl.useProgram(this.program);
      gl.bindVertexArray(this.vao);
    }
    if (ui) {
      // The UI layer stays fixed to the view. Its colours are premultiplied, so it lies over the world.
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.drawLayer(ui, l, canvasW, canvasH, l.offX, l.offY);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.SCISSOR_TEST);
  }

  private drawLayer(layer: PixelLayer, l: Layout, canvasW: number, canvasH: number, left: number, top: number): void {
    const gl = this.gl;
    const right = left + layer.w * l.scale;
    const bottom = top + layer.h * l.scale;
    gl.uniform4f(
      this.uRect,
      (left / canvasW) * 2 - 1,
      1 - (top / canvasH) * 2,
      (right / canvasW) * 2 - 1,
      1 - (bottom / canvasH) * 2,
    );
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, layer.tex);
    gl.uniform1i(this.uLayer, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
