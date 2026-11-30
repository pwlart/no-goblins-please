import type { Sheet } from './assets';
import { createProgram, uniform } from './gl';
import { layerBottom, PARALLAX_FACTORS, tileOffset, zoneColumns, type BgSet } from './parallax';
import type { Quality } from './quality';
import type { ScreenFrame, WorldView } from './screen';
import { FOG_FS, FULL_VS, MOONBEAM_FS } from './shaders/fog.glsl';
import { MOON } from './sky';
import type { Level } from '../sim/level';

/**
 * Fog and moonbeams, full-resolution passes over the world.
 *
 * Fog: up to three layers of value noise computed in the shader, each scrolling with its own
 * parallax factor and drifting slowly with the tick, thicker towards the bottom of the view, tinted
 * per background set. A band of ground mist lies at the bottom of the view in the graveyard zones
 * and on the bridge.
 *
 * Moonbeams (High only): a radial blur towards the moon of the moonlit sky, masked by the alpha of
 * the monastery's mid background layer, so its arches and windows let soft shafts through.
 */

/** Fog colour per background set, 0xRRGGBB: cold blue-grey in the monastery, slate-teal in the storm. */
export const FOG_TINTS: Record<BgSet, number> = { monastery: 0x8390b2, storm: 0x5a7c80 };
/** Zones with ground mist: the graveyard (gate and cloister) and the bridge. */
export const MIST_ZONES: readonly string[] = ['gate', 'cloister', 'bridge'];
/** Half the width, in tiles, over which ground mist fades between zones. */
const MIST_BLEND_TILES = 6;
/** Fog layers and noise octaves by quality. */
export const FOG_QUALITY: Record<Quality, { layers: number; octaves: number }> = {
  high: { layers: 3, octaves: 3 },
  standard: { layers: 2, octaves: 2 },
  low: { layers: 1, octaves: 2 },
};
/** Overall fog opacity. */
const FOG_STRENGTH = 1;
/** Moonbeam brightness on a fully monastery view. */
const MOONBEAM_STRENGTH = 0.32;
/** Radius of the moonlit sky around the moon, world pixels. */
const MOON_GLOW = 95;

/** Ground mist at the centre of the view (0 to 1): the share of mist-zone columns around it. */
export function mistAmount(level: Level, camX: number, viewW: number): number {
  const cols = zoneColumns(level);
  const centre = Math.floor((camX + viewW / 2) / 16);
  let mist = 0;
  for (let tx = centre - MIST_BLEND_TILES; tx <= centre + MIST_BLEND_TILES; tx++) {
    if (MIST_ZONES.includes(cols[Math.min(cols.length - 1, Math.max(0, tx))])) mist++;
  }
  return mist / (2 * MIST_BLEND_TILES + 1);
}

/** The fog colour for a storm share (0 monastery, 1 storm), as 0xRRGGBB. */
export function fogTint(storm: number): number {
  const a = FOG_TINTS.monastery;
  const b = FOG_TINTS.storm;
  const ch = (s: number): number => Math.round(((a >> s) & 0xff) * (1 - storm) + ((b >> s) & 0xff) * storm);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export interface FogParams {
  tint: number;
  mist: number;
  /** Lightning level, 0 to 1: the fog lights up. */
  flash: number;
  /** Ticks, fractional between ticks. */
  time: number;
  quality: Quality;
  viewW: number;
  viewH: number;
}

export class FogPass {
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly u: Record<string, WebGLUniformLocation>;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.program = createProgram(gl, FULL_VS, FOG_FS);
    this.vao = gl.createVertexArray();
    const names = ['origin', 'ppw', 'cam', 'view', 'canvasH', 'time', 'tint', 'strength', 'mist', 'layers', 'octaves', 'flash'];
    this.u = Object.fromEntries(names.map((n) => [n, uniform(gl, this.program, `u_${n}`)]));
  }

  draw(f: ScreenFrame, v: WorldView, p: FogParams): void {
    const gl = this.gl;
    const u = this.u;
    const q = FOG_QUALITY[p.quality];
    gl.useProgram(this.program);
    gl.uniform2f(u.origin, v.x0, v.y0);
    gl.uniform1f(u.ppw, v.ppw);
    gl.uniform2f(u.cam, v.camX, v.camY);
    gl.uniform2f(u.view, p.viewW, p.viewH);
    gl.uniform1f(u.canvasH, f.canvasH);
    // Wrapped so the float keeps its precision in long sessions; the noise drifts smoothly over the wrap
    // only every 100000 ticks (28 minutes), where a jump is acceptable.
    gl.uniform1f(u.time, p.time % 100000);
    gl.uniform3f(u.tint, ((p.tint >> 16) & 0xff) / 255, ((p.tint >> 8) & 0xff) / 255, (p.tint & 0xff) / 255);
    gl.uniform1f(u.strength, FOG_STRENGTH);
    gl.uniform1f(u.mist, p.mist);
    gl.uniform1i(u.layers, q.layers);
    gl.uniform1i(u.octaves, q.octaves);
    gl.uniform1f(u.flash, p.flash);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}

export interface MoonbeamParams {
  /** The monastery mid layer; without its texture there are no moonbeams. */
  mid: Sheet | undefined;
  /** Camera in world pixels, as given to `drawParallax`. */
  camX: number;
  camY: number;
  mapH: number;
  viewH: number;
  /** Monastery share of the view (1 - storm share). */
  share: number;
}

export class MoonbeamPass {
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly u: Record<string, WebGLUniformLocation>;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.program = createProgram(gl, FULL_VS, MOONBEAM_FS);
    this.vao = gl.createVertexArray();
    const names = ['mid', 'midSize', 'midScale', 'midShift', 'midTop', 'layerOrigin', 'layerScale', 'moon', 'glow', 'strength', 'canvasH'];
    this.u = Object.fromEntries(names.map((n) => [n, uniform(gl, this.program, `u_${n}`)]));
  }

  draw(f: ScreenFrame, p: MoonbeamParams): void {
    const tex = p.mid?.tex;
    const img = p.mid?.image;
    if (!tex || !img || p.share <= 0) return;
    const gl = this.gl;
    const u = this.u;
    const d = f.density;
    const s = f.layout.scale;
    // The layer's placement, exactly as `drawParallax` puts it into the pixel layer.
    const scale = p.mid?.scale ?? 1;
    const shift = tileOffset(p.camX, PARALLAX_FACTORS.mid, d, img.width * scale);
    const top = Math.round(layerBottom(p.camY, p.mapH, p.viewH) * d) - img.height * scale;
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex.tex);
    gl.uniform1i(u.mid, 0);
    gl.uniform2f(u.midSize, img.width, img.height);
    gl.uniform1f(u.midScale, scale);
    gl.uniform1f(u.midShift, shift);
    gl.uniform1f(u.midTop, top);
    gl.uniform2f(u.layerOrigin, f.originX, f.originY);
    gl.uniform1f(u.layerScale, s);
    // The moon sits at a fixed place in the view, drawn into the layer at whole pixels.
    gl.uniform2f(u.moon, f.originX + (MOON.x + 0.5) * d * s, f.originY + (MOON.y + 0.5) * d * s);
    gl.uniform1f(u.glow, MOON_GLOW * d * s);
    gl.uniform1f(u.strength, MOONBEAM_STRENGTH * p.share);
    gl.uniform1f(u.canvasH, f.canvasH);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}
