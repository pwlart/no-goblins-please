import { animFrame, frameRect } from './sprites';
import type { Assets } from './assets';
import { atmosphereLightning, heroFlash, LIVE_TICK, type Atmosphere, type FrameTime } from './atmosphere';
import { drawFallbackHero, fallbackPose } from './fallback-hero';
import type { Renderer } from './gl';
import { drawBoss, drawCorpses, drawEnemies, drawPickups, drawProjectiles, drawPropSprites } from './entity-draw';
import { createEntityAnim, type EntityAnimState } from './entity-anim';
import { drawGreybox } from './greybox';
import { createStatueMemory, drawDecor, levelDecor, updateStatues, type StatueMemory } from './decor';
import { heroSpriteOrigin, type HeroAnimState } from './hero-anim';
import { darkRooms, roomLit } from './light';
import { drawParallax, zoneBlend } from './parallax';
import { drawParticles } from './particles';
import { heroShift, type DrawState } from './snapshot';
import { drawSky } from './sky';
import { drawSealed, drawTiles } from './tiles';
import { scaledView } from './view';
import { toPx } from '../sim/fixed';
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
}

const NO_ENTITIES = createEntityAnim();

/** What each game's statues have done so far: render-side only, the simulation never reads it. */
const STATUES = new WeakMap<World, StatueMemory>();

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
  drawParallax(r, assets, storm, wx, wy, world.map.h, undefined, lightning, world.tick);
  r.endBackground();

  r.beginPixels();
  drawTiles(r, world, camX, camY);
  let statues = STATUES.get(world);
  if (!statues) STATUES.set(world, (statues = createStatueMemory()));
  const decor = levelDecor(world.level);
  const hb = world.hero.body;
  updateStatues(statues, decor, world.level, { x: toPx(hb.x + (hb.w >> 1)), facing: world.hero.facing });
  drawDecor(r, world.level, assets, decor, camX, camY, world.tick, statues);
  const st = opts.entities ?? NO_ENTITIES;
  drawPropSprites(r, world, camX, camY);
  drawPickups(r, world, assets, camX, camY, opts.draw);
  drawBoss(r, world, assets, st, camX, camY, opts.draw);
  drawEnemies(r, world, assets, st, camX, camY, opts.draw);
  drawCorpses(r, world, assets, st, camX, camY);
  drawProjectiles(r, world, camX, camY, opts.draw);
  drawSealed(r, world, camX, camY);
  drawDarkness(r, world, camX, camY);
  drawHero(r, world, assets, anim, camX, camY, a ? heroFlash(a, world.tick, t) : false, opts.draw);
  if (a) drawParticles(r, a.particles, camX, camY, t.alpha);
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
  const elapsed = world.tick - anim.startTick;
  const sheet = assets.sheets[`hero-${anim.variant}`];
  const meta = sheet?.meta;
  const def = meta?.animations[anim.name];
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
  drawFallbackHero(scaledView(r), fallbackPose(anim.name, Math.max(0, elapsed)), anim.variant, h.facing, ax, ay);
}
