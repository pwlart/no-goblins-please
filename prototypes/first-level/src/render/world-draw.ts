import { animFrame, frameRect } from './sprites';
import type { Assets } from './assets';
import { atmosphereLightning, type Atmosphere } from './atmosphere';
import { drawFallbackHero, fallbackPose } from './fallback-hero';
import type { Renderer } from './gl';
import { drawBoss, drawCorpses, drawEnemies, drawPickups, drawProjectiles } from './entity-draw';
import { createEntityAnim, type EntityAnimState } from './entity-anim';
import { drawGreybox } from './greybox';
import { heroSpriteOrigin, type HeroAnimState } from './hero-anim';
import { drawParallax, zoneBlend } from './parallax';
import { drawParticles } from './particles';
import { drawSky } from './sky';
import { scaledView } from './view';
import { toPx } from '../sim/fixed';
import type { World } from '../sim/world';

export interface WorldDrawOptions {
  /** Pure greybox look (`?greybox`): the hero is a box too. */
  greybox?: boolean;
  /** Render-side animation state of enemies, corpses and the boss; without it everything starts at the current tick. */
  entities?: EntityAnimState;
  /** Effect particles and lightning; without it neither is drawn. */
  atmosphere?: Atmosphere;
}

const NO_ENTITIES = createEntityAnim();

/**
 * Draws the world into the pixel layer, between `beginPixels` and `endPixels`. `camX`, `camY` are
 * whole layer pixels (the world camera times `r.density`). Tiles are still greybox boxes; the hero, enemies, boss, pickups and projectiles are sprites
 * from their sheets, or the code-drawn fallbacks when a sheet is missing. Effect particles go on top;
 * lightning lights the sky and turns the far background layers into silhouettes.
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
    drawGreybox(r, world, camX, camY);
    return;
  }
  // Sky and parallax first; the near layers stay behind the playfield too.
  const wx = camX / r.density;
  const wy = camY / r.density;
  const storm = zoneBlend(world.level, wx, r.view.w);
  const lightning = opts.atmosphere ? atmosphereLightning(opts.atmosphere, world.tick) : 0;
  drawSky(r, storm, wx, world.tick, lightning);
  drawParallax(r, assets, storm, wx, wy, world.map.h, undefined, lightning);
  drawGreybox(r, world, camX, camY, { hero: false, entities: false, backdrop: false });
  const st = opts.entities ?? NO_ENTITIES;
  drawPickups(r, world, assets, camX, camY);
  drawBoss(r, world, assets, st, camX, camY);
  drawEnemies(r, world, assets, st, camX, camY);
  drawCorpses(r, world, assets, st, camX, camY);
  drawProjectiles(r, world, camX, camY);
  drawHero(r, world, assets, anim, camX, camY);
  if (opts.atmosphere) drawParticles(r, opts.atmosphere.particles, camX, camY);
}

function drawHero(r: Renderer, world: World, assets: Assets, anim: HeroAnimState, camX: number, camY: number): void {
  const h = world.hero;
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
    r.sprite(sheet.tex, sx, sy, meta.cell[0], meta.cell[1], x - camX, y - camY, flip, 0xffffffff, false, scale);
    return;
  }
  const ax = toPx(h.body.x + (h.body.w >> 1)) - camX / r.density;
  const ay = toPx(h.body.y + h.body.h) - camY / r.density;
  drawFallbackHero(scaledView(r), fallbackPose(anim.name, Math.max(0, elapsed)), anim.variant, h.facing, ax, ay);
}
