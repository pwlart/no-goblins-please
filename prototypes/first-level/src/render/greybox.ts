import { px, toPx } from '../sim/fixed';
import { T } from '../sim/level';
import { isOneWayTile, TILE } from '../sim/physics';
import { PICKUP_SIZE } from '../sim/tuning';
import type { World } from '../sim/world';
import type { Renderer } from './gl';

/** Tile size in world pixels. */
const TILE_PX = toPx(TILE);

// Colours, packed 0xRRGGBBAA.
const BACKDROP = 0x0b0e1aff;
const SOLID = 0x3a3f55ff;
const ONE_WAY = 0x6b7394ff;
const RUNG = 0x8a6a3aff;
const HERO_ARMOUR = 0xc8ccd8ff;
const HERO_BARE = 0xe8d2b0ff;
const SPEAR = 0xd8c070ff;
const KNIFE = 0xc0c8d8ff;
const FLASK = 0xe08030ff;
const FIRE = 0xf06020a0;
const SICKLE = 0xa0b0c0ff;
const HOLLOW = 0x6f8f6aff;
const BELLBAT = 0x7a5a8cff;
const FIEND = 0x4a8a8cff;
const FIEND_WINDUP = 0xd05a5aff;
const FLASH = 0xffffffff;
const CENSER_CLOSED = 0x6a5a40ff;
const CENSER_OPEN = 0xc07a30ff;
const EMBER = 0xff7a30ff;
const PICKUP = 0xf0d060ff;
const CHICKEN = 0xf0e040ff;

const PICKUP_SIZE_SUB = px(PICKUP_SIZE);

/** Height of the one-way surface strip, in world pixels. */
const ONE_WAY_H = 3;

/**
 * Draws the world as flat boxes into the pixel layer, between `beginPixels` and `endPixels`.
 * `camX`, `camY` are whole world pixels: the world pixel at the layer's top left.
 * One-way surfaces include the top tile of each ladder, as in the physics.
 */
export function drawGreybox(r: Renderer, world: World, camX: number, camY: number): void {
  const level = world.level;
  // The layer is one pixel larger than the grid in each direction.
  const layerW = r.grid.w + 1;
  const layerH = r.grid.h + 1;
  r.rect(0, 0, layerW, layerH, BACKDROP);

  const tx0 = Math.max(0, Math.floor(camX / TILE_PX));
  const ty0 = Math.max(0, Math.floor(camY / TILE_PX));
  const tx1 = Math.min(level.w - 1, Math.floor((camX + layerW - 1) / TILE_PX));
  const ty1 = Math.min(level.h - 1, Math.floor((camY + layerH - 1) / TILE_PX));
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const t = level.tiles[ty * level.w + tx];
      if (t === T.Empty) continue;
      const x = tx * TILE_PX - camX;
      const y = ty * TILE_PX - camY;
      if (t === T.Solid) {
        r.rect(x, y, TILE_PX, TILE_PX, SOLID);
        continue;
      }
      if (t === T.Ladder) {
        // Two rungs per tile, 8 px apart, also across tile borders.
        r.rect(x + 3, y + 4, 10, 2, RUNG);
        r.rect(x + 3, y + 12, 10, 2, RUNG);
      }
      if (isOneWayTile(level, tx, ty)) r.rect(x, y, TILE_PX, ONE_WAY_H, ONE_WAY);
    }
  }

  for (const p of world.pickups) {
    if (p.taken) continue;
    const size = toPx(PICKUP_SIZE_SUB);
    r.rect(toPx(p.x) - camX, toPx(p.y) - camY, size, size, p.kind === 'chicken' ? CHICKEN : PICKUP);
  }

  for (const p of world.projectiles) {
    const pb = p.body;
    const sx = toPx(pb.x);
    const sy = toPx(pb.y);
    r.rect(sx - camX, sy - camY, toPx(pb.x + pb.w) - sx, toPx(pb.y + pb.h) - sy, projectileColour(p.kind, p.state));
  }

  for (const e of world.enemies) {
    const eb = e.body;
    const ex = toPx(eb.x);
    const ey = toPx(eb.y);
    const ew = toPx(eb.x + eb.w) - ex;
    const eh = toPx(eb.y + eb.h) - ey;
    // A rising Hollow shows half its height, standing on the same feet.
    const drawH = e.state === 'rise' ? eh >> 1 : eh;
    r.rect(ex - camX, ey + eh - drawH - camY, ew, drawH, e.flash > 0 ? FLASH : enemyColour(e.kind, e.state));
  }

  // The body's height already shrinks while crouching.
  const hero = world.hero;
  const b = hero.body;
  const x0 = toPx(b.x);
  const y0 = toPx(b.y);
  r.rect(
    x0 - camX,
    y0 - camY,
    toPx(b.x + b.w) - x0,
    toPx(b.y + b.h) - y0,
    hero.armour ? HERO_ARMOUR : HERO_BARE,
  );
}

function enemyColour(kind: string, state: string): number {
  if (kind === 'bellbat') return BELLBAT;
  if (kind === 'fiend') return state === 'windup' ? FIEND_WINDUP : FIEND;
  if (kind === 'censer') return state === 'closed' ? CENSER_CLOSED : CENSER_OPEN;
  return HOLLOW;
}

function projectileColour(kind: string, state: string): number {
  if (kind === 'ember') return EMBER;
  if (kind === 'knives') return KNIFE;
  if (kind === 'sickle') return SICKLE;
  if (kind === 'flask') return state === 'burn' ? FIRE : FLASK;
  return SPEAR;
}
