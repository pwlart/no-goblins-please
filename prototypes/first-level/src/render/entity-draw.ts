import { animFrame, frameRect } from './sprites';
import type { Assets } from './assets';
import {
  BOSS_LEAD_FRAMES,
  DEATH_ANIMATION,
  enemyAnimation,
  goblinDragAt,
  type Corpse,
  type EntityAnimState,
  type GoblinDrag,
} from './entity-anim';
import {
  drawFallbackFrame,
  FALLBACK_SETS,
  fallbackFrameIndex,
  PROJECTILE_FALLBACK,
  PROP_FALLBACK,
  type FallbackSet,
} from './fallback-sprites';
import type { Renderer } from './gl';
import { entityShift, type DrawState } from './snapshot';
import { scaledView } from './view';
import { px, toPx } from '../sim/fixed';
import { TILE } from '../sim/physics';
import type { Enemy } from '../sim/enemies';
import type { Pickup } from '../sim/damage';
import type { Projectile } from '../sim/projectiles';
import { GOLDEN_STUCK_TICKS, PICKUP_SIZE, SPEAR_STUCK_TICKS } from '../sim/tuning';
import type { World } from '../sim/world';

/**
 * Sprites for enemies, the boss, pickups and projectiles. Positions are world pixels; `camX`,
 * `camY` are whole layer pixels (the world camera times `r.density`). A sheet is drawn in layer
 * pixels like the hero (an x1-only sheet is enlarged at density 2); the code-drawn fallbacks go
 * through `scaledView`, so both look the same at either density. With a `DrawState` (the `ds` of the
 * draw functions) bodies are drawn where it has them, between two ticks, instead of at the world's tick.
 */

const PICKUP_HALF = px(PICKUP_SIZE >> 1);
const PICKUP_BOX = px(PICKUP_SIZE);

/** Top left of a sheet cell in layer pixels when its anchor stands at world pixel (`ax`, `ay`). */
export function cellOrigin(
  anchor: [number, number],
  cell: [number, number],
  ax: number,
  ay: number,
  facing: 1 | -1,
  density: number,
  scale: number,
): { x: number; y: number } {
  const anchorX = (facing === 1 ? anchor[0] : cell[0] - anchor[0]) * scale;
  return { x: ax * density - anchorX, y: ay * density - anchor[1] * scale };
}

/** What an animation draw needs to know. */
interface Pose {
  sheet: string;
  anim: string;
  /** Ticks since the animation started (may be ahead of it, see `BOSS_LEAD_FRAMES`). */
  elapsed: number;
  /** Bottom centre of the figure, world pixels. */
  ax: number;
  ay: number;
  facing: 1 | -1;
  flash: boolean;
  /** A character (hero, enemy, boss): its light is capped and cooled. Pickups are not. */
  actor: boolean;
}

/** Draws a sheet frame, or the code-drawn fallback when the sheet or the animation is missing. */
function drawPose(r: Renderer, assets: Assets, p: Pose, camX: number, camY: number): void {
  const sheet = assets.sheets[p.sheet];
  const meta = sheet?.meta;
  const def = meta?.animations[p.anim];
  if (sheet?.tex && meta && def) {
    const scale = sheet.scale ?? 1;
    const { x, y } = cellOrigin(meta.anchor, meta.cell, p.ax, p.ay, p.facing, r.density, scale);
    const { sx, sy } = frameRect(meta, animFrame(def, Math.max(0, p.elapsed)));
    r.sprite(sheet.tex, sx, sy, meta.cell[0], meta.cell[1], x - camX, y - camY, p.facing === -1, 0xffffffff, p.flash, scale, p.actor);
    return;
  }
  const set = FALLBACK_SETS[p.sheet];
  const anim = set?.anims[p.anim];
  if (!set || !anim) return;
  const frame = anim.frames[fallbackFrameIndex(anim, p.elapsed)];
  const w = frame[0].length;
  const cx = w >> 1;
  const x0 = p.ax - (p.facing === 1 ? cx : w - cx) - camX / r.density;
  drawFallbackFrame(scaledView(r), frame, set.palette, p.facing === -1, x0, p.ay - frame.length - camY / r.density, p.flash, p.actor);
}

/** Ticks of an animation the key moment ahead: whole frames converted to ticks. */
function leadTicks(assets: Assets, sheet: string, anim: string): number {
  const def = assets.sheets[sheet]?.meta?.animations[anim];
  const fallback = FALLBACK_SETS[sheet]?.anims[anim];
  const frames = def?.spawnFrame ?? BOSS_LEAD_FRAMES[anim] ?? 0;
  const fps = def?.fps ?? fallback?.fps ?? 1;
  return Math.ceil((frames * 60) / fps);
}

/** Hollows, Bellbats, Censers and Spire Fiends, by their state. A hit flash tints them white. */
export function drawEnemies(
  r: Renderer,
  world: World,
  assets: Assets,
  st: EntityAnimState,
  camX: number,
  camY: number,
  ds?: DrawState,
): void {
  for (const e of world.enemies) drawEnemy(r, world, assets, st, e, camX, camY, ds);
}

function drawEnemy(
  r: Renderer,
  world: World,
  assets: Assets,
  st: EntityAnimState,
  e: Enemy,
  camX: number,
  camY: number,
  ds: DrawState | undefined,
): void {
  const { dx, dy } = entityShift(ds, e.id, e.body.x, e.body.y);
  const tracked = st.enemies.get(e.id);
  const anim = enemyAnimation(e.kind, e.state);
  // An enemy the renderer has not seen yet (drawn before the first update) starts now.
  const start = tracked !== undefined && tracked.anim === anim ? tracked.start : world.tick;
  drawPose(
    r,
    assets,
    {
      sheet: e.kind,
      anim,
      elapsed: world.tick - start,
      ax: toPx(e.body.x + (e.body.w >> 1)) + dx,
      ay: toPx(e.body.y + e.body.h) + dy,
      facing: e.dir,
      flash: e.flash > 0,
      actor: true,
    },
    camX,
    camY,
  );
}

/** The death animations of enemies that were killed, at their last position. */
export function drawCorpses(r: Renderer, world: World, assets: Assets, st: EntityAnimState, camX: number, camY: number): void {
  const left = camX / r.density;
  for (const c of st.corpses) {
    // The goblin of a dead Hollow comes in from the nearer edge of the view and takes the corpse out of it.
    // The edge is taken once, at the first frame of the corpse: a camera that moves meanwhile must not move the goblin's start or flip its side.
    c.edgeX ??= toPx(c.x) - left < r.view.w / 2 ? left : left + r.view.w;
    const drag = goblinDragAt(c, world.tick - c.start, c.edgeX);
    drawCorpse(r, world, assets, c, camX, camY, drag?.corpseX);
    if (drag) drawGoblin(r, drag, toPx(c.y), camX, camY);
  }
}

function drawCorpse(r: Renderer, world: World, assets: Assets, c: Corpse, camX: number, camY: number, atX?: number): void {
  drawPose(
    r,
    assets,
    { sheet: c.kind, anim: DEATH_ANIMATION, elapsed: world.tick - c.start, ax: atX ?? toPx(c.x), ay: toPx(c.y), facing: c.dir, flash: false, actor: true },
    camX,
    camY,
  );
}

const GOBLIN_SKIN = 0x8cc04cff;
const GOBLIN_DARK = 0x3c5424ff;
const GOBLIN_RAG = 0x6a4a30ff;
const GOBLIN_EYE = 0xf0d060ff;

/**
 * The goblin: a hunched green figure about 10 px tall with long ears and a ragged tunic, code-drawn (a walking pair of frames,
 * and a leaning pair when it pulls). `g.x` is its bottom centre in world px, `footY` its feet.
 */
function drawGoblin(r: Renderer, g: GoblinDrag, footY: number, camX: number, camY: number): void {
  const v = scaledView(r);
  const ox = camX / r.density;
  const oy = camY / r.density;
  const flip = g.dir === -1;
  const f = (x: number, y: number, w: number, h: number, rgba: number): void => {
    // x counts from the figure's middle towards the way it faces.
    const px0 = flip ? -x - w + 1 : x;
    v.rect(Math.round(g.x + px0 - ox), Math.round(footY + y - oy), w, h, rgba);
  };
  const pulling = g.frame >= 2;
  const step = g.frame & 1;
  const lean = pulling ? 2 : 0;
  // Legs.
  f(-2 + (step ? 1 : 0), -3, 2, 3, GOBLIN_DARK);
  f(1 - (step ? 1 : 0), -3, 2, 3, GOBLIN_DARK);
  // Body and tunic, hunched forwards.
  f(-3 + lean, -8, 6, 5, GOBLIN_RAG);
  f(-4 + lean, -7, 2, 3, GOBLIN_RAG);
  // Head, ear and eye.
  f(0 + lean, -11, 5, 4, GOBLIN_SKIN);
  f(-3 + lean, -12, 3, 3, GOBLIN_SKIN);
  f(-4 + lean, -13, 1, 2, GOBLIN_SKIN);
  f(3 + lean, -10, 1, 1, GOBLIN_EYE);
  // The arm that reaches back for the corpse when it pulls, forwards otherwise.
  f(pulling ? -6 : 3 + lean, -6, 3, 1, GOBLIN_SKIN);
}

/** The Bell Warden: anchor on the bottom centre of its body, turned towards the hero. Nothing once dead. */
export function drawBoss(
  r: Renderer,
  world: World,
  assets: Assets,
  st: EntityAnimState,
  camX: number,
  camY: number,
  ds?: DrawState,
): void {
  const b = world.boss;
  if (b === null || st.boss.anim === null) return;
  const { dx, dy } = entityShift(ds, b.id, b.body.x, b.body.y);
  const lead = leadTicks(assets, 'warden', st.boss.anim);
  drawPose(
    r,
    assets,
    {
      sheet: 'warden',
      anim: st.boss.anim,
      elapsed: world.tick - st.boss.start + lead,
      ax: toPx(b.body.x + (b.body.w >> 1)) + dx,
      ay: toPx(b.body.y + b.body.h) + dy,
      facing: st.boss.facing,
      flash: b.flash > 0,
      actor: true,
    },
    camX,
    camY,
  );
}

/** Pickups from the items sheet, bobbing by one pixel; the chicken too. */
export function drawPickups(r: Renderer, world: World, assets: Assets, camX: number, camY: number, ds?: DrawState): void {
  for (let i = 0; i < world.pickups.length; i++) {
    const p = world.pickups[i];
    if (p.taken || p.hidden) continue;
    drawPickup(r, world, assets, p, i, camX, camY, ds);
  }
}

/** 0 or 1 pixel up, slowly, each pickup out of step with its neighbour. */
export function pickupBob(tick: number, index: number): number {
  return ((tick + index * 21) >> 5) & 1;
}

function drawPickup(
  r: Renderer,
  world: World,
  assets: Assets,
  p: Pickup,
  index: number,
  camX: number,
  camY: number,
  ds: DrawState | undefined,
): void {
  const { dx, dy } = entityShift(ds, p.id, p.x, p.y);
  drawPose(
    r,
    assets,
    {
      sheet: 'items',
      anim: p.kind,
      elapsed: 0,
      ax: toPx(p.x + PICKUP_HALF) + dx,
      ay: toPx(p.y + PICKUP_BOX) - pickupBob(world.tick, index) + dy,
      facing: 1,
      flash: false,
      actor: false,
    },
    camX,
    camY,
  );
}

/** Frames of a projectile are as large as its body; the animation runs on the world tick. */
export function drawProjectiles(r: Renderer, world: World, camX: number, camY: number, ds?: DrawState): void {
  const v = scaledView(r);
  const cx = camX / r.density;
  const cy = camY / r.density;
  for (const p of world.projectiles) drawProjectile(v, p, world.tick, cx, cy, ds);
}

/** The animation of a projectile in its state: a flask on the ground burns, everything else flies. */
export function projectileAnimation(kind: string, state: string): string {
  if (kind === 'lure') return state === 'rest' ? 'rest' : 'fly';
  if (kind === 'flask' && state === 'burn') return 'burn';
  return (kind === 'spear' || kind === 'golden') && state === 'stuck' ? 'stuck' : 'fly';
}

/** Ticks a stuck spear quivers after it hit the wall, shaking by a pixel every 2 ticks. */
export const QUIVER_TICKS = 8;

/** Vertical shift (0 or 1 px) of a spear `sinceStuck` ticks after it stuck: it quivers, then rests. */
export function spearQuiver(sinceStuck: number): number {
  return sinceStuck < QUIVER_TICKS ? (sinceStuck >> 1) & 1 : 0;
}

/** The letters of the fire art from cool to hot; where copies of the flames overlap, the hotter letter wins. */
const FIRE_HEAT = '.ofy';

/** The frame without its blank columns left and right. */
function trimColumns(frame: string[]): string[] {
  let first = frame[0].length;
  let last = -1;
  for (const line of frame) {
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '.') continue;
      first = Math.min(first, i);
      last = Math.max(last, i);
    }
  }
  return frame.map((line) => line.slice(first, last + 1));
}

/** Lays `frame` into `out` with its left edge at column `x0` (columns outside are cut); the hotter letter wins. */
function stampFlames(out: string[][], frame: string[], x0: number): void {
  for (let j = 0; j < frame.length; j++) {
    for (let i = 0; i < frame[j].length; i++) {
      const x = x0 + i;
      const ch = frame[j][i];
      if (x >= 0 && x < out[j].length && FIRE_HEAT.indexOf(ch) > FIRE_HEAT.indexOf(out[j][x])) out[j][x] = ch;
    }
  }
}

/** Burn frames by animation frame and width; a fire is 24 to 48 px wide, so this stays small. */
const burnFrames = new Map<string, string[]>();

/**
 * Frame `index` of the burning fire's animation, `width` px wide: the flames of the art without their
 * blank margins, three times, merged so that inner outlines vanish. One copy stands at each edge (the right
 * one mirrored), the third in the middle shows the other frame, so it flickers out of step. As the fire
 * spreads, the outer copies move out with its edges; the flames always cover the whole width.
 */
export function burnFrame(index: number, width: number): string[] {
  const key = `${index}:${width}`;
  const cached = burnFrames.get(key);
  if (cached) return cached;
  const frames = PROJECTILE_FALLBACK.flask.anims.burn.frames;
  const edge = trimColumns(frames[index]);
  const middle = trimColumns(frames[(index + 1) % frames.length]);
  const out = edge.map(() => new Array<string>(width).fill('.'));
  stampFlames(out, edge, 0);
  stampFlames(out, edge.map((line) => [...line].reverse().join('')), width - edge[0].length);
  stampFlames(out, middle, (width - middle[0].length) >> 1);
  const frame = out.map((row) => row.join(''));
  burnFrames.set(key, frame);
  return frame;
}

function drawProjectile(v: Renderer, p: Projectile, tick: number, camX: number, camY: number, ds: DrawState | undefined): void {
  const { dx, dy } = entityShift(ds, p.id, p.body.x, p.body.y);
  const set: FallbackSet | undefined = PROJECTILE_FALLBACK[p.kind];
  const anim = set?.anims[projectileAnimation(p.kind, p.state)];
  if (!set || !anim) return;
  const index = fallbackFrameIndex(anim, tick);
  // Burning fire is as wide as its body, which grows while the fire spreads.
  const frame = p.state === 'burn' ? burnFrame(index, toPx(p.body.x + p.body.w) - toPx(p.body.x)) : anim.frames[index];
  const x = toPx(p.body.x) + ((toPx(p.body.x + p.body.w) - toPx(p.body.x) - frame[0].length) >> 1);
  const y = toPx(p.body.y) + ((toPx(p.body.y + p.body.h) - toPx(p.body.y) - frame.length) >> 1);
  const stuckTicks = p.kind === 'golden' ? GOLDEN_STUCK_TICKS : SPEAR_STUCK_TICKS;
  const quiver = (p.kind === 'spear' || p.kind === 'golden') && p.state === 'stuck' ? spearQuiver(stuckTicks - p.timer) : 0;
  drawFallbackFrame(v, frame, set.palette, p.dir === -1, x + dx - camX, y + dy - camY + quiver);
}

/**
 * The props that are sprites, not tiles: chests (shut, or open once taken) standing on the bottom of their
 * tile, and the chandelier while it hangs (once it falls, the projectile of the same art takes over).
 * `camX`, `camY` are layer pixels, as for the other draw functions.
 */
export function drawPropSprites(r: Renderer, world: World, camX: number, camY: number): void {
  const v = scaledView(r);
  const cx = camX / r.density;
  const cy = camY / r.density;
  const tile = toPx(TILE);
  for (const p of world.props) {
    if (p.kind === 'chest') {
      const anim = PROP_FALLBACK.chest.anims[p.state === 'open' ? 'open' : 'closed'];
      const frame = anim.frames[0];
      const x = p.tx * tile + ((p.w * tile - frame[0].length) >> 1) - cx;
      const y = (p.ty + p.h) * tile - frame.length - cy;
      drawFallbackFrame(v, frame, PROP_FALLBACK.chest.palette, false, x, y);
    } else if (p.kind === 'chandelier' && p.state !== 'gone') {
      const set = PROJECTILE_FALLBACK.chandelier;
      const frame = set.anims.fly.frames[0];
      const x = p.tx * tile + ((p.w * tile - frame[0].length) >> 1) - cx;
      const y = p.ty * tile + ((p.h * tile - frame.length) >> 1) - cy;
      drawFallbackFrame(v, frame, set.palette, false, x, y);
    }
  }
}
