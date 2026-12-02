import { takeRelic } from './damage';
import { emit } from './events';
import { px } from './fixed';
import { parseChests, parseLinks, T, tileAt, zoneAt, type ChestContent } from './level';
import { overlaps, TILE, type Rect } from './physics';
import type { Projectile } from './projectiles';
import { ARMOUR_FULL_SCORE, ARMOUR_MAX, BREAK_CROUCH_TICKS, CRUMBLE_TICKS, HOLLOW_MAX_TOTAL } from './tuning';
import { takeWeapon } from './weapons';
import type { World } from './world';

/**
 * Stateful level objects (see the letter table at the top of `level.ts`). A prop owns a group of tiles and
 * writes them into the world's tile copy (`World.map`), the way the arena gates do; the level itself never
 * changes. The order is the order of the letter table and only grows at the end (it feeds the hash and the
 * stored replays).
 */
export const PROP_KINDS = [
  'hiddenLadder',
  'breaking',
  'crumbling',
  'cracked',
  'barricade',
  'door',
  'gate',
  'lever',
  'spikes',
  'slab',
  'shooter',
  'barrel',
  'rock',
  'switch',
  'niche',
  'rope',
  'chandelier',
  'bell',
  'chest',
] as const;
export type PropKind = (typeof PROP_KINDS)[number];

/** What a prop is doing; each kind uses the ones it needs. Only grows at the end. */
export const PROP_STATES = ['idle', 'armed', 'triggered', 'open', 'gone'] as const;
export type PropState = (typeof PROP_STATES)[number];

/**
 * The props a respawn leaves as the hero left them: what he has discovered or opened stays so. All
 * other props go back to the state of the checkpoint (see `RespawnState.props`).
 */
export const KEPT_PROPS: ReadonlySet<PropKind> = new Set<PropKind>([
  'cracked',
  'barricade',
  'door',
  'gate',
  'lever',
  'switch',
  'niche',
  'bell',
  'chest',
  'hiddenLadder',
  'barrel',
]);

/** Kinds whose tiles are solid until the prop is open or gone. */
const SOLID_KINDS: ReadonlySet<PropKind> = new Set<PropKind>([
  'breaking',
  'crumbling',
  'cracked',
  'barricade',
  'door',
  'gate',
  'slab',
  'shooter',
  'barrel',
  'switch',
  'niche',
]);

/** Kinds a thrown weapon acts on: the weapon is spent on them and never sticks. */
const HIT_KINDS: ReadonlySet<PropKind> = new Set<PropKind>(['cracked', 'switch', 'niche', 'bell']);

export interface Prop {
  /** Index into `Level.props`, the group this prop was made from. */
  id: number;
  kind: PropKind;
  /** Bounding box in tiles. */
  tx: number;
  ty: number;
  w: number;
  h: number;
  /** Tile indices (`ty * map.w + tx`) the prop owns. */
  tiles: number[];
  state: PropState;
  /** Ticks left of whatever the current state counts down. */
  timer: number;
  hp: number;
  /** Index into `World.props` of the prop this one opens or fires, or -1. */
  link: number;
  /** The hero has seen it (a slab shows itself after the first time); kept through a respawn. */
  seen: boolean;
}

/** The tile code a prop writes for its current state. */
export function propTileCode(p: Prop): number {
  if (p.kind === 'hiddenLadder') return p.state === 'open' ? T.Ladder : T.Empty;
  if (SOLID_KINDS.has(p.kind)) return p.state === 'open' || p.state === 'gone' ? T.Empty : T.Solid;
  return T.Empty;
}

/** Makes a prop of every prop group of the level, writes their tiles into the world's map and resolves the links. */
export function createProps(w: World): Prop[] {
  const props: Prop[] = w.level.props.map((g, id) => ({
    id,
    kind: g.kind as PropKind,
    tx: g.tx,
    ty: g.ty,
    w: g.w,
    h: g.h,
    tiles: g.tiles.slice(),
    state: 'idle',
    timer: 0,
    hp: 0,
    link: -1,
    seen: false,
  }));
  const owner = new Map<number, number>();
  props.forEach((p, i) => p.tiles.forEach((t) => owner.set(t, i)));
  for (const [sx, sy, tx, ty] of parseLinks(w.level)) {
    const from = owner.get(sy * w.level.w + sx);
    const to = owner.get(ty * w.level.w + tx);
    if (from === undefined || to === undefined) {
      throw new Error(`Bad "links" header entry "${sx},${sy}>${tx},${ty}": no prop at the ${from === undefined ? 'source' : 'target'} tile`);
    }
    if (props[from].link !== -1) throw new Error(`Bad "links" header entry "${sx},${sy}>${tx},${ty}": the source prop has a link already`);
    props[from].link = to;
  }
  for (const p of props) writeTiles(w, p, propTileCode(p));
  return props;
}

function writeTiles(w: World, p: Prop, code: number): void {
  for (const i of p.tiles) w.map.tiles[i] = code;
}

/**
 * Writes `code` into every tile of the prop (in the world's map). A stuck spear whose tip lies in a tile
 * of the prop that is no longer solid is removed, so no spear hangs in the air.
 */
export function setPropTiles(w: World, p: Prop, code: number): void {
  writeTiles(w, p, code);
  if (code === T.Solid) return;
  w.projectiles = w.projectiles.filter((q) => !(q.kind === 'spear' && q.state === 'stuck' && tipInOpenTile(w, p, q)));
}

function tipInOpenTile(w: World, p: Prop, q: Projectile): boolean {
  const b = q.body;
  const tx = Math.floor((q.dir === 1 ? b.x + b.w - 1 : b.x) / TILE);
  const ty = Math.floor((b.y + (b.h >> 1)) / TILE);
  return p.tiles.includes(ty * w.map.w + tx) && tileAt(w.map, tx, ty) !== T.Solid;
}

/** Opens a prop: state `open` and the tiles of that state. What opening means per kind comes with the kinds. */
export function openProp(w: World, p: Prop): void {
  p.state = 'open';
  setPropTiles(w, p, propTileCode(p));
}

/**
 * The content of every chest, by prop id. Reads the `chests` header when the world is made, so a malformed
 * header fails there; a chest without content, or content without a chest, fails too.
 */
export function createChests(w: World): Map<number, ChestContent> {
  const byTile = parseChests(w.level);
  const chests = new Map<number, ChestContent>();
  const used = new Set<string>();
  for (const p of w.props) {
    if (p.kind !== 'chest') continue;
    const key = p.tiles.map((i) => `${i % w.map.w},${(i - (i % w.map.w)) / w.map.w}`).find((k) => byTile.has(k));
    if (key === undefined) throw new Error(`Chest at ${p.tx},${p.ty} has no entry in the "chests" header`);
    used.add(key);
    chests.set(p.id, byTile.get(key) as ChestContent);
  }
  for (const key of byTile.keys()) {
    if (!used.has(key)) throw new Error(`Bad "chests" header entry "${key}": no chest at that tile`);
  }
  return chests;
}

/** Runs once per tick, after the hero and the triggers. The behaviour of each kind arrives with the kind. */
export function updateProps(w: World): void {
  const body = w.hero.body;
  const reach: Rect = { x: body.x - px(1), y: body.y, w: body.w + px(2), h: body.h };
  for (const p of w.props) {
    if (p.kind === 'breaking') updateBreaking(w, p);
    else if (p.kind === 'crumbling') updateCrumbling(w, p);
    else if (p.kind === 'hiddenLadder') updateHiddenLadder(w, p);
    else if (p.kind === 'chest' && p.state === 'idle') {
      if (p.tiles.some((i) => overlaps(body, tileRect(w, i)))) openChest(w, p);
    } else if (p.kind === 'door' && p.state === 'idle' && w.key) {
      // The door is solid, so the hero touches it from the side or below; one sub-pixel of reach each way.
      if (p.tiles.some((i) => overlaps(reach, tileRect(w, i)))) {
        w.key = false;
        openProp(w, p);
        emit(w, 'doorOpen', p.tx * TILE, p.ty * TILE, p.id);
      }
    }
  }
}

/** The hero is on the ground and the tile under the centre column of his body belongs to the prop. */
function heroOn(w: World, p: Prop): boolean {
  const b = w.hero.body;
  if (!b.onGround) return false;
  const tx = Math.floor((b.x + (b.w >> 1)) / TILE);
  const ty = Math.floor((b.y + b.h) / TILE);
  return p.tiles.includes(ty * w.map.w + tx);
}

/** A breaking floor gives way only under a hero who crouches on it for BREAK_CROUCH_TICKS ticks in a row. */
function updateBreaking(w: World, p: Prop): void {
  if (p.state === 'gone') return;
  p.timer = w.hero.state === 'crouch' && heroOn(w, p) ? p.timer + 1 : 0;
  if (p.timer < BREAK_CROUCH_TICKS) return;
  p.state = 'gone';
  p.timer = 0;
  setPropTiles(w, p, propTileCode(p));
  emit(w, 'floorBreak', p.tx * TILE, p.ty * TILE, p.id);
}

/** A crumbling ledge falls CRUMBLE_TICKS ticks after the hero first stands on it, whether he stays or not. */
function updateCrumbling(w: World, p: Prop): void {
  if (p.state === 'idle' && heroOn(w, p)) {
    p.state = 'triggered';
    p.timer = CRUMBLE_TICKS;
    return;
  }
  if (p.state !== 'triggered') return;
  if (--p.timer > 0) return;
  p.state = 'gone';
  setPropTiles(w, p, propTileCode(p));
  emit(w, 'crumble', p.tx * TILE, p.ty * TILE, p.id);
}

/**
 * The hidden ladder appears once every Hollow spawner of its zone is spent (all its Hollows spawned) and
 * their Hollows are dead. A level with no spawner in the zone never reveals it.
 */
function updateHiddenLadder(w: World, p: Prop): void {
  if (p.state !== 'idle') return;
  // The ladder's own zone is meant: the Hollows that guard it are the ones in its zone.
  const zone = zoneAt(w.level, p.tx);
  let found = false;
  for (const s of w.spawners) {
    if (s.kind !== 'hollow' || zoneAt(w.level, s.tx) !== zone) continue;
    if (s.spawned < HOLLOW_MAX_TOTAL || s.alive !== 0) return;
    found = true;
  }
  if (!found) return;
  openProp(w, p);
  emit(w, 'ladderReveal', p.tx * TILE, p.ty * TILE, p.id);
}

/** A chest opens once and pays out its content (the same as the matching pickup would). */
function openChest(w: World, p: Prop): void {
  const content = w.chests.get(p.id) as ChestContent;
  openProp(w, p);
  if (content.kind === 'points') w.score += content.points;
  else if (content.kind === 'armour') {
    if (w.hero.armour < ARMOUR_MAX) w.hero.armour++;
    else w.score += ARMOUR_FULL_SCORE;
  } else if (content.kind === 'relic') takeRelic(w);
  else takeWeapon(w, content.weapon);
  emit(w, 'chestOpen', p.tx * TILE, p.ty * TILE, p.id);
}

/**
 * A hero projectile in flight that overlaps a prop it acts on (cracked wall, wall switch, niche, bell):
 * true when it hit and is spent, so it never sticks. What the hit does to the prop comes with the kinds.
 */
export function propHit(w: World, p: Projectile): boolean {
  if (p.owner !== 'hero' || (p.state !== 'fly' && p.state !== 'return')) return false;
  for (const prop of w.props) {
    if (!HIT_KINDS.has(prop.kind) || prop.state === 'gone') continue;
    for (const i of prop.tiles) {
      if (overlaps(p.body, tileRect(w, i))) return true;
    }
  }
  return false;
}

function tileRect(w: World, index: number): Rect {
  const tx = index % w.map.w;
  return { x: tx * TILE, y: ((index - tx) / w.map.w) * TILE, w: TILE, h: TILE };
}
