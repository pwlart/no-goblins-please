import { splash, fxRandom, type FxRng, type Particles } from './particles';
import type { Quality } from './quality';
import type { SoftQuads, WorldView } from './screen';
import { hash32 } from '../util/hash';
import { rainStart, T, tileAt, type Level, type TileMap } from '../sim/level';

/**
 * Rain and lightning. Both are render-side: the rain field is a pure function of the tick and the
 * camera, and the lightning schedule is timed by a hash of the tick, so replays look the same.
 */

const TILE = 16;

// ---------------------------------------------------------------------------
// Rain

/** Drops on screen by quality. */
export const RAIN_DROPS: Record<Quality, number> = { high: 600, standard: 300, low: 120 };
/** Splashes started per tick on the tile tops in view, by quality. */
export const SPLASHES_PER_TICK: Record<Quality, number> = { high: 4, standard: 3, low: 1 };
/** Tiles over which the rain fades in from the level's `rain` column. */
export const RAIN_FADE_TILES = 6;

const startCache = new WeakMap<Level, number | null>();

/** How much it rains at world x (0 to 1): nothing before the `rain` column, full after the fade. */
export function rainAmount(level: Level, worldX: number): number {
  let start = startCache.get(level);
  if (start === undefined) {
    start = rainStart(level);
    startCache.set(level, start);
  }
  if (start === null) return 0;
  return Math.min(1, Math.max(0, (worldX / TILE - start) / RAIN_FADE_TILES));
}

/** A drop's head in view pixels (world pixels from the view's top left), its length, and whether it is far (fainter, slower). */
export interface Drop {
  x: number;
  y: number;
  len: number;
  far: boolean;
}

/** Horizontal drift per pixel of fall: the wind blows from the right. */
export const RAIN_SLANT = -0.22;
/** Drops wrap in a box this much larger than the view on each side, so streaks enter from outside. */
const MARGIN = 16;
/** Far drops move with this share of the camera, the near ones with all of it (they are in the world). */
const FAR_PARALLAX = 0.6;

function wrap(v: number, m: number): number {
  return ((v % m) + m) % m;
}

/**
 * The drops at time `t` (ticks, fractional between ticks) for a camera at (`camX`, `camY`) world pixels:
 * `count` drops on screen, a third of them far. Fills `out` (reusing its objects) and returns it.
 */
export function rainField(count: number, t: number, camX: number, camY: number, viewW: number, viewH: number, out: Drop[] = []): Drop[] {
  const boxW = viewW + 2 * MARGIN;
  const boxH = viewH + 2 * MARGIN;
  // So that `count` land inside the view, not in the margins.
  const total = Math.round((count * boxW * boxH) / (viewW * viewH));
  out.length = total;
  for (let i = 0; i < total; i++) {
    const h = hash32(i * 0x9e37 + 0x51ed);
    const far = i % 3 === 0;
    const speed = far ? 3.4 + (h % 100) / 100 : 5.2 + (h % 160) / 100;
    const f = far ? FAR_PARALLAX : 1;
    const fall = (((h >>> 8) % 1000) / 1000) * boxH + t * speed;
    const d = (out[i] ??= { x: 0, y: 0, len: 0, far });
    d.far = far;
    d.len = far ? 5 + ((h >>> 20) % 3) : 8 + ((h >>> 20) % 5);
    d.y = wrap(fall - camY * f, boxH) - MARGIN;
    d.x = wrap((((h >>> 4) % 997) / 997) * boxW + fall * RAIN_SLANT - camX * f, boxW) - MARGIN;
  }
  return out;
}

/**
 * Draws rain streaks at full resolution: thin, slanted, brightest at the head, faded in from the
 * rain column. `lightning` (0 to 1) brightens them.
 */
export function drawRain(q: SoftQuads, drops: readonly Drop[], level: Level, v: WorldView, lightning: number): void {
  const vx = v.camX;
  const vy = v.camY;
  const boost = 1 + lightning * 1.5;
  for (const d of drops) {
    const amount = rainAmount(level, vx + d.x);
    if (amount <= 0) continue;
    const alpha = (d.far ? 0.16 : 0.3) * amount * boost;
    const len = d.len * v.ppw;
    const x = v.x0 + (vx + d.x) * v.ppw;
    const y = v.y0 + (vy + d.y) * v.ppw;
    const width = Math.max(1, v.ppw * (d.far ? 0.3 : 0.4));
    const a = Math.min(255, Math.round(alpha * 255));
    q.streak(x, y, len * RAIN_SLANT, len, width, ((0xb4c4dc << 8) | a) >>> 0);
  }
}

/** World y of the first tile top a falling drop meets in column `tx`, or null when it falls through. */
export function rainSurface(map: TileMap, tx: number): number | null {
  for (let ty = 0; ty < map.h; ty++) {
    const t = tileAt(map, tx, ty);
    if (t === T.Solid || t === T.OneWay) return ty * TILE;
  }
  return null;
}

/**
 * Starts this tick's splashes on the tile tops in the view (camera at `camX`, `camY`), as crisp
 * droplets in the particle system. Fewer where the rain fades in.
 */
export function spawnSplashes(
  ps: Particles,
  rng: FxRng,
  level: Level,
  map: TileMap,
  quality: Quality,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
): void {
  for (let i = 0; i < SPLASHES_PER_TICK[quality]; i++) {
    const x = camX + fxRandom(rng) * viewW;
    const chance = fxRandom(rng);
    if (chance >= rainAmount(level, x)) continue;
    const y = rainSurface(map, Math.floor(x / TILE));
    if (y === null || y < camY || y > camY + viewH) continue;
    splash(ps, rng, x, y);
  }
}

// ---------------------------------------------------------------------------
// Lightning

/** Shortest and longest time between two strikes, in ticks (6 and 14 s). */
export const STRIKE_GAP_MIN = 360;
export const STRIKE_GAP_MAX = 840;
/** The white flash lasts two frames (ticks at 60 Hz). */
export const FLASH_TICKS = 2;
/** The brighter ambience after a strike fades over 20 to 40 ticks. */
export const AFTERGLOW_MIN = 20;
export const AFTERGLOW_MAX = 40;

/** Ticks from a strike (or the camera entering a storm zone) at `tick` to the next strike. */
export function strikeGap(tick: number): number {
  return STRIKE_GAP_MIN + (hash32(tick ^ 0x6c1b2f3d) % (STRIKE_GAP_MAX - STRIKE_GAP_MIN + 1));
}

/** How long the afterglow of a strike at `tick` lasts. */
export function afterglowTicks(tick: number): number {
  return AFTERGLOW_MIN + (hash32(tick ^ 0x2f9a51c7) % (AFTERGLOW_MAX - AFTERGLOW_MIN + 1));
}

export interface Lightning {
  /** Tick of the next scheduled strike; null outside storm zones. */
  next: number | null;
  /** Tick of the latest strike, null before the first. */
  strike: number | null;
  /** Length of that strike's afterglow. */
  afterglow: number;
  /** Whether that strike was forced (the boss intro) rather than scheduled; its thunder is the intro's own. */
  forced: boolean;
}

export function createLightning(): Lightning {
  return { next: null, strike: null, afterglow: 0, forced: false };
}

/**
 * Advances the schedule to `tick`. In a storm zone a strike falls every 6 to 14 s (the gap hashed from
 * the tick that schedules it); leaving the storm cancels the next one. `force` (the boss intro)
 * strikes now, anywhere.
 */
export function updateLightning(l: Lightning, tick: number, inStorm: boolean, force: boolean): void {
  if (force || (inStorm && l.next !== null && tick >= l.next)) {
    l.strike = tick;
    l.afterglow = afterglowTicks(tick);
    l.forced = force;
    l.next = inStorm || force ? tick + strikeGap(tick) : null;
    return;
  }
  if (!inStorm) l.next = null;
  else if (l.next === null) l.next = tick + strikeGap(tick);
}

/** The white flash at `tick`: 1 on the strike's tick, 0.55 on the next, else 0. */
export function lightningFlash(l: Lightning, tick: number): number {
  if (l.strike === null) return 0;
  const age = tick - l.strike;
  return age === 0 ? 1 : age === 1 ? 0.55 : 0;
}

/**
 * The lightning level at `tick` (0 to 1): 1 at a strike, fading out over its afterglow. The sky,
 * the far-layer silhouettes, fog and rain brighten with it, and the light pass can raise the
 * ambient with it.
 */
export function lightningLevel(l: Lightning, tick: number): number {
  if (l.strike === null) return 0;
  const age = tick - l.strike;
  if (age < 0 || age >= l.afterglow) return 0;
  const left = 1 - age / l.afterglow;
  return left * left;
}
