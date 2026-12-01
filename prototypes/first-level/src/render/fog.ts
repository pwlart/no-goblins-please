import type { Sheet } from './assets';
import { createProgram, uniform } from './glutil';
import { layerBottom, PARALLAX_FACTORS, tileOffset, zoneColumns } from './parallax';
import type { Quality } from './quality';
import { clipToView, setRect, type ScreenFrame, type WorldView } from './screen';
import { FOG_FS, MOONBEAM_FS } from './shaders/fog.glsl';
import { RECT_VS } from './shaders/stage.glsl';
import { MOON } from './sky';
import { T, tileAt, type Level } from '../sim/level';

/**
 * Fog and moonbeams, full-resolution passes. Both lie between the background and the playfield
 * (aerial perspective): they veil the distance, never the hero. A thin foreground mist on the floor
 * goes over the playfield.
 *
 * Fog: two or three layers of value noise computed in the shader, each scrolling with its own
 * parallax factor and drifting slowly with the tick, thicker towards the world's floor, tinted per
 * zone. A band of ground mist lies on the floor line in the graveyard zones and on the bridge.
 *
 * Moonbeams (High only): shafts of moonlight from a radial march towards the moon through the alpha
 * of the monastery's mid background layer, so the ruins and trees cast long shadow rays and the
 * arches let light through. Only a box around the moon is computed; the beams fade out before its
 * edge.
 */

const TILE = 16;

/** Fog colour per zone, 0xRRGGBB. Unknown zones use the gate's (the simulation's default zone). */
export const FOG_TINTS: Readonly<Record<string, number>> = {
  /** Graveyard at the gate: cold moonlit blue. */
  gate: 0x7a88b0,
  /** Cloister: blue with a touch of lavender, as in the moonlit monastery concept. */
  cloister: 0x8a8cb8,
  /** Shrine: muted mauve, warmed by its candles. */
  shrine: 0x94849c,
  /** Cliff: grey teal, the storm coming in. */
  cliff: 0x6c868c,
  /** Bridge: slate teal in the rain. */
  bridge: 0x5a7c80,
  /** Arena: dark, red-tinged. */
  arena: 0x6a5660,
};
const DEFAULT_TINT = FOG_TINTS.gate;
/** Half the width, in tiles, over which the fog colour crossfades between zones. */
const TINT_BLEND_TILES = 8;
/** Zones with ground mist: the graveyard (gate and cloister) and the bridge. */
export const MIST_ZONES: readonly string[] = ['gate', 'cloister', 'bridge'];
/** Half the width, in tiles, over which ground mist fades between zones. */
const MIST_BLEND_TILES = 6;
/** The ground mist band around the floor line, world px (in step with `mistBand` in the shader). */
export const MIST_BAND = { top: -28, bottom: 16 } as const;
/** Opacity of thick mist behind the playfield and of the thin mist in front of it. */
const MIST_BEHIND = 0.5;
const MIST_FRONT = 0.16;
/** Fog layers and noise octaves by quality. Low keeps two layers with cheaper single-octave noise. */
export const FOG_QUALITY: Record<Quality, { layers: number; octaves: number }> = {
  high: { layers: 3, octaves: 3 },
  standard: { layers: 2, octaves: 2 },
  low: { layers: 2, octaves: 1 },
};
/** Overall fog opacity. */
const FOG_STRENGTH = 1;
/** Moonbeam brightness on a fully monastery view. */
const MOONBEAM_STRENGTH = 0.7;
/** Radius of the bright halo round the moon, world pixels. */
const MOON_GLOW = 60;
/** Distance from the moon, world pixels, at which the beams have faded out. */
export const MOONBEAM_REACH = 220;

/**
 * A colour per zone (0xRRGGBB) at the centre of the view: the colours of the columns within
 * `TINT_BLEND_TILES` of it, averaged channel by channel, so it crossfades between zones. Zones
 * missing from `colours` get `fallback`.
 */
export function zoneColour(level: Level, camX: number, viewW: number, colours: Readonly<Record<string, number>>, fallback: number): number {
  const cols = zoneColumns(level);
  const centre = Math.floor((camX + viewW / 2) / TILE);
  let r = 0;
  let g = 0;
  let b = 0;
  const n = 2 * TINT_BLEND_TILES + 1;
  for (let tx = centre - TINT_BLEND_TILES; tx <= centre + TINT_BLEND_TILES; tx++) {
    const c = colours[cols[Math.min(cols.length - 1, Math.max(0, tx))]] ?? fallback;
    r += (c >> 16) & 0xff;
    g += (c >> 8) & 0xff;
    b += c & 0xff;
  }
  return (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n);
}

/**
 * A vector of numbers per zone at the centre of the view: the vectors of the columns within
 * `TINT_BLEND_TILES` of it, averaged element by element (the crossfade of `zoneColour`, for any
 * numbers). Zones missing from `vectors` get `fallback`.
 */
export function zoneAverage(
  level: Level,
  camX: number,
  viewW: number,
  vectors: Readonly<Record<string, readonly number[]>>,
  fallback: readonly number[],
): number[] {
  const cols = zoneColumns(level);
  const centre = Math.floor((camX + viewW / 2) / TILE);
  const sum = fallback.map(() => 0);
  const n = 2 * TINT_BLEND_TILES + 1;
  for (let tx = centre - TINT_BLEND_TILES; tx <= centre + TINT_BLEND_TILES; tx++) {
    const v = vectors[cols[Math.min(cols.length - 1, Math.max(0, tx))]] ?? fallback;
    for (let i = 0; i < sum.length; i++) sum[i] += v[i];
  }
  return sum.map((x) => x / n);
}

/** The fog colour at the centre of the view: the zone tints of the columns around it, averaged. */
export function fogTint(level: Level, camX: number, viewW: number): number {
  return zoneColour(level, camX, viewW, FOG_TINTS, DEFAULT_TINT);
}

/** Ground mist at the centre of the view (0 to 1): the share of mist-zone columns around it. */
export function mistAmount(level: Level, camX: number, viewW: number): number {
  const cols = zoneColumns(level);
  const centre = Math.floor((camX + viewW / 2) / TILE);
  let mist = 0;
  for (let tx = centre - MIST_BLEND_TILES; tx <= centre + MIST_BLEND_TILES; tx++) {
    if (MIST_ZONES.includes(cols[Math.min(cols.length - 1, Math.max(0, tx))])) mist++;
  }
  return mist / (2 * MIST_BLEND_TILES + 1);
}

/** Half the width, in tiles, over which the floor line crossfades between zones. */
const FLOOR_BLEND_TILES = 8;

function walkable(t: number): boolean {
  return t === T.Solid || t === T.OneWay;
}

/**
 * The lowest walkable top of a tile column, as a tile row: the lowest solid or one-way tile with no
 * solid or one-way tile above it. That is the ground, also a bridge deck over the void, and not a
 * ledge above the ground. -1 for a column with nothing to stand on.
 */
function lowestTop(level: Level, tx: number): number {
  for (let ty = level.h - 1; ty >= 0; ty--) {
    if (walkable(tileAt(level, tx, ty)) && (ty === 0 || !walkable(tileAt(level, tx, ty - 1)))) return ty;
  }
  return -1;
}

/** The most common of `rows` (ties go to the lower line); null for none. */
function mostCommon(rows: readonly number[]): number | null {
  const counts = new Map<number, number>();
  for (const ty of rows) counts.set(ty, (counts.get(ty) ?? 0) + 1);
  let best: number | null = null;
  let bestN = 0;
  for (const [ty, n] of counts) {
    if (n > bestN || (n === bestN && best !== null && ty > best)) {
      best = ty;
      bestN = n;
    }
  }
  return best;
}

const floorCache = new WeakMap<Level, number[]>();

/**
 * The floor line of every tile column, world y: the most common lowest walkable top (see
 * `lowestTop`) of the column's zone. A zone with nothing to stand on uses the whole level's, and a
 * level with nothing at all the top of its bottom row. Cached per level.
 */
function floorColumns(level: Level): number[] {
  const hit = floorCache.get(level);
  if (hit) return hit;
  const zones = zoneColumns(level);
  const tops: number[] = [];
  for (let tx = 0; tx < level.w; tx++) tops.push(lowestTop(level, tx));
  const byZone = new Map<string, number[]>();
  tops.forEach((ty, tx) => {
    if (ty < 0) return;
    const list = byZone.get(zones[tx]) ?? [];
    list.push(ty);
    byZone.set(zones[tx], list);
  });
  const fallback = mostCommon(tops.filter((ty) => ty >= 0)) ?? level.h - 1;
  const zoneFloor = new Map<string, number>();
  for (const [zone, rows] of byZone) zoneFloor.set(zone, mostCommon(rows) ?? fallback);
  const out = zones.map((z) => (zoneFloor.get(z) ?? fallback) * TILE);
  floorCache.set(level, out);
  return out;
}

/**
 * World y of the floor line at the centre of the view: each zone's most common ground (a bridge deck
 * over the void counts, a ledge above the ground does not), crossfaded between zones over the
 * columns around the centre, like the fog colour. The ground mist and the fog's density hang on it,
 * so they stay put when the camera moves.
 */
export function floorLine(level: Level, camX: number, viewW: number): number {
  const cols = floorColumns(level);
  const centre = Math.floor((camX + viewW / 2) / TILE);
  let sum = 0;
  for (let tx = centre - FLOOR_BLEND_TILES; tx <= centre + FLOOR_BLEND_TILES; tx++) {
    sum += cols[Math.min(cols.length - 1, Math.max(0, tx))];
  }
  return sum / (2 * FLOOR_BLEND_TILES + 1);
}

export interface FogParams {
  tint: number;
  mist: number;
  /** World y of the floor line. */
  floor: number;
  /** Lightning level, 0 to 1: the fog lights up. */
  flash: number;
  /** Ticks, fractional between ticks. */
  time: number;
  quality: Quality;
}

export class FogPass {
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly u: Record<string, WebGLUniformLocation>;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.program = createProgram(gl, RECT_VS, FOG_FS);
    this.vao = gl.createVertexArray();
    const names = ['rect', 'canvas', 'origin', 'ppw', 'cam', 'canvasH', 'time', 'tint', 'strength', 'floor', 'mist', 'mistAlpha', 'layers', 'octaves', 'flash'];
    this.u = Object.fromEntries(names.map((n) => [n, uniform(gl, this.program, `u_${n}`)]));
  }

  /** The fog layers and thick ground mist over the whole view, behind the playfield. */
  drawBehind(f: ScreenFrame, v: WorldView, p: FogParams): void {
    const l = f.layout;
    this.draw(f, v, p, FOG_QUALITY[p.quality].layers, MIST_BEHIND, l.offX, l.offY, l.offX + l.viewW, l.offY + l.viewH);
  }

  /** A thin veil of the ground mist over the playfield, drawn only over the mist band. */
  drawFront(f: ScreenFrame, v: WorldView, p: FogParams): void {
    if (p.mist <= 0) return;
    const top = v.y0 + (p.floor + MIST_BAND.top) * v.ppw;
    const bottom = v.y0 + (p.floor + MIST_BAND.bottom) * v.ppw;
    const box = clipToView(f, f.layout.offX, Math.floor(top), f.layout.offX + f.layout.viewW, Math.ceil(bottom));
    if (box) this.draw(f, v, p, 0, MIST_FRONT, box.left, box.top, box.right, box.bottom);
  }

  private draw(
    f: ScreenFrame,
    v: WorldView,
    p: FogParams,
    layers: number,
    mistAlpha: number,
    left: number,
    top: number,
    right: number,
    bottom: number,
  ): void {
    const gl = this.gl;
    const u = this.u;
    gl.useProgram(this.program);
    setRect(gl, u.rect, u.canvas, f, left, top, right, bottom);
    gl.uniform2f(u.origin, v.x0, v.y0);
    gl.uniform1f(u.ppw, v.ppw);
    gl.uniform2f(u.cam, v.camX, v.camY);
    gl.uniform1f(u.canvasH, f.canvasH);
    // Wrapped so the float keeps its precision in long sessions; the noise drifts smoothly over the wrap
    // only every 100000 ticks (28 minutes), where a jump is acceptable.
    gl.uniform1f(u.time, p.time % 100000);
    gl.uniform3f(u.tint, ((p.tint >> 16) & 0xff) / 255, ((p.tint >> 8) & 0xff) / 255, (p.tint & 0xff) / 255);
    gl.uniform1f(u.strength, FOG_STRENGTH);
    gl.uniform1f(u.floor, p.floor);
    gl.uniform1f(u.mist, p.mist);
    gl.uniform1f(u.mistAlpha, mistAlpha);
    gl.uniform1i(u.layers, layers);
    gl.uniform1i(u.octaves, FOG_QUALITY[p.quality].octaves);
    gl.uniform1f(u.flash, p.flash);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

export interface MoonbeamParams {
  /** The monastery mid layer; without its texture there are no moonbeams. */
  mid: Sheet | undefined;
  /** The background's camera in world pixels, as given to `drawParallax`. */
  camX: number;
  camY: number;
  mapH: number;
  viewH: number;
  /** Monastery share of the view (1 - storm share). */
  share: number;
  /** Ticks, fractional between ticks: the beams drift. */
  time: number;
}

export class MoonbeamPass {
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly u: Record<string, WebGLUniformLocation>;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.program = createProgram(gl, RECT_VS, MOONBEAM_FS);
    this.vao = gl.createVertexArray();
    const names = ['rect', 'canvas', 'mid', 'midSize', 'midScale', 'midShift', 'midTop', 'layerOrigin', 'layerScale', 'moon', 'glow', 'reach', 'time', 'strength', 'canvasH'];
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
    const ppw = d * s;
    // The moon sits at a fixed place in the view, drawn into the layer at whole pixels.
    const moonX = f.bgOriginX + (MOON.x + 0.5) * ppw;
    const moonY = f.bgOriginY + (MOON.y + 0.5) * ppw;
    const reach = MOONBEAM_REACH * ppw;
    const box = clipToView(f, Math.floor(moonX - reach), Math.floor(moonY - reach), Math.ceil(moonX + reach), Math.ceil(moonY + reach));
    if (!box) return;
    // The layer's placement, exactly as `drawParallax` puts it into the pixel layer.
    const scale = p.mid?.scale ?? 1;
    const shift = tileOffset(p.camX, PARALLAX_FACTORS.mid, d, img.width * scale);
    const top = Math.round(layerBottom(p.camY, p.mapH, p.viewH) * d) - img.height * scale;
    gl.useProgram(this.program);
    setRect(gl, u.rect, u.canvas, f, box.left, box.top, box.right, box.bottom);
    gl.bindTexture(gl.TEXTURE_2D, tex.tex);
    gl.uniform1i(u.mid, 0);
    gl.uniform2f(u.midSize, img.width, img.height);
    gl.uniform1f(u.midScale, scale);
    gl.uniform1f(u.midShift, shift);
    gl.uniform1f(u.midTop, top);
    gl.uniform2f(u.layerOrigin, f.bgOriginX, f.bgOriginY);
    gl.uniform1f(u.layerScale, s);
    gl.uniform2f(u.moon, moonX, moonY);
    gl.uniform1f(u.glow, MOON_GLOW * ppw);
    gl.uniform1f(u.reach, reach);
    gl.uniform1f(u.time, p.time % 100000);
    gl.uniform1f(u.strength, MOONBEAM_STRENGTH * p.share);
    gl.uniform1f(u.canvasH, f.canvasH);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
