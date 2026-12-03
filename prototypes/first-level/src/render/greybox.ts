import { weakSpot } from '../sim/boss';
import { px, toPx } from '../sim/fixed';
import { T } from '../sim/level';
import { isOneWayTile, TILE, type Rect } from '../sim/physics';
import { PICKUP_SIZE } from '../sim/tuning';
import type { World } from '../sim/world';
import type { Renderer } from './gl';
import { entityShift, heroShift, type DrawState } from './snapshot';
import { scaledView } from './view';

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
const SHOCKWAVE = 0xd8c8a0ff;
const SHARD = 0xb08a50ff;
const BOSS = 0x4a2f3aff;
const BOSS_WEAK = 0xff6a3aff;
const PICKUP = 0xf0d060ff;
const CHICKEN = 0xf0e040ff;
const CHAIN = 0x9aa4b8ff;
/** The props that are not solid tiles, as small boxes (the solid ones show as tiles of the map). */
const PROP_BOX: Readonly<Record<string, number>> = {
  rope: 0xb08a50ff,
  spikes: 0xc0c8d8ff,
  lever: 0x8a90a8ff,
  bell: 0xd0a040ff,
  rock: 0x7a7a8aff,
  chest: 0xc08a30ff,
  chandelier: 0xf0d870ff,
};

const PICKUP_SIZE_SUB = px(PICKUP_SIZE);

/** Height of the one-way surface strip, in world pixels. */
const ONE_WAY_H = 3;

/**
 * Draws the world as flat boxes into the pixel layer, between `beginPixels` and `endPixels`.
 * `camX`, `camY` are whole layer pixels (world pixels times `r.density`): the layer pixel at the
 * world's view top left. Everything else is in world pixels and drawn `density` times larger.
 * One-way surfaces include the top tile of each ladder, as in the physics. Tiles come from the
 * world's own copy, so closed arena gates show as solid. `parts` leaves the hero box and the boxes
 * of pickups, boss, projectiles and enemies out when the sprite path draws them; `backdrop: false`
 * leaves the flat backdrop out when a sky is drawn first. With `ds` the boxes of the hero and of
 * everything with an id are drawn where it has them (between two ticks).
 */
export function drawGreybox(
  layerRenderer: Renderer,
  world: World,
  layerCamX: number,
  layerCamY: number,
  parts: { hero?: boolean; entities?: boolean; backdrop?: boolean } = {},
  ds?: DrawState,
): void {
  const { hero: withHero = true, entities: withEntities = true, backdrop = true } = parts;
  const r = scaledView(layerRenderer);
  // The camera in world pixels, a multiple of 1 / density.
  const camX = layerCamX / layerRenderer.density;
  const camY = layerCamY / layerRenderer.density;
  const map = world.map;
  // The layer is one pixel larger than the grid in each direction.
  const layerW = r.grid.w + 1;
  const layerH = r.grid.h + 1;
  if (backdrop) r.rect(0, 0, layerW, layerH, BACKDROP);

  const tx0 = Math.max(0, Math.floor(camX / TILE_PX));
  const ty0 = Math.max(0, Math.floor(camY / TILE_PX));
  const tx1 = Math.min(map.w - 1, Math.floor((camX + layerW - 1) / TILE_PX));
  const ty1 = Math.min(map.h - 1, Math.floor((camY + layerH - 1) / TILE_PX));
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const t = map.tiles[ty * map.w + tx];
      if (t === T.Empty) continue;
      const x = tx * TILE_PX - camX;
      const y = ty * TILE_PX - camY;
      if (t === T.Solid) {
        r.rect(x, y, TILE_PX, TILE_PX, SOLID);
        continue;
      }
      if (t === T.Chain) {
        // A thin link strand, lighter than the rungs of a ladder.
        r.rect(x + 7, y, 2, TILE_PX, CHAIN);
      }
      if (t === T.Ladder) {
        // Two rungs per tile, 8 px apart, also across tile borders.
        r.rect(x + 3, y + 4, 10, 2, RUNG);
        r.rect(x + 3, y + 12, 10, 2, RUNG);
      }
      if (isOneWayTile(map, tx, ty)) r.rect(x, y, TILE_PX, ONE_WAY_H, ONE_WAY);
    }
  }

  for (const p of world.props) {
    const colour = PROP_BOX[p.kind];
    if (colour === undefined || p.state === 'gone') continue;
    // A chest taken is dimmed, spikes at rest are low.
    const low = (p.kind === 'spikes' && p.state !== 'armed') || (p.kind === 'chest' && p.state === 'open');
    const h = low ? TILE_PX >> 2 : TILE_PX - 4;
    r.rect(p.tx * TILE_PX - camX + 2, (p.ty + p.h) * TILE_PX - camY - h - (low ? 0 : 2), p.w * TILE_PX - 4, h, colour);
  }

  if (!withEntities) {
    if (withHero) drawHeroBox(r, world, camX, camY, ds);
    return;
  }

  for (const p of world.pickups) {
    if (p.taken || p.hidden) continue;
    const size = toPx(PICKUP_SIZE_SUB);
    const { dx, dy } = entityShift(ds, p.id, p.x, p.y);
    r.rect(toPx(p.x) + dx - camX, toPx(p.y) + dy - camY, size, size, p.kind === 'chicken' ? CHICKEN : PICKUP);
  }

  const boss = world.boss;
  if (boss !== null && boss.state !== 'dead') {
    const { dx, dy } = entityShift(ds, boss.id, boss.body.x, boss.body.y);
    drawRect(r, boss.body, camX - dx, camY - dy, BOSS);
    drawRect(r, weakSpot(boss), camX - dx, camY - dy, boss.flash > 0 ? FLASH : BOSS_WEAK);
  }

  for (const p of world.projectiles) {
    const pb = p.body;
    const { dx, dy } = entityShift(ds, p.id, pb.x, pb.y);
    const sx = toPx(pb.x);
    const sy = toPx(pb.y);
    r.rect(sx + dx - camX, sy + dy - camY, toPx(pb.x + pb.w) - sx, toPx(pb.y + pb.h) - sy, projectileColour(p.kind, p.state));
  }

  for (const e of world.enemies) {
    const eb = e.body;
    const { dx, dy } = entityShift(ds, e.id, eb.x, eb.y);
    const ex = toPx(eb.x);
    const ey = toPx(eb.y);
    const ew = toPx(eb.x + eb.w) - ex;
    const eh = toPx(eb.y + eb.h) - ey;
    // A rising Hollow shows half its height, standing on the same feet.
    const drawH = e.state === 'rise' ? eh >> 1 : eh;
    r.rect(ex + dx - camX, ey + dy + eh - drawH - camY, ew, drawH, e.flash > 0 ? FLASH : enemyColour(e.kind, e.state));
  }

  if (withHero) drawHeroBox(r, world, camX, camY, ds);
}

function drawHeroBox(r: Renderer, world: World, camX: number, camY: number, ds: DrawState | undefined): void {
  // The body's height already shrinks while crouching.
  const hero = world.hero;
  const b = hero.body;
  const { dx, dy } = heroShift(ds, b.x, b.y);
  const x0 = toPx(b.x);
  const y0 = toPx(b.y);
  r.rect(
    x0 + dx - camX,
    y0 + dy - camY,
    toPx(b.x + b.w) - x0,
    toPx(b.y + b.h) - y0,
    hero.armour > 0 ? HERO_ARMOUR : HERO_BARE,
  );
}

/** A rectangle in sub-units, snapped to world pixels like the other boxes. */
function drawRect(r: Renderer, rect: Rect, camX: number, camY: number, rgba: number): void {
  const x = toPx(rect.x);
  const y = toPx(rect.y);
  r.rect(x - camX, y - camY, toPx(rect.x + rect.w) - x, toPx(rect.y + rect.h) - y, rgba);
}

function enemyColour(kind: string, state: string): number {
  if (kind === 'bellbat') return BELLBAT;
  if (kind === 'mimic') return CENSER_CLOSED;
  if (kind === 'guardian') return FIEND;
  if (kind === 'thief') return BELLBAT;
  if (kind === 'fiend') return state === 'windup' ? FIEND_WINDUP : FIEND;
  if (kind === 'censer') return state === 'closed' ? CENSER_CLOSED : CENSER_OPEN;
  return HOLLOW;
}

function projectileColour(kind: string, state: string): number {
  if (kind === 'ember') return EMBER;
  if (kind === 'shockwave') return SHOCKWAVE;
  if (kind === 'shard') return SHARD;
  if (kind === 'knives') return KNIFE;
  if (kind === 'sickle') return SICKLE;
  if (kind === 'lure') return CHICKEN;
  if (kind === 'flask') return state === 'burn' ? FIRE : FLASK;
  return SPEAR;
}
