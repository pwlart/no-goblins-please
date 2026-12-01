import { computeLayout, viewScissor, type Layout } from './layout';
import { NEUTRAL_POST, PostChain, supportsFloatTargets } from './post';
import type { LitFrame, Rgb, ScreenFrame, ScreenPass, ScreenStage, StageLight } from './screen';
import { COMPOSITE_FS } from './shaders/composite.glsl';
import { FULL_VS, LAYER_FS, LAYER_VS } from './shaders/stage.glsl';

/**
 * WebGL2 renderer with two resolutions:
 *
 *   pixel layers  RGBA8 framebuffers at art resolution, (grid.w + 1) x (grid.h + 1). The extra
 *                 column and row cover the gap when `present` shifts a layer by the fractional
 *                 camera position. There are three:
 *                   background  sky and parallax, opaque
 *                   playfield   tiles, sprites and crisp particles, transparent elsewhere, with an
 *                               unlit mask: where a sprite flashes white, the light leaves it white
 *                   UI          HUD and texts, transparent elsewhere, never shifted
 *   present       composes the frame at device resolution into a canvas-sized scene framebuffer:
 *                 the background scaled by a whole factor with NEAREST sampling, the `behind`
 *                 passes (fog, moonbeams), the playfield the same way, the `front` passes (mist,
 *                 rain, glow, flash), all clipped to the centred view on a #05060c frame. With the
 *                 stage's light, the background and the playfield are drawn lit instead (the lit
 *                 composite: base times ambient plus light, the playfield's moon rim and glow).
 *                 The scene is RGBA16F where `EXT_color_buffer_float` allows it, else RGBA8. Then the
 *                 post chain (`post.ts`: shake, bloom, grading, vignette, grain) writes it to the
 *                 canvas and the UI layer goes on top, so light and post-processing never touch it.
 *                 See `screen.ts` for the passes and their contract.
 *
 * A frame: `beginBackground()`, any number of `rect(...)` / `sprite(...)`, `endBackground()`, then
 * `beginPixels()`, more calls, `endPixels()`, optionally `beginUi()`, more calls, `endUi()`, then
 * `present(fracX, fracY, stage)`. `rect` and `sprite` draw into the layer that was begun last. A
 * frame without `beginBackground` has a black background.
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
  /**
   * Sets the canvas backing size to `round(css * dpr)` and recomputes the layout from the drawing
   * buffer (the browser may keep it smaller than the canvas).
   */
  resize(cssW: number, cssH: number, dpr: number): void;
  /** Starts drawing into the background layer (sky, parallax) and clears it to opaque black. */
  beginBackground(): void;
  /** Draws the queued background rectangles and sprites. */
  endBackground(): void;
  /**
   * Starts drawing into the playfield layer (tiles, sprites, particles) and clears it to transparent.
   * When the frame has no background yet, the background becomes opaque black.
   */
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
   * pixels of the sprite solid white instead, and in the playfield the light leaves them white (they
   * shine; see the unlit mask). `scale` (whole, default 1) enlarges it with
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
   * Composes the frame (see the top of this file) and shows it. Only the background is shifted left
   * and up by `frac * scale` device pixels (rounded to whole device pixels); `fracX` and `fracY` are
   * the background camera's fractional position in art pixels, in [0, 1). The playfield, the stage's
   * passes (at full resolution, clipped to the view) and the UI layer are not shifted: the playfield
   * is drawn with a whole-pixel camera.
   */
  present(fracX: number, fracY: number, stage?: ScreenStage): void;
  /**
   * The world as drawn this frame, the playfield over the background, as RGBA bytes,
   * (grid.w + 1) x (grid.h + 1) pixels, rows from the TOP down: pixel (x, y) starts at index
   * ((y * (grid.w + 1)) + x) * 4, with y = 0 the top row as drawn by `rect`. (The layers are stored
   * top row first, so GL's bottom-up `readPixels` order already is top-down image order.) No
   * full-resolution pass is in it.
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
  const background = createPixelLayer(gl, grid.w + 1, grid.h + 1);
  const playfield = createPixelLayer(gl, grid.w + 1, grid.h + 1, true);
  const uiLayer = createPixelLayer(gl, grid.w + 1, grid.h + 1);
  // The world for `readPixels`: the playfield over the background, made on demand.
  let world: PixelLayer | null = null;
  // The composed scene, canvas-sized, made (again) when the canvas size changes.
  let scene: PixelLayer | null = null;
  const quads = new QuadBatch(gl);
  const sprites = new SpriteBatch(gl);
  // Which batch holds the newest draw call: a call to the other one flushes first, so the
  // draw order is the call order.
  let last: 'quads' | 'sprites' | null = null;
  // Per frame: the first `begin*` after a `present` starts a new frame.
  let frameDone = true;
  let backgroundDrawn = false;
  let uiDrawn = false;
  const flush = (): void => {
    quads.flush();
    sprites.flush();
    last = null;
  };
  const startFrame = (): void => {
    if (!frameDone) return;
    frameDone = false;
    backgroundDrawn = false;
    uiDrawn = false;
  };
  const clear = (target: PixelLayer, alpha: number): void => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    gl.viewport(0, 0, target.w, target.h);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, alpha);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };
  const begin = (target: PixelLayer, alpha: number): void => {
    clear(target, alpha);
    // Straight-alpha sources over a premultiplied target: over a transparent clear the layer stays
    // premultiplied, over an opaque one it stays opaque.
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
  const floatTargets = supportsFloatTargets(gl);
  const presentPass = new PresentPass(gl, floatTargets);
  // Everything is sized from the drawing buffer, which the browser may make smaller than the canvas.
  let layoutW = gl.drawingBufferWidth;
  let layoutH = gl.drawingBufferHeight;
  let layout: Layout = computeLayout(layoutW, layoutH, grid.w, grid.h);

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
      layoutW = gl.drawingBufferWidth;
      layoutH = gl.drawingBufferHeight;
      layout = computeLayout(layoutW, layoutH, grid.w, grid.h);
    },

    beginBackground() {
      startFrame();
      backgroundDrawn = true;
      begin(background, 1);
    },

    endBackground: end,

    beginPixels() {
      startFrame();
      if (!backgroundDrawn) {
        clear(background, 1);
        backgroundDrawn = true;
      }
      begin(playfield, 0);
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
      startFrame();
      uiDrawn = true;
      begin(uiLayer, 0);
    },

    endUi: end,

    present(fracX, fracY, stage = {}) {
      const bufferW = gl.drawingBufferWidth;
      const bufferH = gl.drawingBufferHeight;
      if (bufferW !== layoutW || bufferH !== layoutH) {
        layoutW = bufferW;
        layoutH = bufferH;
        layout = computeLayout(layoutW, layoutH, grid.w, grid.h);
      }
      const sceneW = Math.max(1, bufferW);
      const sceneH = Math.max(1, bufferH);
      if (!scene || scene.w !== sceneW || scene.h !== sceneH) {
        if (scene) deletePixelLayer(gl, scene);
        scene = createPixelLayer(gl, sceneW, sceneH, false, floatTargets);
      }
      const layers = { background, playfield, ui: uiDrawn ? uiLayer : null, scene };
      presentPass.draw(layers, layout, bufferW, bufferH, fracX, fracY, density, stage);
      frameDone = true;
    },

    readPixels() {
      world ??= createPixelLayer(gl, background.w, background.h);
      presentPass.compose(world, background, playfield);
      return read(world);
    },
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

/** A texture with its framebuffer, RGBA8 or (the scene) RGBA16F: a pixel layer, the composed scene or the world readback. */
interface PixelLayer {
  /** NEAREST. A pixel layer stores the TOP row of the image as row 0; the scene is in GL orientation. */
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
  /**
   * The playfield's unlit mask, the same size, the second colour attachment: red is the share of the
   * pixel the light leaves as drawn (flashing sprites), blended like the colours, so art drawn over a
   * flash covers it again. The quad and sprite batches write it into every layer; only the playfield keeps it.
   */
  unlit?: WebGLTexture;
}

function deletePixelLayer(gl: WebGL2RenderingContext, layer: PixelLayer): void {
  gl.deleteFramebuffer(layer.fbo);
  gl.deleteTexture(layer.tex);
  if (layer.unlit) gl.deleteTexture(layer.unlit);
}

function layerTexture(gl: WebGL2RenderingContext, w: number, h: number, float = false): WebGLTexture {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, float ? gl.RGBA16F : gl.RGBA8, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return tex;
}

/** A layer `w` x `h`; with `unlitMask` also the second attachment for the unlit mask (the playfield); with `float` RGBA16F (the scene). */
function createPixelLayer(gl: WebGL2RenderingContext, w: number, h: number, unlitMask = false, float = false): PixelLayer {
  const tex = layerTexture(gl, w, h, float);
  const unlit = unlitMask ? layerTexture(gl, w, h) : undefined;
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  if (unlit) {
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, unlit, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  }
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error(`Pixel layer framebuffer incomplete: 0x${status.toString(16)}`);
  }
  return { tex, fbo, w, h, unlit };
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
layout(location = 0) out vec4 o_color;
// The unlit mask (playfield only): rectangles are lit.
layout(location = 1) out vec4 o_unlit;
void main() {
  o_color = v_color;
  o_unlit = vec4(0.0, 0.0, 0.0, v_color.a);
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
layout(location = 0) out vec4 o_color;
// The unlit mask (playfield only): a flashing sprite stays white under the light.
layout(location = 1) out vec4 o_unlit;
void main() {
  // Fetch by whole texel: at a pixel centre the interpolated coordinate is the texel plus one half.
  vec4 c = texelFetch(u_tex, ivec2(floor(v_texel)), 0);
  if (v_flash > 0.5) c.rgb = vec3(1.0);
  float a = c.a * v_tint.a;
  o_color = vec4(c.rgb * v_tint.rgb, a);
  o_unlit = vec4(v_flash > 0.5 ? 1.0 : 0.0, 0.0, 0.0, a);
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

interface FrameLayers {
  background: PixelLayer;
  playfield: PixelLayer;
  ui: PixelLayer | null;
  scene: PixelLayer;
}

/**
 * Composes the frame into the scene framebuffer (background, `behind` passes, playfield, `front`
 * passes), runs the post chain onto the canvas and draws the UI layer on top (see the top of this file).
 */
class PresentPass {
  private readonly layerProgram: WebGLProgram;
  private readonly uRect: WebGLUniformLocation;
  private readonly uLayer: WebGLUniformLocation;
  private readonly post: PostChain;
  private readonly litProgram: WebGLProgram;
  private readonly uLit: Record<string, WebGLUniformLocation>;
  /** Empty: the vertices come from gl_VertexID. */
  private readonly vao: WebGLVertexArrayObject;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    floatTargets: boolean,
  ) {
    this.layerProgram = createProgram(gl, LAYER_VS, LAYER_FS);
    this.uRect = uniform(gl, this.layerProgram, 'u_rect');
    this.uLayer = uniform(gl, this.layerProgram, 'u_layer');
    this.post = new PostChain(gl, floatTargets);
    this.litProgram = createProgram(gl, FULL_VS, COMPOSITE_FS);
    const names = ['layer', 'light', 'glow', 'unlit', 'layerOrigin', 'layerScale', 'canvasH', 'view', 'ambient', 'lightGain', 'glowGain', 'unlitGain', 'rim', 'moon', 'rimOffset'];
    this.uLit = Object.fromEntries(names.map((n) => [n, uniform(gl, this.litProgram, `u_${n}`)]));
    this.vao = gl.createVertexArray();
  }

  draw(
    layers: FrameLayers,
    l: Layout,
    canvasW: number,
    canvasH: number,
    fracX: number,
    fracY: number,
    density: 1 | 2,
    stage: ScreenStage,
  ): void {
    const gl = this.gl;
    const scene = layers.scene;
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo);
    gl.viewport(0, 0, canvasW, canvasH);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.activeTexture(gl.TEXTURE0);
    gl.clearColor(FRAME[0], FRAME[1], FRAME[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Clip to the view, intersected with the canvas.
    const box = viewScissor(l, canvasW, canvasH);
    const visible = box !== null;
    // Whole device pixels, so every art pixel covers exactly scale x scale device pixels.
    // Only the background scrolls by the fraction (smooth parallax). The playfield and everything
    // locked to the world (light, fog, rain) sit on whole art pixels: `originX` is the playfield's.
    const bgLeft = l.offX - Math.round(fracX * l.scale);
    const bgTop = l.offY - Math.round(fracY * l.scale);
    const left = l.offX;
    const top = l.offY;
    const frame: ScreenFrame = {
      gl,
      canvasW,
      canvasH,
      layout: l,
      originX: left,
      originY: top,
      bgOriginX: bgLeft,
      bgOriginY: bgTop,
      density,
      target: scene.fbo,
      background: layers.background.tex,
      playfield: layers.playfield.tex,
      layerW: layers.background.w,
      layerH: layers.background.h,
      scene: scene.tex,
    };
    if (box) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(box[0], box[1], box[2], box[3]);
      // The light buffer first: it draws elsewhere and binds the scene again.
      const lit = stage.light ? this.prepareLight(stage.light, frame) : null;
      if (lit) this.drawLit(frame, layers.background, layers.playfield, lit, false, bgLeft, bgTop);
      else this.drawLayer(layers.background, toClip(bgLeft, bgTop, layers.background, l.scale, canvasW, canvasH));
      // As the pass contract promises: no vertex array bound on entry.
      gl.bindVertexArray(null);
      this.runPasses(stage.behind, frame);
      // The playfield is premultiplied: it lies over the background and the fog where it has art.
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (lit) this.drawLit(frame, layers.playfield, layers.playfield, lit, true, left, top);
      else this.drawLayer(layers.playfield, toClip(left, top, layers.playfield, l.scale, canvasW, canvasH));
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
      this.runPasses(stage.front, frame);
    }

    // The scene to the canvas through the post chain (without it, pixel for pixel).
    this.post.draw(frame, stage.post ?? NEUTRAL_POST);

    if (layers.ui && visible) {
      // The UI layer stays fixed to the view. Its colours are premultiplied, so it lies over the world.
      gl.enable(gl.SCISSOR_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.drawLayer(layers.ui, toClip(l.offX, l.offY, layers.ui, l.scale, canvasW, canvasH));
      gl.disable(gl.BLEND);
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindVertexArray(null);
    gl.disable(gl.SCISSOR_TEST);
  }

  /** The playfield over the background into `out`, a layer of the same size (for `readPixels`). */
  compose(out: PixelLayer, background: PixelLayer, playfield: PixelLayer): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
    gl.viewport(0, 0, out.w, out.h);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    // Layer row 0 to framebuffer row 0: both are stored top row first.
    const same = [-1, -1, 1, 1] as const;
    this.drawLayer(background, same);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.drawLayer(playfield, same);
    gl.disable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Renders the light buffer under the pass contract, then resets blending as after a pass. */
  private prepareLight(light: StageLight, frame: ScreenFrame): LitFrame {
    const gl = this.gl;
    const lit = light.prepare(frame);
    gl.disable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.bindVertexArray(null);
    return lit;
  }

  /**
   * Draws a layer lit (`COMPOSITE_FS`) over the view: the background with the background's ambient and
   * share of the light, or the playfield with its ambient, the whole light, the moon rim, the glow
   * cores and its unlit mask (`pf`'s, bound for both). Blending is the caller's: off for the opaque
   * background, premultiplied for the playfield.
   */
  private drawLit(f: ScreenFrame, layer: PixelLayer, pf: PixelLayer, lit: LitFrame, playfield: boolean, originX: number, originY: number): void {
    const gl = this.gl;
    const u = this.uLit;
    const l = f.layout;
    const rgb = (loc: WebGLUniformLocation, c: Rgb): void => gl.uniform3f(loc, c[0], c[1], c[2]);
    gl.useProgram(this.litProgram);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, lit.light);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, lit.glow);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, pf.unlit ?? null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, layer.tex);
    gl.uniform1i(u.layer, 0);
    gl.uniform1i(u.light, 1);
    gl.uniform1i(u.glow, 2);
    gl.uniform1i(u.unlit, 3);
    gl.uniform2f(u.layerOrigin, originX, originY);
    gl.uniform1f(u.layerScale, l.scale);
    gl.uniform1f(u.canvasH, f.canvasH);
    gl.uniform4f(u.view, l.offX, l.offY, l.viewW, l.viewH);
    rgb(u.ambient, playfield ? lit.ambient : lit.ambientBg);
    gl.uniform1f(u.lightGain, lit.range * (playfield ? 1 : lit.bgLight));
    gl.uniform1f(u.glowGain, playfield ? lit.range : 0);
    gl.uniform1f(u.unlitGain, playfield ? 1 : 0);
    rgb(u.rim, playfield ? lit.rim : [0, 0, 0]);
    gl.uniform2f(u.moon, lit.moonX, lit.moonY);
    gl.uniform1i(u.rimOffset, lit.rimOffset);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // Nothing later samples the light buffers by accident.
    for (const unit of [gl.TEXTURE1, gl.TEXTURE2, gl.TEXTURE3]) {
      gl.activeTexture(unit);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Runs passes under the contract in `screen.ts`: blending is reset after each. */
  private runPasses(passes: readonly ScreenPass[] | undefined, frame: ScreenFrame): void {
    if (!passes) return;
    const gl = this.gl;
    for (const pass of passes) {
      pass.draw(frame);
      gl.disable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      gl.bindVertexArray(null);
    }
  }

  /** Draws a layer as a quad at `rect` (left, top, right, bottom in clip space). */
  private drawLayer(layer: PixelLayer, rect: readonly [number, number, number, number]): void {
    const gl = this.gl;
    gl.useProgram(this.layerProgram);
    gl.bindVertexArray(this.vao);
    gl.uniform4f(this.uRect, rect[0], rect[1], rect[2], rect[3]);
    gl.bindTexture(gl.TEXTURE_2D, layer.tex);
    gl.uniform1i(this.uLayer, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

/** The clip-space rectangle of a layer whose top-left corner is at device pixel (`left`, `top`). */
function toClip(
  left: number,
  top: number,
  layer: PixelLayer,
  scale: number,
  canvasW: number,
  canvasH: number,
): [number, number, number, number] {
  const right = left + layer.w * scale;
  const bottom = top + layer.h * scale;
  return [(left / canvasW) * 2 - 1, 1 - (top / canvasH) * 2, (right / canvasW) * 2 - 1, 1 - (bottom / canvasH) * 2];
}
