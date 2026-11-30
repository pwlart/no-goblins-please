import type { Renderer } from './gl';
import type { SoftQuads, WorldView } from './screen';
import { hash32 } from './sky';
import { T, tileAt, type TileMap } from '../sim/level';

/**
 * Crisp effect particles in the world pixel layer, spawned from simulation events and stepped once
 * per tick. Positions are world pixels (floats; this is render-side), velocities world pixels per
 * tick. Sparks and embers also glow in a full-resolution additive pass.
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

/** Most particles alive at once; a new one replaces the oldest. */
export const MAX_PARTICLES = 400;

export interface Particle {
  alive: boolean;
  /** Bottom centre, world pixels. */
  x: number;
  y: number;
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
  /** Size in world pixels; 0.5 is one layer pixel at the 640 x 360 grid. */
  w: number;
  h: number;
  /** Colour ramp over the life, 0xRRGGBB. */
  colors: readonly number[];
  alpha: number;
  /** Share of the life at its end over which the particle fades out. */
  fade: number;
  /** Bounces left on tiles; -1 flies through tiles. With none left it comes to rest on the next one. */
  bounces: number;
  resting: boolean;
  /** Swaps width and height every few ticks in flight: a tumbling chip. */
  tumble: boolean;
  /** Drawn with a dark one-pixel outline, like the sprites, so it reads in front of them. */
  outline: boolean;
  /** Glow radius in world pixels (0: no glow) and its colour. */
  glow: number;
  glowColor: number;
}

export interface Particles {
  pool: Particle[];
  /** The slot the next particle goes to: the oldest one. */
  next: number;
}

function deadParticle(): Particle {
  return {
    alive: false, x: 0, y: 0, vx: 0, vy: 0, gravity: 0, drag: 1, wobble: 0, age: 0, life: 1, w: 1, h: 1,
    colors: [0xffffff], alpha: 1, fade: 1, bounces: -1, resting: false, tumble: false, outline: false, glow: 0,
    glowColor: 0,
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

/** Writes a particle into the oldest slot. */
export function spawn(ps: Particles, s: Spawn): void {
  const p = ps.pool[ps.next];
  ps.next = (ps.next + 1) % ps.pool.length;
  Object.assign(p, deadParticle(), s, { alive: true, age: 0, resting: false, life: Math.max(1, Math.round(s.life)) });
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
    if (++p.age >= p.life) {
      p.alive = false;
      continue;
    }
    if (p.resting) continue;
    p.vy = (p.vy + p.gravity) * p.drag;
    p.vx *= p.drag;
    if (p.wobble > 0) p.vx += (fxRandom(rng) - 0.5) * p.wobble;
    if (p.tumble && p.age % 4 === 0) [p.w, p.h] = [p.h, p.w];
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

/** The armour plates, from light to dark (the hero sheet's steel). */
export const ARMOUR_COLORS = [0xdddfe0, 0xb3b7c6, 0x9d9fb6, 0x737794, 0x4e5071] as const;
const DUST = [0x9a9488, 0x7a756c, 0x5e5a54];
const EMBER = [0xffe080, 0xffa040, 0xe05a20, 0x802818];
const SPARK = [0xfff4c0, 0xffd060, 0xff9030];
const BONE = [0xe0d8c0, 0xc8bea4, 0xa89e86];
const SOIL = [0x5a4630, 0x3e3022, 0x7a6040];
const STONE = [0x8a8ea0, 0x5a5e70, 0x3a3f55];
const RAIN = [0xc8d8f0];
/** Dust of each enemy kind when it dies (the Hollow breaks into bones instead). */
const DEATH_DUST: Record<string, readonly number[]> = {
  bellbat: [0x6a5a7a, 0x4a3e58],
  censer: [0x6a5a40, 0x4a3e2e],
  fiend: [0x8a8a98, 0x5a5a68],
};
const CHIP_SIZES: readonly (readonly [number, number])[] = [[2, 1], [1, 2], [2, 2], [1, 1], [2, 1]];
const PLATE_SIZES: readonly (readonly [number, number])[] = [[3, 2], [2, 3], [2, 2], [3, 1], [2, 1]];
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

/**
 * The armour breaking, the strongest effect in the game: 12 to 20 outlined plate chips in the
 * armour's colours (the first two are the large breastplate halves) burst outward and up, tumble,
 * bounce once on the tiles and fade, with glowing white glints and dust.
 */
export function armourBurst(ps: Particles, r: FxRng, x: number, y: number): void {
  const n = 12 + Math.floor(fxRandom(r) * 9);
  for (let i = 0; i < n; i++) {
    const [w, h] = i < 2 ? ([4, 3] as const) : pick(r, PLATE_SIZES);
    // Mostly sideways and up, both sides alike.
    const dir = i % 2 === 0 ? -1 : 1;
    spawn(ps, {
      x: x + range(r, -3, 3), y: y + range(r, -4, 4),
      vx: dir * range(r, 0.6, 3.2), vy: -range(r, 1.6, 3.6),
      gravity: 0.14, drag: 0.99, life: range(r, 70, 100), colors: [ARMOUR_COLORS[i % ARMOUR_COLORS.length]],
      w, h, fade: 0.3, bounces: 1, tumble: true, outline: true,
    });
  }
  for (let i = 0; i < 8; i++) {
    spawn(ps, {
      x, y: y + range(r, -4, 4),
      vx: range(r, -3.5, 3.5), vy: -range(r, 0.5, 3),
      gravity: 0.05, drag: 0.9, life: range(r, 10, 20), colors: [0xffffff, 0xdfe8ff], w: 0.5, h: 0.5,
      glow: 4, glowColor: 0xdfe8ff,
    });
  }
  puff(ps, r, x, y + 6, 6, DUST, 1.1);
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

/** The bell striking the floor: stone debris to both sides and a wide dust cloud. */
export function slamDebris(ps: Particles, r: FxRng, x: number, y: number): void {
  const n = 18 + Math.floor(fxRandom(r) * 7);
  for (let i = 0; i < n; i++) {
    const [w, h] = pick(r, CHIP_SIZES);
    spawn(ps, {
      x: x + range(r, -10, 10), y: y - 1,
      vx: side(r) * range(r, 0.5, 2.4), vy: -range(r, 1.0, 2.6),
      gravity: 0.14, life: range(r, 45, 70), colors: [pick(r, STONE)], w: w + (i % 4 === 0 ? 1 : 0), h,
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
 * Draws the particles into the pixel layer as crisp rectangles, after the entities. `camX`, `camY`
 * are the camera in whole layer pixels. Opacity is stepped in quarters, like hand-made pixel art.
 */
export function drawParticles(r: Renderer, ps: Particles, camX: number, camY: number): void {
  const d = r.density;
  const maxX = r.grid.w + 1;
  const maxY = r.grid.h + 1;
  for (const p of ps.pool) {
    if (!p.alive) continue;
    const a = Math.ceil(particleAlpha(p) * 4) / 4;
    if (a <= 0) continue;
    const w = Math.max(1, Math.round(p.w * d));
    const h = Math.max(1, Math.round(p.h * d));
    const x = Math.floor(p.x * d - w / 2) - camX;
    const y = Math.floor(p.y * d) + 1 - h - camY;
    if (x > maxX || y > maxY || x + w < 0 || y + h < 0) continue;
    if (p.outline) r.rect(x - 1, y - 1, w + 2, h + 2, rgba(OUTLINE, a));
    r.rect(x, y, w, h, rgba(particleColor(p), a));
  }
}

/** Adds the glow of sparks and embers at full resolution: a soft disc around each. */
export function drawGlow(q: SoftQuads, ps: Particles, v: WorldView): void {
  for (const p of ps.pool) {
    if (!p.alive || p.glow <= 0) continue;
    const a = particleAlpha(p) * 0.55;
    q.glow(v.x0 + p.x * v.ppw, v.y0 + (p.y - p.h / 2) * v.ppw, p.glow * v.ppw, rgba(p.glowColor, a));
  }
}
