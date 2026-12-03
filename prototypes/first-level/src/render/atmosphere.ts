import type { Assets } from './assets';
import { levelDecor, nodStateOf, noteSpawn } from './decor';
import { floorLine, fogTint, FogPass, mistAmount, MoonbeamPass, type FogParams } from './fog';
import type { Renderer } from './gl';
import { ambientLight, collectLights, LightBuffer, RECENT_TICKS, stuckSpearAt, type LightDecor, type LightFrameParams, type RecentEvent } from './light';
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
import { BLOOM_LEVELS, GRAIN, grainSeed, shakeOffset, SHAKES, startShake, zoneGrade, type PostParams, type Shake } from './post';
import type { Quality } from './quality';
import { SoftQuads, worldView, type ScreenFrame, type ScreenPass, type ScreenStage } from './screen';
import type { DrawState } from './snapshot';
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
 * The render-side atmosphere: effect particles, the lightning schedule and the recent events the light
 * remembers and the screen shake, updated once per simulation tick from that tick's events and reset with a new world; and
 * the full-resolution passes (light, fog, moonbeams, mist, rain, glow, lightning flash) that draw it
 * every frame.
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
  /**
   * The render quality. It may change at any time (the automatic step-down): the next tick's
   * splashes and the next frame's passes use the new one.
   */
  quality: Quality;
  readonly rain: boolean;
  particles: Particles;
  lightning: Lightning;
  /** The enemies after the previous tick: an `enemyDie` event names no kind, the enemy that vanished does. */
  enemies: SeenEnemy[];
  /** Tick of the latest `armourBreak`, null before one: the hero's body flashes after it. */
  armourTick: number | null;
  /** The events of the last `RECENT_TICKS` ticks: light that outlives its tick (sparks). */
  recent: RecentEvent[];
  /** The screen shake the latest impact started, null before one. */
  shake: Shake | null;
  /** Tick of the last update; a smaller world tick means the world was replaced. */
  tick: number;
}

export function createAtmosphere(opts: AtmosphereOptions): Atmosphere {
  return {
    quality: opts.quality,
    rain: opts.rain,
    particles: createParticles(),
    lightning: createLightning(),
    enemies: [],
    armourTick: null,
    recent: [],
    shake: null,
    tick: 0,
  };
}

/** Forgets everything, for a new world. */
export function resetAtmosphere(a: Atmosphere): void {
  clearParticles(a.particles);
  a.lightning = createLightning();
  a.enemies = [];
  a.armourTick = null;
  a.recent = [];
  a.shake = null;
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
  // Impact particles hang in the air during a hit stop; rain and fog keep moving.
  if (world.hitStop === 0) stepParticles(ps, world.map, rng);

  const gone = new Set<number>();
  for (const ev of world.events) {
    const shake = SHAKES[ev.type];
    if (shake) a.shake = startShake(a.shake, world.tick, shake.amp, shake.dur);
    const x = ev.x / SUB;
    const y = ev.y / SUB;
    switch (ev.type) {
      case 'land':
        landDust(ps, rng, x, y);
        break;
      case 'armourBreak':
        armourBurst(ps, rng, x, y);
        a.armourTick = world.tick;
        break;
      case 'spearStick':
        spearSparks(ps, rng, x, y, spearDir(world, ev));
        break;
      case 'enemyDie':
        deathBurst(ps, rng, x, y, vanishedKind(a, world, ev, gone));
        break;
      case 'enemySpawn':
        soil(ps, rng, x, y, 12);
        crumbleStatues(a, world, x, y);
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

  a.recent = a.recent.filter((ev) => world.tick - ev.tick < RECENT_TICKS);
  for (const ev of world.events) a.recent.push({ ...ev, tick: world.tick });

  a.enemies = world.enemies.map((e) => ({ id: e.id, kind: e.kind, x: e.body.x + (e.body.w >> 1), y: e.body.y + (e.body.h >> 1) }));
}

/** The crumbling statue beside a Hollow's spawner starts to fall apart, in a puff of dust (render only). */
function crumbleStatues(a: Atmosphere, world: World, x: number, y: number): void {
  const nods = nodStateOf(world);
  const decor = levelDecor(world.level);
  const before = nods.crumbles.size;
  noteSpawn(nods, decor, x, y, world.tick);
  if (nods.crumbles.size === before) return;
  const rng = fxRng(world.tick ^ TICK_SALT ^ 0x5a7e);
  for (const o of decor) if (o.kind === 'crumblingStatue' && nods.crumbles.get(`${o.x},${o.y}`) === world.tick) soil(a.particles, rng, o.x, o.y - 6, 10);
}

/** The direction of the spear that stuck where `ev` happened (its tip and top), 1 when none matches. */
function spearDir(world: World, ev: SimEvent): number {
  return stuckSpearAt(world, ev)?.dir ?? 1;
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

/** Ticks the hero's body flashes white after the armour breaks. */
export const HERO_FLASH_TICKS = 4;

/**
 * The moment a frame shows. `alpha` is the drawn moment between the previous (0) and the current (1)
 * tick, as for the camera; the lab draws the current tick (1). `still` is true when the world did not
 * step (pause, game over, ending, title): the frame then shows the current tick without any of the
 * short-lived light of a strike, of sparks or the armour's flash, which would otherwise hang on screen.
 */
export interface FrameTime {
  alpha: number;
  still: boolean;
}

/** The current tick, as the lab draws it. */
export const LIVE_TICK: FrameTime = { alpha: 1, still: false };

/** What the passes of a frame draw. */
export interface StagePlan {
  /** The drawn moment in ticks, fractional: `tick - 1 + alpha`. */
  time: number;
  /** Lightning level (0 to 1) and the white flash (0 to 1); both 0 on a still frame. */
  lightning: number;
  flash: number;
  moonbeams: boolean;
  rain: boolean;
}

/** The plan of a frame at the world's `tick`. Reads the atmosphere's quality every time, so it can change at any time. */
export function stagePlan(a: Atmosphere, tick: number, t: FrameTime = LIVE_TICK): StagePlan {
  return {
    time: tick - 1 + t.alpha,
    lightning: t.still ? 0 : lightningLevel(a.lightning, tick),
    flash: t.still ? 0 : lightningFlash(a.lightning, tick),
    moonbeams: a.quality === 'high',
    rain: a.rain,
  };
}

/** The lightning level at the world's tick, 0 to 1 (see `lightningLevel`); 0 on a still frame. */
export function atmosphereLightning(a: Atmosphere, tick: number, t: FrameTime = LIVE_TICK): number {
  return stagePlan(a, tick, t).lightning;
}

/** Whether the hero's body is drawn flashing white: for a few ticks after the armour broke. Never on a still frame. */
export function heroFlash(a: Atmosphere, tick: number, t: FrameTime = LIVE_TICK): boolean {
  return !t.still && a.armourTick !== null && tick - a.armourTick < HERO_FLASH_TICKS;
}

/** The white of the lightning flash at its peak. The afterglow raises the ambient light instead (see `ambientLight`). */
const FLASH_ALPHA = 0.5;
const FLASH_RGB = 0xdce6ff;
const NO_DECOR: readonly LightDecor[] = [];

export interface StageOptions {
  /** The moment the frame shows (default: the current tick, live). */
  time?: FrameTime;
  /**
   * Where every body with an id is drawn between two ticks (see `lerpDrawState`), as given to
   * `drawWorld`: the lights on projectiles follow their sprites. Without it: the current tick.
   */
  draw?: DrawState;
  /** The decoration that gives light, torches and candles (the game passes `levelDecor`). Default: none. */
  decor?: readonly LightDecor[];
  /** The background's camera in world pixels (it keeps its fraction); default: the playfield's. */
  backdrop?: { x: number; y: number };
}

export interface AtmosphereFx {
  /**
   * The full-resolution passes of a frame. Behind the playfield: fog and moonbeams (High only). In
   * front of it: the thin ground mist, rain, glow and the lightning flash. And the light: the world's
   * point lights, the decoration's torches and candles, and the zone's ambience. `layerX`, `layerY` is
   * the camera in whole layer pixels as given to `drawWorld`.
   */
  stage(world: World, a: Atmosphere, layerX: number, layerY: number, opts?: StageOptions): ScreenStage;
}

/** Creates the GPU side of the atmosphere for a renderer. */
export function createAtmosphereFx(r: Renderer, assets: Assets): AtmosphereFx {
  const fog = new FogPass(r.gl);
  const beams = new MoonbeamPass(r.gl);
  const quads = new SoftQuads(r.gl);
  const lightBuffer = new LightBuffer(r.gl);
  const drops: Drop[] = [];
  return {
    stage(world, a, layerX, layerY, opts = {}) {
      const t = opts.time ?? LIVE_TICK;
      const plan = stagePlan(a, world.tick, t);
      const camX = layerX / r.density;
      const camY = layerY / r.density;
      const bg = opts.backdrop ?? { x: camX, y: camY };
      const storm = zoneBlend(world.level, camX, r.view.w);
      const lightParams: LightFrameParams = {
        lights: collectLights(world, world.level, opts.decor ?? NO_DECOR, t.still ? [] : a.recent, world.tick, opts.draw, nodStateOf(world).lightsOut),
        map: world.map,
        quality: a.quality,
        ambience: ambientLight(world.level, camX, r.view.w, plan.lightning),
        moon: 1 - storm,
      };
      const light = { prepare: (f: ScreenFrame) => lightBuffer.render(f, worldView(f, layerX, layerY), lightParams) };
      const fogParams: FogParams = {
        tint: fogTint(world.level, camX, r.view.w),
        mist: mistAmount(world.level, camX, r.view.w),
        floor: floorLine(world.level, camX, r.view.w),
        flash: plan.lightning,
        time: plan.time,
        quality: a.quality,
      };
      const behind: ScreenPass[] = [{ draw: (f) => fog.drawBehind(f, worldView(f, layerX, layerY), fogParams) }];
      if (plan.moonbeams) {
        behind.push({
          draw: (f) =>
            beams.draw(f, { mid: assets.sheets['bg/monastery-mid'], camX: bg.x, camY: bg.y, mapH: world.map.h, viewH: r.view.h, share: 1 - storm, time: plan.time }),
        });
      }
      const front: ScreenPass[] = [{ draw: (f) => fog.drawFront(f, worldView(f, layerX, layerY), fogParams) }];
      if (plan.rain) {
        front.push({
          draw: (f) => {
            const v = worldView(f, layerX, layerY);
            quads.begin(f);
            drawRain(quads, rainField(RAIN_DROPS[a.quality], plan.time, v.camX, v.camY, r.view.w, r.view.h, drops), world.level, v, plan.lightning);
            quads.flush();
          },
        });
      }
      front.push({
        draw: (f) => {
          quads.begin(f);
          drawGlow(quads, a.particles, worldView(f, layerX, layerY), t.alpha);
          quads.flush();
        },
      });
      if (plan.flash > 0) {
        const glow = Math.min(1, plan.flash * FLASH_ALPHA);
        front.push({
          draw: (f) => {
            const l = f.layout;
            quads.begin(f);
            quads.fill(l.offX, l.offY, l.viewW, l.viewH, ((FLASH_RGB << 8) | Math.round(glow * 255)) >>> 0);
            quads.flush();
          },
        });
      }
      const post: PostParams = {
        tonemap: true,
        bloomLevels: BLOOM_LEVELS[a.quality],
        grade: zoneGrade(world.level, camX, r.view.w),
        grain: GRAIN,
        grainSeed: grainSeed(world.tick),
        shake: t.still ? { x: 0, y: 0 } : shakeOffset(a.shake, plan.time, r.density),
      };
      return { behind, front, light, post };
    },
  };
}
