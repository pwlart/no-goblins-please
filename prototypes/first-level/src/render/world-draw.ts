import { animFrame, frameRect } from './sprites';
import type { Assets } from './assets';
import { atmosphereLightning, heroFlash, LIVE_TICK, type Atmosphere, type FrameTime } from './atmosphere';
import { drawFallbackHero, fallbackPose } from './fallback-hero';
import type { Renderer } from './gl';
import { drawBoss, drawCorpses, drawEnemies, drawPickups, drawProjectiles, drawPropSprites } from './entity-draw';
import { createEntityAnim, type EntityAnimState } from './entity-anim';
import { drawGreybox } from './greybox';
import { createFigureMemory, shrineCheckpointX, stepFigureMemory, type FigureMemory } from './figures';
import { createInscriptionMemory, drawInscriptions, type InscriptionMemory } from './inscriptions';
import { bucketSplash, createBucketMemory, createStatueMemory, drawDecor, levelDecor, nodStateOf, updateStatues, type StatueMemory } from './decor';
import { arrivalHeroHidden } from './arrival';
import { heroSpriteOrigin, impatientSwing, recordHeroFrame, stepImpatience, type HeroAnimState } from './hero-anim';
import { darkRooms, roomLit, updateLightsOut, type DarkRoom } from './light';
import { drawParallax, zoneBlend } from './parallax';
import { drawParticles } from './particles';
import { heroShift, type DrawState } from './snapshot';
import { drawSky } from './sky';
import { drawSealed, drawTiles, tileSealed } from './tiles';
import { scaledView } from './view';
import { toPx } from '../sim/fixed';
import { T } from '../sim/level';
import type { World } from '../sim/world';

export interface WorldDrawOptions {
  /** Pure greybox look (`?greybox`): the hero is a box too. */
  greybox?: boolean;
  /** Render-side animation state of enemies, corpses and the boss; without it everything starts at the current tick. */
  entities?: EntityAnimState;
  /** Effect particles, lightning and the armour's flash; without it none of them is drawn. */
  atmosphere?: Atmosphere;
  /** The moment the frame shows (default: the current tick, live). */
  time?: FrameTime;
  /**
   * Where the hero and every body with an id are drawn, between two ticks (see `lerpDrawState`);
   * without it everything is at the world's current tick. Its camera is not read here: the caller
   * turns it into `camX`, `camY`.
   */
  draw?: DrawState;
  /**
   * The background's camera in layer pixels (the whole part of the smooth camera; `present` shifts the
   * background by the fraction). Default: `camX`, `camY`, the playfield's.
   */
  backdrop?: { x: number; y: number };
  /** Ticks since a run began from the title (the arrival, see `arrival.ts`): the hero is not drawn at first. Absent: no arrival. */
  arrival?: number;
  /** The title scene: it has extra code-drawn layers among the parallax sheets. */
  titleLayers?: boolean;
}

const NO_ENTITIES = createEntityAnim();

/** What each game's statues have done so far: render-side only, the simulation never reads it. */
const STATUES = new WeakMap<World, StatueMemory>();
/** How long the hero has stood still, for the far figures: render-side only. */
const FIGURES = new WeakMap<World, FigureMemory>();
const INSCRIPTIONS = new WeakMap<World, InscriptionMemory>();

/** The far figures' render memory of `world` (the lab sets it for stills). */
export function figureMemory(world: World): FigureMemory {
  let m = FIGURES.get(world);
  if (!m) FIGURES.set(world, (m = createFigureMemory()));
  return m;
}

/** The hero's feet must be this close to the door's floor (world px) to walk through it. */
const BUCKET_REACH_Y = 20;

/**
 * Lets the nods see one simulation tick: the hero's frame for the mirror, the bucket over a door the hero walks
 * through, and the torches and candles a flying knife puts out. Call once per tick, after `heroAnimation`; the world
 * is only read.
 */
export function stepNods(world: World, anim: HeroAnimState): void {
  const nods = nodStateOf(world);
  const hb = world.hero.body;
  nods.hero = { x: toPx(hb.x + (hb.w >> 1)), y: toPx(hb.y + hb.h) };
  recordHeroFrame(nods.trail, world.hero, anim, world.tick);
  stepImpatience(nods.impatience, world.hero, world.tick);
  const decor = levelDecor(world.level);
  updateLightsOut(nods.lightsOut, world.projectiles, decor, world.tick);
  for (const o of decor) {
    if (o.kind !== 'ajarDoor') continue;
    const key = `${o.x},${o.y}`;
    let m = nods.buckets.get(key);
    if (!m) nods.buckets.set(key, (m = createBucketMemory()));
    // A hero falling or leaping past the doorway high above it does not set the bucket off.
    bucketSplash(o, Math.abs(nods.hero.y - o.y) <= BUCKET_REACH_Y ? nods.hero.x : Infinity, world.tick, m);
  }
}

/**
 * Draws the world into the pixel layers: sky and parallax into the background layer, tiles,
 * decoration, sprites and effect particles into the playfield layer (each layer begun and ended
 * here). `camX`, `camY` are the playfield's camera in whole layer pixels (see `playfieldCamera`; the
 * background has its own, `opts.backdrop`). Tiles are the
 * procedural tilesets of their zones, with torches, candles, gravestones, chains, grass, cracks and
 * puddles on them; the hero, enemies, boss, pickups and projectiles are sprites from their sheets, or
 * the code-drawn fallbacks when a sheet is missing. Lightning lights the sky and turns the far
 * background layers into silhouettes. With `greybox` everything is boxes in the playfield on a black
 * background.
 */
export function drawWorld(
  r: Renderer,
  world: World,
  assets: Assets,
  anim: HeroAnimState,
  camX: number,
  camY: number,
  opts: WorldDrawOptions = {},
): void {
  if (opts.greybox) {
    r.beginPixels();
    drawGreybox(r, world, camX, camY, {}, opts.draw);
    r.endPixels();
    return;
  }
  const t = opts.time ?? LIVE_TICK;
  const a = opts.atmosphere;
  // Sky and parallax: the background, behind the fog. The near layers stay behind the playfield too.
  const wx = (opts.backdrop?.x ?? camX) / r.density;
  const wy = (opts.backdrop?.y ?? camY) / r.density;
  const px = camX / r.density;
  const storm = zoneBlend(world.level, px, r.view.w);
  const lightning = a ? atmosphereLightning(a, world.tick, t) : 0;
  r.beginBackground();
  const strike = a && !t.still ? a.lightning.strike : null;
  drawSky(r, storm, wx, world.tick, lightning, strike === null ? null : { strike, age: world.tick - strike });
  const fm = figureMemory(world);
  const shrineX = shrineCheckpointX(world.level);
  stepFigureMemory(fm, world.tick, toPx(world.hero.body.x + (world.hero.body.w >> 1)), shrineX);
  drawParallax(r, assets, storm, wx, wy, world.map.h, undefined, lightning, world.tick, { restingTicks: fm.restingTicks, stillTicks: fm.stillTicks, shrineX }, opts.titleLayers === true);
  r.endBackground();

  r.beginPixels();
  drawTiles(r, world, camX, camY);
  let statues = STATUES.get(world);
  if (!statues) STATUES.set(world, (statues = createStatueMemory()));
  const decor = levelDecor(world.level);
  const hb = world.hero.body;
  updateStatues(statues, decor, world.level, { x: toPx(hb.x + (hb.w >> 1)), facing: world.hero.facing });
  const nods = nodStateOf(world);
  nods.hero = { x: toPx(hb.x + (hb.w >> 1)), y: toPx(hb.y + hb.h) };
  drawDecor(r, world.level, assets, decor, camX, camY, world.tick, statues, nods);
  const st = opts.entities ?? NO_ENTITIES;
  drawPropSprites(r, world, camX, camY);
  drawPickups(r, world, assets, camX, camY, opts.draw);
  drawBoss(r, world, assets, st, camX, camY, opts.draw);
  drawEnemies(r, world, assets, st, camX, camY, opts.draw);
  drawCorpses(r, world, assets, st, camX, camY);
  drawProjectiles(r, world, camX, camY, opts.draw);
  drawSealed(r, world, camX, camY);
  drawDarkness(r, world, camX, camY);
  if (!arrivalHeroHidden(opts.arrival)) drawHero(r, world, assets, anim, camX, camY, a ? heroFlash(a, world.tick, t) : false, opts.draw);
  if (a) drawParticles(r, a.particles, camX, camY, t.alpha);
  let inscriptions = INSCRIPTIONS.get(world);
  if (!inscriptions) INSCRIPTIONS.set(world, (inscriptions = createInscriptionMemory()));
  drawInscriptions(r, world, camX, camY, inscriptions);
  r.endPixels();
}

/**
 * Blacks out every dark room in view that has no burning flask in it, over the tiles, props and bodies
 * (the hero is drawn on top, so he can still be steered). `camX`, `camY` are whole layer pixels.
 */
export function drawDarkness(r: Renderer, world: World, camX: number, camY: number): void {
  const d = r.density;
  for (const room of darkRooms(world.level)) {
    if (roomLit(room, world)) continue;
    const x = room.x * d - camX;
    const y = room.y * d - camY;
    const w = room.w * d;
    const h = room.h * d;
    if (x + w <= 0 || y + h <= 0 || x >= r.grid.w || y >= r.grid.h) continue;
    r.rect(x, y, w, h, 0x000000ff);
    drawMarkers(r, world, room, camX, camY);
  }
}

/** The faint glow (0xRRGGBB at its dimmest and brightest) that marks switches and chains in a black room. */
const MARKER_DIM = [0x5c, 0x3e, 0x16] as const;
const MARKER_PULSE_TICKS = 90;
/** Width of a chain's glow in world px, and the inset of a switch's. */
const CHAIN_GLOW = 4;
const SWITCH_INSET = 3;

/**
 * Wall switches and chain tiles inside a black room glow faintly and steadily (a slow pulse), so the hero
 * can find them without light. Not drawn for a hidden room that is not found yet: it still reads as rock.
 */
function drawMarkers(r: Renderer, world: World, room: DarkRoom, camX: number, camY: number): void {
  const d = r.density;
  const k = 0.75 + 0.25 * Math.sin((world.tick / MARKER_PULSE_TICKS) * 2 * Math.PI);
  const colour = ((Math.round(MARKER_DIM[0] * k) << 24) | (Math.round(MARKER_DIM[1] * k) << 16) | (Math.round(MARKER_DIM[2] * k) << 8) | 0xff) >>> 0;
  const tile = 16;
  const tx0 = room.x / tile;
  const ty0 = room.y / tile;
  const tw = room.w / tile;
  const th = room.h / tile;
  const at = (tx: number, ty: number, ox: number, oy: number, w: number, h: number): void =>
    r.rect((tx * tile + ox) * d - camX, (ty * tile + oy) * d - camY, w * d, h * d, colour);
  for (let ty = ty0; ty < ty0 + th; ty++) {
    for (let tx = tx0; tx < tx0 + tw; tx++) {
      if (world.map.tiles[ty * world.map.w + tx] === T.Chain && !tileSealed(world, tx, ty)) {
        at(tx, ty, (tile - CHAIN_GLOW) / 2, 0, CHAIN_GLOW, tile);
      }
    }
  }
  for (const p of world.props) {
    if (p.kind !== 'switch') continue;
    // A switch sits in the wall of the room, so it belongs to the room when it touches or lies in it.
    if (p.tx + p.w < tx0 || p.tx > tx0 + tw || p.ty + p.h < ty0 || p.ty > ty0 + th) continue;
    // The switch's own tiles keep their look under the rock cover, so ask about the room tile next to it.
    const inX = Math.min(Math.max(p.tx, tx0), tx0 + tw - 1);
    const inY = Math.min(Math.max(p.ty, ty0), ty0 + th - 1);
    if (tileSealed(world, inX, inY)) continue;
    at(p.tx, p.ty, SWITCH_INSET, SWITCH_INSET, p.w * tile - 2 * SWITCH_INSET, p.h * tile - 2 * SWITCH_INSET);
  }
}

function drawHero(
  r: Renderer,
  world: World,
  assets: Assets,
  anim: HeroAnimState,
  camX: number,
  camY: number,
  flash: boolean,
  ds: DrawState | undefined,
): void {
  const h = world.hero;
  const { dx, dy } = heroShift(ds, h.body.x, h.body.y);
  const sheet = assets.sheets[`hero-${anim.variant}`];
  const meta = sheet?.meta;
  // Standing about for ten seconds, he swings his weapon (render only: nothing is thrown).
  const swing = anim.name === 'idle' && h.state === 'stand' ? impatientSwing(nodStateOf(world).impatience, world.tick, meta) : null;
  const animName = swing?.name ?? anim.name;
  const elapsed = swing ? swing.elapsed : world.tick - anim.startTick;
  const def = meta?.animations[animName];
  if (sheet?.tex && meta && def) {
    // A sheet that only exists at the lower density is enlarged.
    const scale = sheet.scale ?? 1;
    const { x, y } = heroSpriteOrigin(meta, h.body, h.facing, r.density, scale);
    const { sx, sy } = frameRect(meta, animFrame(def, Math.max(0, elapsed)));
    const flip = h.facing === -1;
    r.sprite(sheet.tex, sx, sy, meta.cell[0], meta.cell[1], x + dx * r.density - camX, y + dy * r.density - camY, flip, 0xffffffff, flash, scale, true);
    return;
  }
  const ax = toPx(h.body.x + (h.body.w >> 1)) + dx - camX / r.density;
  const ay = toPx(h.body.y + h.body.h) + dy - camY / r.density;
  drawFallbackHero(scaledView(r), fallbackPose(animName, Math.max(0, elapsed)), anim.variant, h.facing, ax, ay);
}
