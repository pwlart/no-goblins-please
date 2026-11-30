import { animFrame, frameRect } from './sprites';
import type { Assets } from './assets';
import { drawFallbackHero, fallbackPose } from './fallback-hero';
import type { Renderer } from './gl';
import { drawGreybox } from './greybox';
import { heroSpriteOrigin, type HeroAnimState } from './hero-anim';
import { toPx } from '../sim/fixed';
import type { World } from '../sim/world';

export interface WorldDrawOptions {
  /** Pure greybox look (`?greybox`): the hero is a box too. */
  greybox?: boolean;
}

/**
 * Draws the world into the pixel layer, between `beginPixels` and `endPixels`, at whole camera
 * pixels. Tiles, enemies, projectiles and pickups are still greybox boxes; the hero is a sprite
 * from its sheet, or the code-drawn fallback when the sheet is missing.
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
  drawGreybox(r, world, camX, camY, false);
  drawHero(r, world, assets, anim, camX, camY);
}

function drawHero(r: Renderer, world: World, assets: Assets, anim: HeroAnimState, camX: number, camY: number): void {
  const h = world.hero;
  const elapsed = world.tick - anim.startTick;
  const sheet = assets.sheets[`hero-${anim.variant}`];
  const meta = sheet?.meta;
  const def = meta?.animations[anim.name];
  if (sheet?.tex && meta && def) {
    const { x, y } = heroSpriteOrigin(meta, h.body, h.facing);
    const { sx, sy } = frameRect(meta, animFrame(def, Math.max(0, elapsed)));
    r.sprite(sheet.tex, sx, sy, meta.cell[0], meta.cell[1], x - camX, y - camY, h.facing === -1);
    return;
  }
  const ax = toPx(h.body.x + (h.body.w >> 1)) - camX;
  const ay = toPx(h.body.y + h.body.h) - camY;
  drawFallbackHero(r, fallbackPose(anim.name, Math.max(0, elapsed)), anim.variant, h.facing, ax, ay);
}
