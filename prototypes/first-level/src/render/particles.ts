import type { Renderer } from './gl';
import type { SoftQuads, WorldView } from './screen';
import { hash32 } from '../util/hash';
import { T, tileAt, type TileMap } from '../sim/level';

/**
 * Crisp effect particles in the world pixel layer, spawned from simulation events and stepped once
 * per tick. Positions are world pixels (floats; this is render-side), velocities world pixels per
 * tick. Sparks and embers also glow in a full-resolution additive pass. Drawing interpolates between
 * the position before and after the last step, like the camera.
 *
 * Randomness comes from `FxRng`, seeded from the world tick, never from the simulation's RNG: the
 * same ticks with the same events give the same particles, so replays look the same every time.
 */

/** Render-side random numbers: xorshift32 on a seed hashed from the world tick. */
export interface FxRng {
  s: number;
}

export function fxRng(seed: number): FxRng {
  return { s: hash32(seed) || 1 };
}

/** A number in [0, 1). */
export function fxRandom(r: FxRng): number {
  let x = r.s;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  r.s = x | 0;
  return (x >>> 0) / 4294967296;
}

function range(r: FxRng, lo: number, hi: number): number {
  return lo + (hi - lo) * fxRandom(r);
}

function pick<V>(r: FxRng, list: readonly V[]): V {
  return list[Math.floor(fxRandom(r) * list.length)];
}

/** -1 or 1. */
function side(r: FxRng): number {
  return fxRandom(r) < 0.5 ? -1 : 1;
}

// ---------------------------------------------------------------------------
// Shapes

/**
 * A small pixel-art piece in its four quarter turns. Mask rows use '.' for empty and a digit `k`
 * for colour `k` of the particle's palette (1 the lightest). Sizes are world pixels.
 */
export interface Shape {
  name: string;
  /** Rows of each quarter turn, 0 to 3 (clockwise). */
  turns: readonly (readonly string[])[];
}

function quarterTurn(rows: readonly string[]): string[] {
  const h = rows.length;
  const w = rows[0].length;
  const out: string[] = [];
  for (let c = 0; c < w; c++) {
    let line = '';
    for (let r = h - 1; r >= 0; r--) line += rows[r][c];
    out.push(line);
  }
  return out;
}

function shape(name: string, rows: readonly string[]): Shape {
  const turns: string[][] = [[...rows]];
  for (let i = 1; i < 4; i++) turns.push(quarterTurn(turns[i - 1]));
  return { name, turns };
}

function mirror(name: string, s: Shape): Shape {
  return shape(name, s.turns[0].map((row) => [...row].reverse().join('')));
}

const BREASTPLATE = shape('breastplate', ['1122', '1223', '1223', '2234', '2334', '.34.']);

/**
 * The armour's pieces as they fly off, in the hero sheet's steel (palette `ARMOUR_COLORS`): a
 * helmet with its visor slit, two pauldrons, the two breastplate halves, greaves and vambraces.
 */
export const ARMOUR_PIECES = {
  helmet: shape('helmet', ['.1122.', '112223', '1.2.33', '122334', '.2..4.']),
  pauldron: shape('pauldron', ['.112.', '11223', '22334', '3...4']),
  breastplateLeft: BREASTPLATE,
  breastplateRight: mirror('breastplate', BREASTPLATE),
  greave: shape('greave', ['12.', '123', '123', '123', '234', '.4.']),
  vambrace: shape('vambrace', ['1122', '1223', '.34.']),
} as const;

/** Smaller plate fragments that fill out the burst. */
const FRAGMENTS: readonly Shape[] = [
  shape('fragment', ['12', '23']),
  shape('fragment', ['122', '234']),
  shape('fragment', ['12.', '123', '.34']),
  shape('fragment', ['1', '2', '3']),
];

/** The glint: a four-pointed star. */
const STAR = shape('star', ['..1..', '..2..', '12121', '..2..', '..1..']);

/** Runs of one row of a mask: `[row, from, to)` with the palette index, or -1 for an outline run. */
type Run = readonly [row: number, from: number, to: number, tone: number];

const runCache = new WeakMap<readonly string[], { outline: Run[]; fill: Run[] }>();

/** The outline runs (every non-empty run of a row) and the fill runs (one per colour) of a mask. */
function maskRuns(rows: readonly string[]): { outline: Run[]; fill: Run[] } {
  let hit = runCache.get(rows);
  if (hit) return hit;
  hit = { outline: [], fill: [] };
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; ) {
      if (row[x] === '.') {
        x++;
        continue;
      }
      let end = x;
      while (end < row.length && row[end] !== '.') end++;
      hit.outline.push([y, x, end, -1]);
      for (let f = x; f < end; ) {
        let g = f;
        while (g < end && row[g] === row[f]) g++;
        hit.fill.push([y, f, g, Number(row[f]) - 1]);
        f = g;
      }
      x = end;
    }
  }
  runCache.set(rows, hit);
  return hit;
}

// ---------------------------------------------------------------------------
// Pool

/** Most particles alive at once. */
export const MAX_PARTICLES = 400;

export interface Particle {
  alive: boolean;
  /** Bottom centre, world pixels. */
  x: number;
  y: number;
  /** Where it was before the last step: drawing interpolates from there. */
  px: number;
  py: number;
  vx: number;
  vy: number;
  /** Added to `vy` every tick. */
  gravity: number;
  /** Velocity factor per tick (1: none). */
  drag: number;
  /** Random horizontal push per tick, for rising embers. */
  wobble: number;
  age: number;
  life: number;
  /** Size in world pixels; 0.5 is one layer pixel at the 640 x 360 grid. A shape sets it to its own size. */
  w: number;
  h: number;
  /** Colour ramp over the life, 0xRRGGBB. A shaped particle uses it as its palette instead. */
  colors: readonly number[];
  alpha: number;
  /** Share of the life at its end over which the particle fades out. */
  fade: number;
  /** Bounces left on tiles; -1 flies through tiles. With none left it comes to rest on the next one. */
  bounces: number;
  resting: boolean;
  /** Turns a quarter (and swaps width and height) every few ticks in flight: a tumbling chip. */
  tumble: boolean;
  /** Pixel-art shape (null: a filled rectangle), the quarter turn it shows and its turning direction. */
  shape: Shape | null;
  turn: number;
  spin: number;
  /** Drawn with a dark one-pixel outline, like the sprites, so it reads in front of them. */
  outline: boolean;
  /** Glow radius in world pixels (0: no glow), its colour and its strength at full opacity. */
  glow: number;
  glowColor: number;
  glowAlpha: number;
}

export interface Particles {
  pool: Particle[];
  /** Where the search for a free slot starts: just after the last slot used. */
  next: number;
}

function deadParticle(): Particle {
  return {
    alive: false, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, gravity: 0, drag: 1, wobble: 0, age: 0, life: 1, w: 1,
    h: 1, colors: [0xffffff], alpha: 1, fade: 1, bounces: -1, resting: false, tumble: false, shape: null, turn: 0,
    spin: 1, outline: false, glow: 0, glowColor: 0, glowAlpha: 0.55,
  };
}

export function createParticles(): Particles {
  return { pool: Array.from({ length: MAX_PARTICLES }, deadParticle), next: 0 };
}

export function clearParticles(ps: Particles): void {
  for (const p of ps.pool) p.alive = false;
  ps.next = 0;
}

export function liveParticles(ps: Particles): number {
  let n = 0;
  for (const p of ps.pool) if (p.alive) n++;
  return n;
}

type Spawn = Pick<Particle, 'x' | 'y' | 'vx' | 'vy' | 'life' | 'colors'> & Partial<Particle>;

/**
 * The slot for a new particle: the first free one from `next` on. Only a full pool recycles a live
 * particle, the one closest to the end of its life (the lowest slot on a tie), so short-lived rain
 * splashes and dust go before an armour plate in mid-flight.
 */
function freeSlot(ps: Particles): number {
  const pool = ps.pool;
  const n = pool.length;
  for (let i = 0; i < n; i++) {
    const j = (ps.next + i) % n;
    if (!pool[j].alive) return j;
  }
  let best = 0;
  for (let j = 1; j < n; j++) if (pool[j].life - pool[j].age < pool[best].life - pool[best].age) best = j;
  return best;
}

/** Starts a particle in a free slot (see `freeSlot`). */
export function spawn(ps: Particles, s: Spawn): void {
  const slot = freeSlot(ps);
  ps.next = (slot + 1) % ps.pool.length;
  const p = ps.pool[slot];
  Object.assign(p, deadParticle(), s, { alive: true, age: 0, resting: false, life: Math.max(1, Math.round(s.life)) });
  p.px = p.x;
  p.py = p.y;
  if (p.shape) {
    const rows = p.shape.turns[p.turn & 3];
    p.w = rows[0].length;
    p.h = rows.length;
  }
}

const TILE = 16;

function solid(map: TileMap, x: number, y: number): boolean {
  // Above the map is open air for particles.
  return y >= 0 && tileAt(map, Math.floor(x / TILE), Math.floor(y / TILE)) === T.Solid;
}

/** Moving down from `y0` to `y1`, the particle meets a solid tile or crosses the top of a one-way tile. */
function landsOn(map: TileMap, x: number, y0: number, y1: number): boolean {
  if (solid(map, x, y1)) return true;
  if (y1 < 0) return false;
  const ty = Math.floor(y1 / TILE);
  return tileAt(map, Math.floor(x / TILE), ty) === T.OneWay && Math.floor(y0 / TILE) < ty;
}

/** Ages, moves and collides every particle by one tick. */
export function stepParticles(ps: Particles, map: TileMap, rng: FxRng): void {
  for (const p of ps.pool) {
    if (!p.alive) continue;
    p.px = p.x;
    p.py = p.y;
    if (++p.age >= p.life) {
      p.alive = false;
      continue;
    }
    if (p.resting) continue;
    p.vy = (p.vy + p.gravity) * p.drag;
    p.vx *= p.drag;
    if (p.wobble > 0) p.vx += (fxRandom(rng) - 0.5) * p.wobble;
    if (p.tumble && p.age % 4 === 0) {
      [p.w, p.h] = [p.h, p.w];
      p.turn = (p.turn + p.spin + 4) & 3;
    }
    const nx = p.x + p.vx;
    const ny = p.y + p.vy;
    if (p.bounces < 0) {
      p.x = nx;
      p.y = ny;
      continue;
    }
    if (solid(map, nx, p.y - 0.01)) p.vx *= -0.4;
    else p.x = nx;
    if (p.vy > 0 && landsOn(map, p.x, p.y, ny)) {
      const top = Math.floor(ny / TILE) * TILE - 0.01;
      p.y = Math.min(p.y, top);
      if (p.bounces > 0) {
        p.bounces--;
        p.vy *= -0.45;
        p.vx *= 0.6;
      } else {
        p.y = top;
        p.resting = true;
      }
    } else if (p.vy < 0 && solid(map, p.x, ny - p.h)) {
      p.vy = 0;
    } else {
      p.y = ny;
    }
  }
}

/** The particle's opacity now: full until its fade starts, then down to 0 at the end of its life. */
export function particleAlpha(p: Particle): number {
  const left = 1 - p.age / p.life;
  return p.alpha * Math.min(1, left / p.fade);
}

function particleColor(p: Particle): number {
  const n = p.colors.length;
  return p.colors[Math.min(n - 1, Math.floor((p.age / p.life) * n))];
}

// ---------------------------------------------------------------------------
// Effects. `x`, `y` in world pixels.

/** The armour's steel, from light to dark (the hero sheet's colours). */
export const ARMOUR_COLORS = [0xdddfe0, 0xb3b7c6, 0x9d9fb6, 0x737794, 0x4e5071] as const;
const DUST = [0x9a9488, 0x7a756c, 0x5e5a54];
const EMBER = [0xffe080, 0xffa040, 0xe05a20, 0x802818];
const SPARK = [0xfff4c0, 0xffd060, 0xff9030];
const BONE = [0xe0d8c0, 0xc8bea4, 0xa89e86];
const SOIL = [0x5a4630, 0x3e3022, 0x7a6040];
const STONE = [0x8a8ea0, 0x5a5e70, 0x3a3f55];
const RAIN = [0xc8d8f0];
const GLINT = [0xffffff, 0xdfe8ff];
/** Dust of each enemy kind when it dies (the Hollow breaks into bones instead). */
const DEATH_DUST: Record<string, readonly number[]> = {
  bellbat: [0x6a5a7a, 0x4a3e58],
  censer: [0x6a5a40, 0x4a3e2e],
  fiend: [0x8a8a98, 0x5a5a68],
  mimic: [0x8a5a2a, 0xf0c840],
  guardian: [0x6a6a7a, 0x4a4a58],
  thief: [0x3a3a52, 0x28283a],
};
const CHIP_SIZES: readonly (readonly [number, number])[] = [[2, 1], [1, 2], [2, 2], [1, 1], [2, 1]];
/** Stone chips of the boss slam: all smaller than any armour piece. */
const PEBBLE_SIZES: readonly (readonly [number, number])[] = [[1, 1], [2, 1], [1, 2], [1, 1]];
/** The sprites' outline colour. */
const OUTLINE = 0x141228;

/** A soft puff of `n` dust motes. */
function puff(ps: Particles, r: FxRng, x: number, y: number, n: number, colors: readonly number[], speed: number): void {
  for (let i = 0; i < n; i++) {
    spawn(ps, {
      x: x + range(r, -3, 3), y: y - range(r, 0, 2),
      vx: side(r) * range(r, 0.15, speed), vy: -range(r, 0.05, 0.35),
      drag: 0.92, life: range(r, 16, 28), colors: [pick(r, colors)], alpha: 0.7,
    });
  }
}

/** Landing: dust kicked up at the feet. */
export function landDust(ps: Particles, r: FxRng, x: number, y: number): void {
  puff(ps, r, x, y, 6, DUST, 0.7);
}

/** The named pieces of every armour burst, in spawn order. */
const BURST_PIECES: readonly Shape[] = [
  ARMOUR_PIECES.helmet,
  ARMOUR_PIECES.pauldron,
  ARMOUR_PIECES.pauldron,
  ARMOUR_PIECES.breastplateLeft,
  ARMOUR_PIECES.breastplateRight,
  ARMOUR_PIECES.greave,
  ARMOUR_PIECES.greave,
  ARMOUR_PIECES.vambrace,
  ARMOUR_PIECES.vambrace,
];

/**
 * The armour breaking, the strongest effect in the game: 14 to 20 outlined armour pieces (helmet,
 * pauldrons, the breastplate halves, greaves, vambraces and fragments, 2 to 6 world pixels) burst
 * wide to both sides and up, tumble, bounce once on the tiles and fade. A star glint with a large
 * glow lights up at the chest, with smaller glints and dust around it. (The hero's body flashes white
 * at the same time, see `heroFlash` in `atmosphere.ts`.)
 */
export function armourBurst(ps: Particles, r: FxRng, x: number, y: number): void {
  const n = 14 + Math.floor(fxRandom(r) * 7);
  for (let i = 0; i < n; i++) {
    const piece = i < BURST_PIECES.length ? BURST_PIECES[i] : pick(r, FRAGMENTS);
    // The breastplate halves fly to their own sides; the rest alternates.
    const dir = piece === ARMOUR_PIECES.breastplateLeft ? -1 : piece === ARMOUR_PIECES.breastplateRight ? 1 : i % 2 === 0 ? -1 : 1;
    const helmet = piece === ARMOUR_PIECES.helmet;
    spawn(ps, {
      x: x + range(r, -4, 4), y: y + range(r, -6, 6),
      vx: helmet ? range(r, -1.2, 1.2) : dir * range(r, 1.0, 4.4), vy: helmet ? -range(r, 4.2, 5.0) : -range(r, 1.8, 4.4),
      gravity: 0.15, drag: 0.99, life: range(r, 80, 110), colors: ARMOUR_COLORS,
      shape: piece, turn: Math.floor(fxRandom(r) * 4), spin: side(r),
      fade: 0.3, bounces: 1, tumble: true, outline: true,
    });
  }
  // The glint: a white star at the chest with a large glow, gone in a few frames.
  spawn(ps, {
    x, y: y + 2, vx: 0, vy: 0, life: 8, colors: GLINT, shape: STAR, fade: 0.6,
    glow: 22, glowColor: 0xe8f0ff, glowAlpha: 0.95,
  });
  for (let i = 0; i < 10; i++) {
    spawn(ps, {
      x, y: y + range(r, -5, 5),
      vx: range(r, -4.5, 4.5), vy: -range(r, 0.5, 3.5),
      gravity: 0.05, drag: 0.9, life: range(r, 10, 22), colors: GLINT, w: 0.5, h: 0.5,
      glow: 4.5, glowColor: 0xdfe8ff,
    });
  }
  puff(ps, r, x, y + 6, 8, DUST, 1.4);
}

/** Sparks where a spear sticks in a wall, spraying back from it (`dir`: the spear's direction). */
export function spearSparks(ps: Particles, r: FxRng, x: number, y: number, dir: number): void {
  const n = 6 + Math.floor(fxRandom(r) * 4);
  for (let i = 0; i < n; i++) {
    spawn(ps, {
      x, y: y + range(r, 0, 3),
      vx: -dir * range(r, 0.6, 2.2), vy: -range(r, 0.2, 1.6),
      gravity: 0.09, drag: 0.96, life: range(r, 8, 16), colors: SPARK, w: 0.5, h: 0.5,
      glow: 3.5, glowColor: 0xffb050,
    });
  }
}

/** A dying enemy: bone chips for a Hollow, a dust puff in its colours for every other kind. */
export function deathBurst(ps: Particles, r: FxRng, x: number, y: number, kind: string | undefined): void {
  if (kind === 'hollow') {
    const n = 7 + Math.floor(fxRandom(r) * 4);
    for (let i = 0; i < n; i++) {
      const [w, h] = pick(r, CHIP_SIZES);
      spawn(ps, {
        x: x + range(r, -3, 3), y: y + range(r, -5, 5),
        vx: range(r, -1.4, 1.4), vy: -range(r, 0.8, 1.9),
        gravity: 0.12, life: range(r, 40, 60), colors: [pick(r, BONE)], w: w * 0.5 + 0.5, h: h * 0.5 + 0.5,
        fade: 0.4, bounces: 1, tumble: true, outline: true,
      });
    }
    puff(ps, r, x, y + 6, 4, DUST, 0.6);
    return;
  }
  puff(ps, r, x, y, 12, DEATH_DUST[kind ?? ''] ?? DUST, 0.9);
  if (kind === 'censer') for (let i = 0; i < 4; i++) ember(ps, r, x + range(r, -4, 4), y);
}

/** One ember rising and wavering, glowing as it cools from yellow to dark red. */
export function ember(ps: Particles, r: FxRng, x: number, y: number): void {
  spawn(ps, {
    x, y,
    vx: range(r, -0.15, 0.15), vy: -range(r, 0.25, 0.55),
    gravity: -0.004, drag: 0.99, wobble: 0.06, life: range(r, 30, 55), colors: EMBER, w: 0.5, h: 0.5,
    fade: 0.5, glow: 3, glowColor: 0xff8a30,
  });
}

/** Soil thrown up by a Hollow rising from the ground. */
export function soil(ps: Particles, r: FxRng, x: number, y: number, n: number): void {
  for (let i = 0; i < n; i++) {
    spawn(ps, {
      x: x + range(r, -5, 5), y: y - 0.5,
      vx: range(r, -0.9, 0.9), vy: -range(r, 0.6, 1.7),
      gravity: 0.12, life: range(r, 25, 40), colors: [pick(r, SOIL)], w: pick(r, [0.5, 1, 1]), h: 1,
      fade: 0.4, bounces: 1,
    });
  }
}

/**
 * The bell striking the floor: a few small stone chips kicked up to both sides and a wide dust cloud.
 * Kept clearly smaller than the armour burst (fewer, smaller, slower pieces).
 */
export function slamDebris(ps: Particles, r: FxRng, x: number, y: number): void {
  const n = 8 + Math.floor(fxRandom(r) * 5);
  for (let i = 0; i < n; i++) {
    const [w, h] = pick(r, PEBBLE_SIZES);
    spawn(ps, {
      x: x + range(r, -10, 10), y: y - 1,
      vx: side(r) * range(r, 0.4, 1.6), vy: -range(r, 0.8, 1.9),
      gravity: 0.14, life: range(r, 35, 55), colors: [pick(r, STONE)], w, h,
      fade: 0.35, bounces: 1, tumble: true, outline: true,
    });
  }
  for (let i = 0; i < 3; i++) puff(ps, r, x + (i - 1) * 14, y, 4, DUST, 1.2);
}

/** Rain hitting a tile top: two droplets. */
export function splash(ps: Particles, r: FxRng, x: number, y: number): void {
  for (let i = 0; i < 2; i++) {
    spawn(ps, {
      x, y: y - 0.5,
      vx: side(r) * range(r, 0.15, 0.5), vy: -range(r, 0.5, 1.1),
      gravity: 0.14, life: range(r, 7, 11), colors: RAIN, alpha: 0.8, w: 0.5, h: 0.5,
    });
  }
}

// ---------------------------------------------------------------------------
// Drawing

function rgba(rgb: number, alpha: number): number {
  return ((rgb << 8) | Math.max(0, Math.min(255, Math.round(alpha * 255)))) >>> 0;
}

/**
 * Draws the particles into the pixel layer as crisp rectangles and shapes, after the entities.
 * `camX`, `camY` are the camera in whole layer pixels; `alpha` the drawn moment between the previous
 * (0) and the current (1) tick, as for the camera. Opacity is stepped in quarters, like hand-made
 * pixel art.
 */
export function drawParticles(r: Renderer, ps: Particles, camX: number, camY: number, alpha = 1): void {
  const d = r.density;
  const maxX = r.grid.w + 1;
  const maxY = r.grid.h + 1;
  for (const p of ps.pool) {
    if (!p.alive) continue;
    const a = Math.ceil(particleAlpha(p) * 4) / 4;
    if (a <= 0) continue;
    const px = p.px + (p.x - p.px) * alpha;
    const py = p.py + (p.y - p.py) * alpha;
    if (p.shape) {
      drawShape(r, p, p.shape.turns[p.turn & 3], px, py, a, camX, camY, maxX, maxY);
      continue;
    }
    const w = Math.max(1, Math.round(p.w * d));
    const h = Math.max(1, Math.round(p.h * d));
    const x = Math.floor(px * d - w / 2) - camX;
    const y = Math.floor(py * d) + 1 - h - camY;
    if (x > maxX || y > maxY || x + w < 0 || y + h < 0) continue;
    if (p.outline) r.rect(x - 1, y - 1, w + 2, h + 2, rgba(OUTLINE, a));
    r.rect(x, y, w, h, rgba(particleColor(p), a));
  }
}

/** A shaped particle: its mask at `density` layer pixels per world pixel, outlined like the sprites. */
function drawShape(
  r: Renderer,
  p: Particle,
  rows: readonly string[],
  px: number,
  py: number,
  a: number,
  camX: number,
  camY: number,
  maxX: number,
  maxY: number,
): void {
  const d = r.density;
  const w = rows[0].length * d;
  const h = rows.length * d;
  const x = Math.floor(px * d - w / 2) - camX;
  const y = Math.floor(py * d) + 1 - h - camY;
  if (x > maxX || y > maxY || x + w < 0 || y + h < 0) return;
  const runs = maskRuns(rows);
  // Every run grown by one layer pixel on each side: a closed outline that also fills slits (the visor).
  if (p.outline) for (const [row, from, to] of runs.outline) r.rect(x + from * d - 1, y + row * d - 1, (to - from) * d + 2, d + 2, rgba(OUTLINE, a));
  for (const [row, from, to, tone] of runs.fill) {
    r.rect(x + from * d, y + row * d, (to - from) * d, d, rgba(p.colors[Math.min(tone, p.colors.length - 1)], a));
  }
}

/** Adds the glow of sparks, embers and glints at full resolution: a soft disc around each. */
export function drawGlow(q: SoftQuads, ps: Particles, v: WorldView, alpha = 1): void {
  for (const p of ps.pool) {
    if (!p.alive || p.glow <= 0) continue;
    const x = p.px + (p.x - p.px) * alpha;
    const y = p.py + (p.y - p.py) * alpha;
    q.glow(v.x0 + x * v.ppw, v.y0 + (y - p.h / 2) * v.ppw, p.glow * v.ppw, rgba(p.glowColor, particleAlpha(p) * p.glowAlpha));
  }
}
