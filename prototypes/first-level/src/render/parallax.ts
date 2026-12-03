import type { Assets } from './assets';
import { framedMapH } from '../app/camera';
import type { Renderer } from './gl';
import { drawMarchers } from './eggs';
import { drawFarFigures, type FigureState } from './figures';
import { zoneAt, type Level } from '../sim/level';
import { hash32 } from '../util/hash';

/** The two background sets. */
export type BgSet = 'monastery' | 'storm';

const SETS: readonly BgSet[] = ['monastery', 'storm'];
const LAYERS = ['far', 'mid', 'near'] as const;
/** Horizontal scroll factor of each layer, relative to the camera. */
export const PARALLAX_FACTORS = { far: 0.15, mid: 0.35, near: 0.6 } as const;
/** Where a code-drawn title layer sits among the sheets: behind all of them, or in front of the sheet of that name. */
type Slot = 'back' | (typeof LAYERS)[number];

/** What a title layer needs to draw itself: layer pixels per world pixel, the layer's bottom edge in layer pixels, the camera and the tick. */
interface TitleCtx {
  d: number;
  bottom: number;
  camX: number;
  tick: number;
  width: number;
}

/**
 * The extra layers of the title scene, drawn in code between and over the three sheets: a far ridge, spires, drifting mist and
 * pennants on ropes in front. Each scrolls at its own factor (none equals a sheet's). Play draws none of them.
 */
export const TITLE_LAYERS: readonly { name: string; factor: number; slot: Slot; draw: (r: Renderer, c: TitleCtx, shift: number) => void }[] = [
  { name: 'ridge', factor: 0.08, slot: 'far', draw: drawRidge },
  { name: 'spires', factor: 0.25, slot: 'mid', draw: drawSpires },
  { name: 'mist', factor: 0.45, slot: 'near', draw: drawMist },
  { name: 'pennants', factor: 0.9, slot: 'near', draw: drawPennants },
];

/** World px after which each pattern repeats. */
const PATTERN_W = 256;

/** Calls `one(x, i)` for each copy of a pattern of `PATTERN_W` world px whose layer pixel offset `x` lies in the view. */
function eachCopy(c: TitleCtx, shift: number, one: (x: number, i: number) => void): void {
  const w = PATTERN_W * c.d;
  for (let x = -shift, i = 0; x < c.width; x += w, i++) if (x + w > 0) one(x, i);
}

/** A far ridge of dark blue hills just above the floor line, a column of 4 world px at a time. */
function drawRidge(r: Renderer, c: TitleCtx, shift: number): void {
  const step = 4 * c.d;
  eachCopy(c, shift, (x0) => {
    for (let k = 0; k < PATTERN_W / 4; k++) {
      // Rolling heights from two hashed anchors every 32 px, blended between them.
      const a = hash32(Math.floor(k / 8) * 31 + 5) % 18;
      const b = hash32((Math.floor(k / 8) + 1) * 31 + 5) % 18;
      const t = (k % 8) / 8;
      const h = (44 + a + (b - a) * t) * c.d;
      r.rect(Math.round(x0 + k * step), Math.round(c.bottom - h), step, Math.round(h), 0x56689cff);
    }
  });
}

/** Thin spires and a few cypresses against the far wall. */
function drawSpires(r: Renderer, c: TitleCtx, shift: number): void {
  eachCopy(c, shift, (x0) => {
    for (let k = 0; k < 6; k++) {
      const hv = hash32(k * 977 + 13);
      const x = x0 + (k * 44 + (hv % 17)) * c.d;
      const h = (52 + (hv >> 8) % 40) * c.d;
      const w = (3 + (hv >> 16) % 3) * c.d;
      const top = c.bottom - h;
      r.rect(Math.round(x), Math.round(top + 6 * c.d), w, Math.round(h - 6 * c.d), 0x0c1226ff);
      r.rect(Math.round(x + c.d), Math.round(top + 2 * c.d), w - 2 * c.d, 4 * c.d, 0x0c1226ff);
      r.rect(Math.round(x + (w >> 1)), Math.round(top - 2 * c.d), c.d, 4 * c.d, 0x0c1226ff);
    }
  });
}

/** Pale mist in three bands over the floor, drifting slowly to the left with the tick. */
function drawMist(r: Renderer, c: TitleCtx, shift: number): void {
  const drift = Math.round(c.tick * 0.06 * c.d);
  eachCopy(c, shift + drift, (x0) => {
    for (let band = 0; band < 3; band++) {
      for (let k = 0; k < 4; k++) {
        const hv = hash32(band * 211 + k * 53 + 7);
        const x = x0 + ((k * 64 + (hv % 40) + band * 21) * c.d);
        const w = (36 + (hv >> 8) % 40) * c.d;
        const y = c.bottom - (10 + band * 9) * c.d;
        r.rect(Math.round(x), Math.round(y), w, 2 * c.d, 0xdce8ff90);
        r.rect(Math.round(x + 4 * c.d), Math.round(y + 2 * c.d), w - 8 * c.d, c.d, 0xdce8ff68);
      }
    }
  });
}

/** Ropes with ragged pennants hanging from the top edge, close and fast. They stay above the logo (the top 40 px). */
function drawPennants(r: Renderer, c: TitleCtx, shift: number): void {
  eachCopy(c, shift, (x0) => {
    for (let k = 0; k < 3; k++) {
      const hv = hash32(k * 613 + 29);
      const x = Math.round(x0 + (k * 92 + (hv % 30)) * c.d);
      const len = (14 + (hv >> 8) % 14) * c.d;
      r.rect(x, 0, c.d, len, 0x1c1214e0);
      const sway = (hash32(Math.floor(c.tick / 45) + k) & 1) * c.d;
      r.rect(x + c.d, len - 10 * c.d, 6 * c.d + sway, 6 * c.d, 0x4a1a22e0);
      r.rect(x + c.d, len - 4 * c.d, 4 * c.d + sway, 2 * c.d, 0x4a1a22e0);
      r.rect(x + c.d, len - 2 * c.d, 2 * c.d, 2 * c.d, 0x4a1a22e0);
    }
  });
}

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
 * With `title` the title's code-drawn layers (see `TITLE_LAYERS`) lie among the sheets. Returns how many layers were drawn.
 * With a `tick` the storm's far layer also carries its easter egg (see `drawMarchers`), and with `figures` the far layers carry the shrine thief, the storm giant and the watching peak (see `drawFarFigures`; the giant shows in `silhouette`, the lightning level).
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
  title = false,
): number {
  const d = r.density;
  const bottom = Math.round(layerBottom(camY, mapH, r.view.h) * d);
  const layerW = r.grid.w + 1;
  let drawn = 0;
  const titleCtx: TitleCtx = { d, bottom, camX, tick: tick ?? 0, width: layerW };
  const extra = (slot: Slot): void => {
    if (!title) return;
    for (const l of TITLE_LAYERS) {
      if (l.slot !== slot) continue;
      l.draw(r, titleCtx, wrap(Math.round(camX * l.factor * d), PATTERN_W * d));
      drawn++;
    }
  };
  extra('back');
  for (const layer of layers) {
    let drew = false;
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
      drew = true;
      for (let x = -shift; x < layerW; x += w) {
        r.sprite(sheet.tex, 0, 0, img.width, img.height, x, y, false, tint, false, scale);
      }
      if (tick !== null && set === 'storm' && layer === 'far') drawMarchers(r, shift, y, tick, weight);
      if (tick !== null && figures && layer === 'far') drawFarFigures(r, set, shift, y, w, tick, weight, figures, silhouette);
    }
    if (drew) drawn++;
    extra(layer);
  }
  return drawn;
}
