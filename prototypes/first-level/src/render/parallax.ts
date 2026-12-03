import type { Assets } from './assets';
import { framedMapH } from '../app/camera';
import type { Renderer } from './gl';
import { drawMarchers } from './eggs';
import { drawFarFigures, type FigureState } from './figures';
import { zoneAt, type Level } from '../sim/level';

/** The two background sets. */
export type BgSet = 'monastery' | 'storm';

const SETS: readonly BgSet[] = ['monastery', 'storm'];
const LAYERS = ['far', 'mid', 'near'] as const;
/** Horizontal scroll factor of each layer, relative to the camera. */
export const PARALLAX_FACTORS = { far: 0.15, mid: 0.35, near: 0.6 } as const;
/** Vertical factor of every layer. */
export const VERTICAL_FACTOR = 0.2;
/** Brightness the far layers fall to as lightning silhouettes them (of 255). */
const SILHOUETTE = 18;
/** Width of the crossfade between the sets, in tiles, centred on the cliff zone start. */
export const CROSSFADE_TILES = 12;

const TILE_PX = 16;
/** Zones drawn with the storm set; every other zone uses the monastery set. Lightning strikes there. */
const STORM_ZONES = new Set(['cliff', 'bridge', 'arena']);

export function isStormZone(zone: string): boolean {
  return STORM_ZONES.has(zone);
}

/** Positive modulo. */
export function wrap(v: number, m: number): number {
  return ((v % m) + m) % m;
}

/**
 * The whole layer pixels a layer is shifted left by, in `[0, layerW)`. Computed in world pixels
 * (camera times factor), mapped to layer pixels and rounded there, so there is no half-pixel jitter.
 * Works for negative cameras.
 */
export function tileOffset(camWorld: number, factor: number, density: number, layerW: number): number {
  return wrap(Math.round(camWorld * factor * density), layerW);
}

/** The storm share (0 to 1) of a crossfade centred on tile `cliffStart`; null means no storm part. */
export function stormWeight(cliffStart: number | null, tx: number): number {
  if (cliffStart === null) return 0;
  const t = (tx - (cliffStart - CROSSFADE_TILES / 2)) / CROSSFADE_TILES;
  return Math.min(1, Math.max(0, t));
}

const cliffCache = new WeakMap<Level, number | null>();

/**
 * Tile column where the storm set starts: the `cliff` zone, else the first other storm zone, else
 * null. Cached per level (zone lookup re-parses the header).
 */
export function stormStart(level: Level): number | null {
  const hit = cliffCache.get(level);
  if (hit !== undefined) return hit;
  let first: number | null = null;
  for (let tx = 0; tx < level.w; tx++) {
    const z = zoneAt(level, tx);
    if (z === 'cliff') {
      first = tx;
      break;
    }
    if (first === null && STORM_ZONES.has(z)) first = tx;
  }
  cliffCache.set(level, first);
  return first;
}

const columnCache = new WeakMap<Level, string[]>();

/** The zone of every tile column, cached per level. */
export function zoneColumns(level: Level): string[] {
  let cols = columnCache.get(level);
  if (cols === undefined) {
    cols = [];
    for (let tx = 0; tx < level.w; tx++) cols.push(zoneAt(level, tx));
    columnCache.set(level, cols);
  }
  return cols;
}

/** The zone at the horizontal centre of the view, for a camera at `camWorldX` world pixels. */
export function zoneInView(level: Level, camWorldX: number, viewW: number): string {
  const cols = zoneColumns(level);
  const tx = Math.floor((camWorldX + viewW / 2) / TILE_PX);
  return cols[Math.min(cols.length - 1, Math.max(0, tx))];
}

/** Storm share at the horizontal centre of the view, for a camera at `camWorldX` world pixels. */
export function zoneBlend(level: Level, camWorldX: number, viewW: number): number {
  return stormWeight(stormStart(level), (camWorldX + viewW / 2) / TILE_PX);
}

/**
 * Screen y (world pixels) of the bottom edge of a layer. At the lowest camera the bottom edge sits
 * on the floor line (the map bottom minus one tile); above that it moves with `VERTICAL_FACTOR`.
 */
export function layerBottom(camWorldY: number, levelH: number, viewH: number): number {
  const mapH = framedMapH(levelH, viewH);
  const floorLine = (mapH - 1) * TILE_PX;
  const camMax = mapH * TILE_PX - viewH;
  return floorLine - camMax - VERTICAL_FACTOR * (camWorldY - camMax);
}

/**
 * Draws the parallax layers into the pixel layer, behind tiles and sprites. `camX`, `camY` are the
 * camera in world pixels; `stormShare` is the storm share (0 monastery, 1 storm). Layers that are
 * missing are skipped; `layers` limits which are drawn (tests). While they crossfade the monastery layer is opaque and the storm layer is drawn over it with the storm share as alpha.
 * `silhouette` (0 to 1) darkens the far layers towards black, against a sky lit by lightning. With a
 * `tick` the storm's far layer also carries its easter egg (see `drawMarchers`), and with `figures` the far layers carry the shrine thief, the storm giant and the watching peak (see `drawFarFigures`; the giant shows in `silhouette`, the lightning level).
 */
export function drawParallax(
  r: Renderer,
  assets: Assets,
  stormShare: number,
  camX: number,
  camY: number,
  mapH: number,
  layers: readonly (typeof LAYERS)[number][] = LAYERS,
  silhouette = 0,
  tick: number | null = null,
  figures: FigureState | null = null,
): void {
  const d = r.density;
  const bottom = Math.round(layerBottom(camY, mapH, r.view.h) * d);
  const layerW = r.grid.w + 1;
  for (const layer of layers) {
    // A true crossfade: the outgoing set (monastery) is drawn opaque, the incoming one (storm) on top
    // with the storm share as alpha. A missing incoming layer leaves the outgoing one at full alpha.
    for (const set of SETS) {
      const weight = set === 'storm' ? stormShare : 1;
      if (weight <= 0 || (set === 'monastery' && stormShare >= 1)) continue;
      const sheet = assets.sheets[`bg/${set}-${layer}`];
      const img = sheet?.image;
      if (!sheet?.tex || !img) continue;
      const scale = sheet.scale ?? 1;
      const w = img.width * scale;
      const h = img.height * scale;
      const shift = tileOffset(camX, PARALLAX_FACTORS[layer], d, w);
      const shade = layer === 'far' ? Math.round(255 - (255 - SILHOUETTE) * silhouette) : 255;
      // A hint of blue keeps the silhouette from going flat black.
      const tint = ((shade << 24) | (shade << 16) | (Math.min(255, shade + 8) << 8) | Math.round(weight * 255)) >>> 0;
      const y = bottom - h;
      for (let x = -shift; x < layerW; x += w) {
        r.sprite(sheet.tex, 0, 0, img.width, img.height, x, y, false, tint, false, scale);
      }
      if (tick !== null && set === 'storm' && layer === 'far') drawMarchers(r, shift, y, tick, weight);
      if (tick !== null && figures && layer === 'far') drawFarFigures(r, set, shift, y, w, tick, weight, figures, silhouette);
    }
  }
}
