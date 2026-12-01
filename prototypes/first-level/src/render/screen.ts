import { createProgram, uniform } from './glutil';
import { viewScissor, type Layout } from './layout';
import type { PostParams } from './post';
import { SOFT_FS, SOFT_VS } from './shaders/stage.glsl';

/**
 * The full-resolution stage. `present` composes the frame in device pixels into a canvas-sized scene
 * framebuffer, in this order:
 *
 *   1. the background layer (sky, parallax), upscaled with NEAREST
 *   2. `behind` passes: fog and moonbeams (aerial perspective: they lie between the background and the playfield)
 *   3. the playfield layer (tiles, sprites, crisp particles), upscaled with NEAREST over it
 *   4. `front` passes: a thin foreground mist, rain, glow, the lightning flash
 *
 * With the stage's `light`, its light buffer is rendered first, and steps 1 and 3 draw the layers
 * lit instead of plain (the lit composite, see `LitFrame`).
 *
 * Then the post chain (`post.ts`) reads the composed scene, without the HUD, and writes the canvas
 * (screen shake, bloom, grading, vignette, grain), and the UI layer is drawn on top of that.
 *
 * ## The pass contract
 *
 * On entry to `draw(frame)`:
 * - the bound framebuffer is `frame.target` (the scene) and the viewport is the whole target,
 *   `0, 0, canvasW, canvasH`
 * - the scissor test is on, with the box on the view (`frame.layout`)
 * - blending is off, with the FUNC_ADD equation
 * - the active texture unit is TEXTURE0; no vertex array is bound
 *
 * A pass may change freely: its program, vertex arrays, buffers, uniforms, the textures bound to any
 * unit, and blending (enable, function, equation): `present` turns blending off and resets the
 * equation after every pass, so a pass never relies on another pass's blending.
 *
 * A pass that draws elsewhere (its own framebuffer, say a light buffer at half resolution) must,
 * before it returns: bind `frame.target` again, restore the viewport to the whole target, turn the
 * scissor test back on with the box on the view, and leave TEXTURE0 the active unit.
 *
 * A pass must never sample `frame.scene` while drawing into it (it is the bound target in both pass
 * lists: a feedback loop). The layer textures may be sampled at any time.
 */

/** What a pass knows about the frame it draws into. Device pixels, y down from the canvas top. */
export interface ScreenFrame {
  gl: WebGL2RenderingContext;
  /** The drawing buffer's size, device pixels: the canvas backing size unless the browser keeps it smaller. */
  canvasW: number;
  canvasH: number;
  /** The view on the canvas; the scissor is set to it. */
  layout: Layout;
  /** Device position of the top-left corner of pixel-layer pixel (0, 0): the view corner (the playfield has no camera fraction). */
  originX: number;
  originY: number;
  /** The same for the background layer, which alone is shifted by the camera fraction (sky, parallax, the moon). */
  bgOriginX: number;
  bgOriginY: number;
  /** Layer pixels per world pixel. */
  density: 1 | 2;
  /** The framebuffer the pass draws into: the scene. */
  target: WebGLFramebuffer;
  /**
   * The pixel layers of this frame, `layerW` x `layerH` (the grid plus one), RGBA8, NEAREST, texture
   * row 0 the top row. The background is opaque; the playfield is premultiplied and transparent
   * where nothing was drawn.
   */
  background: WebGLTexture;
  playfield: WebGLTexture;
  layerW: number;
  layerH: number;
  /** The composed scene, `canvasW` x `canvasH`, RGBA16F (RGBA8 without `EXT_color_buffer_float`), NEAREST, GL orientation (row 0 the bottom row). */
  scene: WebGLTexture;
}

export interface ScreenPass {
  /** Draws into `frame.target` following the pass contract above. */
  draw(frame: ScreenFrame): void;
}

/** RGB, 0 to 1 per channel (more where light adds up). */
export type Rgb = readonly [number, number, number];

/**
 * What the lit composite needs from the light pass for one frame. With it, `present` draws the
 * background as `bg * (ambientBg + bgLight * light)` and the playfield as
 * `pf * (ambient + light) + rim + glow`, instead of plain copies; playfield pixels that a flashing
 * sprite drew keep their white (the playfield's unlit mask).
 */
export interface LitFrame {
  /**
   * The light and the glow cores over the view (`layout`), at reduced resolution: GL orientation (row
   * 0 the bottom of the view), LINEAR, so they are upsampled bilinearly. Their values are the light
   * divided by `range`.
   */
  light: WebGLTexture;
  glow: WebGLTexture;
  range: number;
  ambient: Rgb;
  ambientBg: Rgb;
  /** The share of the point light the background takes. */
  bgLight: number;
  /** The moon rim on the playfield's edges that face the moon: colour times strength (all 0: none). */
  rim: Rgb;
  /** The moon, device px. */
  moonX: number;
  moonY: number;
  /** How far the rim looks for open space, layer px. */
  rimOffset: number;
}

/** The light of a frame. */
export interface StageLight {
  /**
   * Renders the light buffer for the frame and returns what the composite needs. `present` calls it
   * first, before anything is drawn into the scene, under the pass contract (it draws elsewhere, so
   * it restores the target with `bindTarget`).
   */
  prepare(frame: ScreenFrame): LitFrame;
}

/** The passes of one frame, by where they go in the composition. */
export interface ScreenStage {
  /** Between the background and the playfield. */
  behind?: readonly ScreenPass[];
  /** Over the playfield, under the UI. */
  front?: readonly ScreenPass[];
  /** The light: without it the layers are composed unlit. */
  light?: StageLight;
  /** Post-processing; without it the scene reaches the canvas as composed. */
  post?: PostParams;
}

/**
 * Restores what a pass that drew elsewhere must restore (see the contract above): the scene bound,
 * the viewport on the whole target, the scissor on the view, TEXTURE0 the active unit.
 */
export function bindTarget(f: ScreenFrame): void {
  const gl = f.gl;
  gl.bindFramebuffer(gl.FRAMEBUFFER, f.target);
  gl.viewport(0, 0, f.canvasW, f.canvasH);
  const box = viewScissor(f.layout, f.canvasW, f.canvasH);
  if (box) {
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(box[0], box[1], box[2], box[3]);
  }
  gl.activeTexture(gl.TEXTURE0);
}

/** Sets a `RECT_VS` program's rectangle (device pixels) and target size. */
export function setRect(
  gl: WebGL2RenderingContext,
  rect: WebGLUniformLocation,
  canvas: WebGLUniformLocation,
  f: ScreenFrame,
  left: number,
  top: number,
  right: number,
  bottom: number,
): void {
  gl.uniform4f(rect, left, top, right, bottom);
  gl.uniform2f(canvas, f.canvasW, f.canvasH);
}

/** The view rectangle on the canvas (device pixels) intersected with `left, top, right, bottom`; null when empty. */
export function clipToView(
  f: ScreenFrame,
  left: number,
  top: number,
  right: number,
  bottom: number,
): { left: number; top: number; right: number; bottom: number } | null {
  const l = f.layout;
  const r = {
    left: Math.max(left, l.offX),
    top: Math.max(top, l.offY),
    right: Math.min(right, l.offX + l.viewW),
    bottom: Math.min(bottom, l.offY + l.viewH),
  };
  return r.right > r.left && r.bottom > r.top ? r : null;
}

/** World pixels to device pixels for one frame. */
export interface WorldView {
  /** Device pixel of world (0, 0). */
  x0: number;
  y0: number;
  /** Device pixels per world pixel. */
  ppw: number;
  /** World pixel at the top-left corner of the view, as presented. */
  camX: number;
  camY: number;
}

/**
 * The mapping for a frame whose pixel layer was drawn with the camera at layer pixel (`layerX`,
 * `layerY`): world x lies at device `x0 + x * ppw`, exactly on the presented world pixels.
 */
export function worldView(f: ScreenFrame, layerX: number, layerY: number): WorldView {
  const s = f.layout.scale;
  const ppw = s * f.density;
  const x0 = f.originX - layerX * s;
  const y0 = f.originY - layerY * s;
  return { x0, y0, ppw, camX: (f.layout.offX - x0) / ppw, camY: (f.layout.offY - y0) / ppw };
}

/** Shapes of a soft quad. */
export const SHAPE = { solid: 0, streak: 1, glow: 2 } as const;

const MAX_QUADS = 2048;
/** x, y, u, v, shape as float32; r, g, b, a as normalised bytes. */
const VERTEX_BYTES = 24;

/**
 * Additive quads in device pixels with soft shapes: a solid fill, a streak (soft across, brightest
 * at its head) and a round glow. Colours are 0xRRGGBBAA; alpha scales the added light.
 * Use: `begin(frame)`, any number of quads, `flush()`.
 */
export class SoftQuads {
  private readonly program: WebGLProgram;
  private readonly uCanvas: WebGLUniformLocation;
  private readonly vao: WebGLVertexArrayObject;
  private readonly vbo: WebGLBuffer;
  private readonly data = new ArrayBuffer(MAX_QUADS * 4 * VERTEX_BYTES);
  private readonly f32 = new Float32Array(this.data);
  private readonly u8 = new Uint8Array(this.data);
  private count = 0;
  private canvasW = 1;
  private canvasH = 1;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.program = createProgram(gl, SOFT_VS, SOFT_FS);
    this.uCanvas = uniform(gl, this.program, 'u_canvas');
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, VERTEX_BYTES, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, VERTEX_BYTES, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, VERTEX_BYTES, 16);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, VERTEX_BYTES, 20);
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

  begin(f: ScreenFrame): void {
    this.count = 0;
    this.canvasW = f.canvasW;
    this.canvasH = f.canvasH;
  }

  /**
   * A streak from its head (`x`, `y`) back along (`dx`, `dy`) to its tail, `width` device pixels
   * wide. The head is the bright end.
   */
  streak(x: number, y: number, dx: number, dy: number, width: number, rgba: number): void {
    const len = Math.hypot(dx, dy);
    if (len === 0) return;
    // Half the width, across the streak.
    const nx = (-dy / len) * width * 0.5;
    const ny = (dx / len) * width * 0.5;
    const tx = x - dx;
    const ty = y - dy;
    this.quad(x - nx, y - ny, -1, 1, x + nx, y + ny, 1, 1, tx - nx, ty - ny, -1, 0, tx + nx, ty + ny, 1, 0, SHAPE.streak, rgba);
  }

  /** A round glow of `radius` device pixels, brightest in the centre. */
  glow(x: number, y: number, radius: number, rgba: number): void {
    const r = radius;
    this.quad(x - r, y - r, -1, -1, x + r, y - r, 1, -1, x - r, y + r, -1, 1, x + r, y + r, 1, 1, SHAPE.glow, rgba);
  }

  /** A solid rectangle. */
  fill(x: number, y: number, w: number, h: number, rgba: number): void {
    this.quad(x, y, 0, 0, x + w, y, 0, 0, x, y + h, 0, 0, x + w, y + h, 0, 0, SHAPE.solid, rgba);
  }

  /** Draws the queued quads additively into the bound framebuffer and empties the batch. */
  flush(): void {
    if (this.count === 0) return;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.uCanvas, this.canvasW, this.canvasH);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.u8, 0, this.count * 4 * VERTEX_BYTES);
    gl.drawElements(gl.TRIANGLES, this.count * 6, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
    this.count = 0;
  }

  /** Four corners in the order top left, top right, bottom left, bottom right, each with its shape coordinate. */
  private quad(
    x0: number, y0: number, u0: number, v0: number,
    x1: number, y1: number, u1: number, v1: number,
    x2: number, y2: number, u2: number, v2: number,
    x3: number, y3: number, u3: number, v3: number,
    shape: number,
    rgba: number,
  ): void {
    if ((rgba & 0xff) === 0) return;
    if (this.count === MAX_QUADS) this.flush();
    const v = this.count * 4;
    this.vertex(v, x0, y0, u0, v0, shape, rgba);
    this.vertex(v + 1, x1, y1, u1, v1, shape, rgba);
    this.vertex(v + 2, x2, y2, u2, v2, shape, rgba);
    this.vertex(v + 3, x3, y3, u3, v3, shape, rgba);
    this.count++;
  }

  private vertex(i: number, x: number, y: number, u: number, v: number, shape: number, rgba: number): void {
    const f = i * (VERTEX_BYTES / 4);
    this.f32[f] = x;
    this.f32[f + 1] = y;
    this.f32[f + 2] = u;
    this.f32[f + 3] = v;
    this.f32[f + 4] = shape;
    const c = i * VERTEX_BYTES + 20;
    this.u8[c] = (rgba >>> 24) & 0xff;
    this.u8[c + 1] = (rgba >>> 16) & 0xff;
    this.u8[c + 2] = (rgba >>> 8) & 0xff;
    this.u8[c + 3] = rgba & 0xff;
  }
}
