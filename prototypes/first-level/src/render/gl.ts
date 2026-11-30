import { computeLayout, type Layout } from './layout';

/**
 * WebGL2 renderer with two resolutions:
 *
 *   pixel layer   an RGBA8 framebuffer at art resolution, (grid.w + 1) x (grid.h + 1).
 *                 The extra column and row cover the gap when `present` shifts the
 *                 layer by the fractional camera position.
 *   present       draws the layer to the canvas, scaled by a whole factor with NEAREST
 *                 sampling, clipped to the centred view on a #05060c frame.
 *
 * A frame: `beginPixels()`, any number of `rect(...)`, `endPixels()`, `present(fracX, fracY)`.
 */
export interface Renderer {
  /** Pixel grid size in art pixels, e.g. 320 x 180. The pixel layer is one larger in each direction. */
  grid: { w: number; h: number };
  /** Sets the canvas backing size to `round(css * dpr)` and recomputes the layout. */
  resize(cssW: number, cssH: number, dpr: number): void;
  /** Starts drawing into the pixel layer and clears it to opaque black. */
  beginPixels(): void;
  /**
   * Queues a solid rectangle in pixel-layer pixels, origin at the top left, y down.
   * `rgba` is packed as 0xRRGGBBAA; alpha below 0xff blends over what is already there.
   */
  rect(x: number, y: number, w: number, h: number, rgba: number): void;
  /** Draws the queued rectangles. */
  endPixels(): void;
  /**
   * Draws the pixel layer to the canvas, shifted left and up by `frac * scale` device
   * pixels (rounded to whole device pixels). `fracX` and `fracY` are the fractional
   * camera position in art pixels, in [0, 1).
   */
  present(fracX: number, fracY: number): void;
  /**
   * The pixel layer as RGBA bytes, (grid.w + 1) x (grid.h + 1) pixels, rows from the TOP
   * down: pixel (x, y) starts at index ((y * (grid.w + 1)) + x) * 4, with y = 0 the top row
   * as drawn by `rect`. (The layer texture is stored top row first, so GL's bottom-up
   * `readPixels` order already is top-down image order.)
   */
  readPixels(): Uint8Array;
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

  const layer = createPixelLayer(gl, grid.w + 1, grid.h + 1);
  const quads = new QuadBatch(gl);
  const presentPass = new PresentPass(gl);
  let layout: Layout = computeLayout(canvas.width, canvas.height, grid.w, grid.h);

  return {
    grid: { w: grid.w, h: grid.h },

    resize(cssW, cssH, dpr) {
      const w = Math.round(cssW * dpr);
      const h = Math.round(cssH * dpr);
      // Assigning the size clears the canvas, so only do it on a change.
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      layout = computeLayout(w, h, grid.w, grid.h);
    },

    beginPixels() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, layer.fbo);
      gl.viewport(0, 0, layer.w, layer.h);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      quads.begin(layer.w, layer.h);
    },

    rect(x, y, w, h, rgba) {
      quads.rect(x, y, w, h, rgba);
    },

    endPixels() {
      quads.flush();
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },

    present(fracX, fracY) {
      presentPass.draw(layer, layout, canvas.width, canvas.height, fracX, fracY);
    },

    readPixels() {
      const out = new Uint8Array(layer.w * layer.h * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, layer.fbo);
      gl.readPixels(0, 0, layer.w, layer.h, gl.RGBA, gl.UNSIGNED_BYTE, out);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return out;
    },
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
function createProgram(gl: WebGL2RenderingContext, vsSource: string, fsSource: string): WebGLProgram {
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

function uniform(gl: WebGL2RenderingContext, program: WebGLProgram, name: string): WebGLUniformLocation {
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
  o_color = vec4(texture(u_layer, v_uv).rgb, 1.0);
}`;

/** Draws the pixel layer to the canvas at the layout's whole-number scale. */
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

  draw(layer: PixelLayer, l: Layout, canvasW: number, canvasH: number, fracX: number, fracY: number): void {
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
    const left = l.offX - Math.round(fracX * l.scale);
    const top = l.offY - Math.round(fracY * l.scale);
    const right = left + layer.w * l.scale;
    const bottom = top + layer.h * l.scale;

    gl.useProgram(this.program);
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
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    gl.disable(gl.SCISSOR_TEST);
  }
}
