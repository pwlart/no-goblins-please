import type { Assets } from './assets';
import { fogTint, FogPass, mistAmount, MoonbeamPass } from './fog';
import type { Renderer } from './gl';
import { isStormZone, zoneBlend, zoneInView } from './parallax';
import {
  armourBurst,
  clearParticles,
  createParticles,
  deathBurst,
  drawGlow,
  ember,
  fxRandom,
  fxRng,
  landDust,
  slamDebris,
  soil,
  spearSparks,
  stepParticles,
  type Particles,
} from './particles';
import type { Quality } from './quality';
import { SoftQuads, worldView, type ScreenPass } from './screen';
import {
  createLightning,
  drawRain,
  lightningFlash,
  lightningLevel,
  RAIN_DROPS,
  rainField,
  spawnSplashes,
  updateLightning,
  type Drop,
  type Lightning,
} from './weather';
import { SUB } from '../sim/fixed';
import type { SimEvent } from '../sim/events';
import type { World } from '../sim/world';

/**
 * The render-side atmosphere: effect particles and the lightning schedule, updated once per
 * simulation tick from that tick's events and reset with a new world; and the full-resolution passes
 * (fog, moonbeams, rain, glow, lightning flash) that draw it every frame.
 */

export interface AtmosphereOptions {
  quality: Quality;
  /** False with `?norain`. */
  rain: boolean;
}

interface SeenEnemy {
  id: number;
  kind: string;
  /** Body centre, sub-units. */
  x: number;
  y: number;
}

export interface Atmosphere {
  readonly quality: Quality;
  readonly rain: boolean;
  particles: Particles;
  lightning: Lightning;
  /** The enemies after the previous tick: an `enemyDie` event names no kind, the enemy that vanished does. */
  enemies: SeenEnemy[];
  /** Tick of the last update; a smaller world tick means the world was replaced. */
  tick: number;
}

export function createAtmosphere(opts: AtmosphereOptions): Atmosphere {
  return { quality: opts.quality, rain: opts.rain, particles: createParticles(), lightning: createLightning(), enemies: [], tick: 0 };
}

/** Forgets everything, for a new world. */
export function resetAtmosphere(a: Atmosphere): void {
  clearParticles(a.particles);
  a.lightning = createLightning();
  a.enemies = [];
  a.tick = 0;
}

/** A different seed for every tick; the salt keeps it apart from other tick hashes. */
const TICK_SALT = 0x5bd1e995;

/**
 * Updates the atmosphere after one simulation tick (after `step`), with the camera of that tick in
 * world pixels: moves the particles, starts the effects of the tick's events and of burning fire,
 * open Censers and rising Hollows, splashes rain on the tile tops in view, and runs the lightning
 * schedule (storm zones at the centre of the view; the boss intro strikes at once).
 */
export function updateAtmosphere(a: Atmosphere, world: World, camX: number, camY: number, viewW: number, viewH: number): void {
  if (world.tick < a.tick) resetAtmosphere(a);
  a.tick = world.tick;
  const ps = a.particles;
  const rng = fxRng(world.tick ^ TICK_SALT);
  stepParticles(ps, world.map, rng);

  const gone = new Set<number>();
  for (const ev of world.events) {
    const x = ev.x / SUB;
    const y = ev.y / SUB;
    switch (ev.type) {
      case 'land':
        landDust(ps, rng, x, y);
        break;
      case 'armourBreak':
        armourBurst(ps, rng, x, y);
        break;
      case 'spearStick':
        spearSparks(ps, rng, x, y, spearDir(world, ev));
        break;
      case 'enemyDie':
        deathBurst(ps, rng, x, y, vanishedKind(a, world, ev, gone));
        break;
      case 'enemySpawn':
        soil(ps, rng, x, y, 12);
        break;
      case 'bossSlam':
        slamDebris(ps, rng, x, y);
        break;
      default:
        break;
    }
  }

  for (const p of world.projectiles) {
    if (p.kind !== 'flask') continue;
    const b = p.body;
    if (p.state === 'burn') {
      if (fxRandom(rng) < 0.5) ember(ps, rng, (b.x + fxRandom(rng) * b.w) / SUB, (b.y + b.h * 0.4) / SUB);
    } else if (fxRandom(rng) < 0.3) {
      ember(ps, rng, (b.x + b.w / 2) / SUB, (b.y + b.h / 2) / SUB);
    }
  }
  for (const e of world.enemies) {
    const b = e.body;
    const cx = (b.x + b.w / 2) / SUB;
    if (e.kind === 'censer' && e.state === 'open' && fxRandom(rng) < 0.35) ember(ps, rng, cx + (fxRandom(rng) - 0.5) * 6, b.y / SUB + 3);
    else if (e.kind === 'hollow' && e.state === 'rise' && fxRandom(rng) < 0.25) soil(ps, rng, cx, (b.y + b.h) / SUB, 1);
  }

  if (a.rain) spawnSplashes(ps, rng, world.level, world.map, a.quality, camX, camY, viewW, viewH);

  const intro = world.events.some((ev) => ev.type === 'bossIntro' && ev.data === 0);
  updateLightning(a.lightning, world.tick, isStormZone(zoneInView(world.level, camX, viewW)), intro);

  a.enemies = world.enemies.map((e) => ({ id: e.id, kind: e.kind, x: e.body.x + (e.body.w >> 1), y: e.body.y + (e.body.h >> 1) }));
}

/** The direction of the spear that stuck where `ev` happened (its tip and top), 1 when none matches. */
function spearDir(world: World, ev: SimEvent): number {
  for (const p of world.projectiles) {
    if (p.kind !== 'spear' || p.state !== 'stuck' || p.body.y !== ev.y) continue;
    if ((p.dir === 1 ? p.body.x + p.body.w : p.body.x) === ev.x) return p.dir;
  }
  return 1;
}

/** The kind of the enemy that vanished this tick nearest to `ev`; each vanished enemy names one death. */
function vanishedKind(a: Atmosphere, world: World, ev: SimEvent, used: Set<number>): string | undefined {
  let best: SeenEnemy | undefined;
  let bestD = Infinity;
  for (const e of a.enemies) {
    if (used.has(e.id) || world.enemies.some((n) => n.id === e.id)) continue;
    const d = Math.abs(e.x - ev.x) + Math.abs(e.y - ev.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  if (best === undefined) return undefined;
  used.add(best.id);
  return best.kind;
}

/** The lightning level at the world's tick, 0 to 1 (see `lightningLevel`). */
export function atmosphereLightning(a: Atmosphere, tick: number): number {
  return lightningLevel(a.lightning, tick);
}

/** The flash's white at its peak and the light added over the afterglow (until the light pass raises the ambient). */
const FLASH_ALPHA = 0.5;
const AFTERGLOW_ALPHA = 0.07;
const FLASH_RGB = 0xdce6ff;

export interface AtmosphereFx {
  /**
   * The full-resolution passes of a frame, in order: fog, moonbeams (High only), rain, glow, lightning
   * flash. `layerX`, `layerY` is the camera in whole layer pixels as given to `drawWorld`; `alpha`
   * the fraction of the tick that has passed (smooth rain and fog drift between ticks).
   */
  passes(world: World, a: Atmosphere, layerX: number, layerY: number, alpha?: number): ScreenPass[];
}

/** Creates the GPU side of the atmosphere for a renderer. */
export function createAtmosphereFx(r: Renderer, assets: Assets): AtmosphereFx {
  const fog = new FogPass(r.gl);
  const beams = new MoonbeamPass(r.gl);
  const quads = new SoftQuads(r.gl);
  const drops: Drop[] = [];
  return {
    passes(world, a, layerX, layerY, alpha = 0) {
      const tick = world.tick;
      const time = tick + alpha;
      const camX = layerX / r.density;
      const camY = layerY / r.density;
      const storm = zoneBlend(world.level, camX, r.view.w);
      const lightning = lightningLevel(a.lightning, tick);
      const flash = lightningFlash(a.lightning, tick);
      const passes: ScreenPass[] = [
        {
          draw: (f) =>
            fog.draw(f, worldView(f, layerX, layerY), {
              tint: fogTint(storm),
              mist: mistAmount(world.level, camX, r.view.w),
              flash: lightning,
              time,
              quality: a.quality,
              viewW: r.view.w,
              viewH: r.view.h,
            }),
        },
      ];
      if (a.quality === 'high') {
        passes.push({
          draw: (f) =>
            beams.draw(f, { mid: assets.sheets['bg/monastery-mid'], camX, camY, mapH: world.map.h, viewH: r.view.h, share: 1 - storm }),
        });
      }
      if (a.rain) {
        passes.push({
          draw: (f) => {
            const v = worldView(f, layerX, layerY);
            quads.begin(f);
            drawRain(quads, rainField(RAIN_DROPS[a.quality], time, v.camX, v.camY, r.view.w, r.view.h, drops), world.level, v, lightning);
            quads.flush();
          },
        });
      }
      passes.push({
        draw: (f) => {
          quads.begin(f);
          drawGlow(quads, a.particles, worldView(f, layerX, layerY));
          quads.flush();
        },
      });
      if (flash > 0 || lightning > 0) {
        const glow = Math.min(1, flash * FLASH_ALPHA + lightning * AFTERGLOW_ALPHA);
        passes.push({
          draw: (f) => {
            const l = f.layout;
            quads.begin(f);
            quads.fill(l.offX, l.offY, l.viewW, l.viewH, ((FLASH_RGB << 8) | Math.round(glow * 255)) >>> 0);
            quads.flush();
          },
        });
      }
      return passes;
    },
  };
}
