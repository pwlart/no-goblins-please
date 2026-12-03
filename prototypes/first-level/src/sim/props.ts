import { hurtHero, takeRelic } from './damage';
import { enemyHitBy, enemyTargetable, sweepDeadEnemies } from './enemies';
import { emit } from './events';
import { px } from './fixed';
import { createSwarmBellbat, isSwarmBat, SWARM_OF } from './enemies/bellbat';
import { parseChests, parseLinks, T, tileAt, zoneAt, type ChestContent, type Level } from './level';
import { overlaps, TILE, type Rect } from './physics';
import { chestLineAt, chestLineY, spawnTrapProjectile, type Projectile } from './projectiles';
import {
  ARMOUR_FULL_SCORE,
  ARMOUR_MAX,
  ARROW_ABOVE_FLOOR,
  ARROW_H,
  ARROW_REARM,
  ARROW_SPEED,
  ARROW_W,
  BLAST_DAMAGE,
  BELL_SWARM,
  BELL_SWARM_LEASH,
  BELL_TOLLS,
  BLAST_RADIUS,
  BREAK_CROUCH_TICKS,
  CRACKED_HP,
  CRUMBLE_TICKS,
  HOLLOW_MAX_TOTAL,
  ROCK_SIZE,
  ROCK_WOBBLE,
  SPIKES_OUT,
  SPIKES_PERIOD,
} from './tuning';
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
    hp: g.kind === 'cracked' ? CRACKED_HP : 0,
    link: -1,
    seen: false,
  }));
  const owner = new Map<number, number>();
  props.forEach((p, i) => p.tiles.forEach((t) => owner.set(t, i)));
  for (const [sx, sy, tx, ty] of parseLinks(w.level)) {
    const from = owner.get(sy * w.level.w + sx);
    const to = owner.get(ty * w.level.w + tx);
    // A bell's link ends at the top tile of its chain, which is not a prop.
    if (from !== undefined && to === undefined && props[from].kind === 'bell' && w.map.tiles[ty * w.level.w + tx] === T.Chain) {
      props[from].link = -1;
      continue;
    }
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
  w.projectiles = w.projectiles.filter((q) => !((q.kind === 'spear' || q.kind === 'golden') && q.state === 'stuck' && tipInOpenTile(w, p, q)));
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
  const reach: Rect = { x: body.x - px(1), y: body.y, w: body.w + px(2), h: body.h + px(1) };
  updateFire(w);
  for (const p of w.props) {
    if (p.kind === 'breaking') updateBreaking(w, p);
    else if (p.kind === 'crumbling') updateCrumbling(w, p);
    else if (p.kind === 'hiddenLadder') updateHiddenLadder(w, p);
    else if (p.kind === 'spikes') updateSpikes(w, p);
    else if (p.kind === 'slab') updateSlab(w, p);
    else if (p.kind === 'rock') updateRock(w, p);
    else if (p.kind === 'bell') updateBell(w, p);
    else if (p.kind === 'chest' && p.state === 'idle') {
      if (p.tiles.some((i) => overlaps(body, tileRect(w, i)))) openChest(w, p);
    } else if (p.kind === 'door' && p.state === 'idle' && w.key) {
      // The door is solid, so the hero touches it from the side, from above (standing on it) or from below; 1 px of reach each way.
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
 * Spikes are out for the last SPIKES_OUT ticks of every SPIKES_PERIOD ticks of the world tick (state `armed`
 * while out) and hurt, as a trap, a hero who overlaps their tiles then.
 */
function updateSpikes(w: World, p: Prop): void {
  const out = w.tick % SPIKES_PERIOD >= SPIKES_PERIOD - SPIKES_OUT;
  const was = p.state === 'armed';
  p.state = out ? 'armed' : 'idle';
  if (!out) return;
  if (!was) emit(w, 'spikesOut', p.tx * TILE, p.ty * TILE, p.id);
  const body = w.hero.body;
  if (p.tiles.some((i) => overlaps(body, tileRect(w, i)))) hurtHero(w, body.x + (body.w >> 1), true);
}

/**
 * An arrow-trap slab fires its linked shooter when the hero stands on it, shows itself from then on (`seen`)
 * and re-arms ARROW_REARM ticks later (state `triggered` while it waits).
 */
function updateSlab(w: World, p: Prop): void {
  if (p.state === 'triggered') {
    if (--p.timer <= 0) p.state = 'idle';
    return;
  }
  if (p.state !== 'idle' || !heroOn(w, p)) return;
  p.state = 'triggered';
  p.timer = ARROW_REARM;
  p.seen = true;
  if (p.link !== -1 && w.props[p.link].kind === 'shooter') fireShooter(w, w.props[p.link]);
}

/**
 * Sends an arrow out of the shooter (the letter `<` or `>` of its tile says which way). The floor of the
 * row below the shooter's row is the reference: the arrow's bottom lies ARROW_ABOVE_FLOOR px above it, so a
 * standing hero is hit and a crouching one is not.
 */
function fireShooter(w: World, s: Prop): void {
  const dir = w.level.props[s.id].letter === '<' ? -1 : 1;
  const floor = (s.ty + s.h + 1) * TILE;
  const aw = px(ARROW_W);
  const ah = px(ARROW_H);
  spawnTrapProjectile(
    w,
    'arrow',
    { x: dir === 1 ? (s.tx + s.w) * TILE : s.tx * TILE - aw, y: floor - px(ARROW_ABOVE_FLOOR) - ah, w: aw, h: ah, vx: dir * ARROW_SPEED, vy: 0, onGround: false, onLadder: false },
    dir,
  );
  emit(w, 'arrowFire', s.tx * TILE, s.ty * TILE, s.id);
}

/**
 * A falling rock wobbles ROCK_WOBBLE ticks once the hero is beneath it (in its column, below it, nothing solid
 * between), then drops as a projectile and is gone (`gone`) until a respawn.
 */
function updateRock(w: World, p: Prop): void {
  if (p.state === 'idle') {
    if (!heroBeneath(w, p)) return;
    p.state = 'triggered';
    p.timer = ROCK_WOBBLE;
    emit(w, 'rockWobble', p.tx * TILE, p.ty * TILE, p.id);
    return;
  }
  if (p.state !== 'triggered' || --p.timer > 0) return;
  p.state = 'gone';
  const size = px(ROCK_SIZE);
  spawnTrapProjectile(
    w,
    'rock',
    { x: p.tx * TILE + ((TILE - size) >> 1), y: (p.ty + 1) * TILE - size, w: size, h: size, vx: 0, vy: 0, onGround: false, onLadder: false },
    1,
  );
}

/** The centre of the hero is in the rock's column, his head is below the rock and no solid tile lies between. */
function heroBeneath(w: World, p: Prop): boolean {
  const b = w.hero.body;
  const col = Math.floor((b.x + (b.w >> 1)) / TILE);
  if (!p.tiles.some((i) => i % w.map.w === col)) return false;
  const top = Math.floor(b.y / TILE);
  if (top <= p.ty) return false;
  for (let ty = p.ty + 1; ty <= top; ty++) if (tileAt(w.map, col, ty) === T.Solid) return false;
  return true;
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

/** Barricades and barrels the fire of the hero's flasks touches, and the barrels that are due to go off. */
function updateFire(w: World): void {
  const fires: Rect[] = [];
  for (const q of w.projectiles) {
    if (q.owner === 'hero' && q.kind === 'flask' && q.state === 'burn') {
      const b = q.body;
      fires.push({ x: b.x - px(1), y: b.y - px(1), w: b.w + px(2), h: b.h + px(2) });
    }
  }
  const due: number[] = [];
  for (const p of w.props) {
    if (p.kind === 'barrel' && p.state === 'triggered') due.push(p.id);
    else if ((p.kind === 'barrel' || p.kind === 'barricade') && p.state === 'idle' && fires.some((f) => p.tiles.some((i) => overlaps(f, tileRect(w, i))))) {
      if (p.kind === 'barricade') burnAway(w, p);
      else due.push(p.id);
    }
  }
  for (const id of due) {
    const p = w.props[id];
    if (p.state === 'gone') continue;
    p.state = 'gone';
    setPropTiles(w, p, propTileCode(p));
    const cx = (p.tx * 2 + p.w) * (TILE >> 1);
    const cy = (p.ty * 2 + p.h) * (TILE >> 1);
    explode(w, cx, cy);
  }
}

function burnAway(w: World, p: Prop): void {
  p.state = 'gone';
  setPropTiles(w, p, propTileCode(p));
  emit(w, 'burn', p.tx * TILE, p.ty * TILE, p.id);
}

function breakCracked(w: World, p: Prop): void {
  p.hp = 0;
  p.state = 'gone';
  setPropTiles(w, p, propTileCode(p));
  emit(w, 'wallBreak', p.tx * TILE, p.ty * TILE, p.id);
}

/**
 * An explosion around (`cx`, `cy`) (sub-units): a square box of BLAST_RADIUS to each side. Cracked walls in
 * it break, barricades burn, other barrels go off on the next tick, enemies take BLAST_DAMAGE hits and the
 * hero is hurt (by a trap). Emits `explode`.
 */
export function explode(w: World, cx: number, cy: number): void {
  emit(w, 'explode', cx, cy);
  const r = px(BLAST_RADIUS);
  const box: Rect = { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r };
  for (const p of w.props) {
    if (p.state === 'gone' || !p.tiles.some((i) => overlaps(box, tileRect(w, i)))) continue;
    if (p.kind === 'cracked') breakCracked(w, p);
    else if (p.kind === 'barricade') burnAway(w, p);
    else if (p.kind === 'barrel' && p.state === 'idle') p.state = 'triggered';
  }
  for (const e of w.enemies) {
    if (!enemyTargetable(e) || !overlaps(box, e.body)) continue;
    for (let i = 0; i < BLAST_DAMAGE && e.hp > 0; i++) enemyHitBy(w, e, null);
  }
  sweepDeadEnemies(w);
  if (overlaps(box, w.hero.body)) hurtHero(w, cx, true);
}

/**
 * A hero projectile in flight that overlaps a prop it acts on (cracked wall, wall switch, niche, bell):
 * true when it hit and is spent, so it never sticks. A hit on a cracked wall costs it one hit point; the
 * knives of one fan count once. What a hit does to the other kinds comes with the kinds.
 */
export function propHit(w: World, p: Projectile): boolean {
  if (p.owner !== 'hero' || p.kind === 'lure' || (p.state !== 'fly' && p.state !== 'return')) return false;
  for (const prop of w.props) {
    if (prop.kind === 'rope') {
      // Only the sickle cuts the rope, and it flies on; every other weapon passes through.
      if (p.kind === 'sickle' && prop.state === 'idle' && prop.tiles.some((i) => overlaps(p.body, tileRect(w, i)))) cutRope(w, prop);
      continue;
    }
    if (!HIT_KINDS.has(prop.kind) || prop.state === 'gone') continue;
    for (const i of prop.tiles) {
      if (!overlaps(p.body, tileRect(w, i))) continue;
      if (prop.kind === 'cracked') hitCracked(w, prop, p);
      else if (prop.kind === 'switch' || prop.kind === 'niche') trigger(w, prop);
      else if (prop.kind === 'bell') tollBell(w, prop);
      return true;
    }
  }
  return false;
}

interface Chain {
  x: number;
  top: number;
  bottom: number;
}

const chains = new WeakMap<Level, Map<number, Chain | null>>();

/** The chain a bell hangs on: the run of chain tiles from the top tile its `links` entry names, downwards. */
function bellChain(w: World, p: Prop): Chain | null {
  let byBell = chains.get(w.level);
  if (byBell === undefined) chains.set(w.level, (byBell = new Map()));
  const known = byBell.get(p.id);
  if (known !== undefined) return known;
  let chain: Chain | null = null;
  for (const [sx, sy, tx, ty] of parseLinks(w.level)) {
    if (!p.tiles.includes(sy * w.level.w + sx) || tileAt(w.map, tx, ty) !== T.Chain) continue;
    let bottom = ty;
    while (tileAt(w.map, tx, bottom + 1) === T.Chain) bottom++;
    chain = { x: tx, top: ty, bottom };
  }
  byBell.set(p.id, chain);
  return chain;
}

/**
 * The bell counts its tolls in `hp` (kept through a respawn). The hero climbing its chain tolls it once for
 * every chain tile he reaches that lies higher than any he has reached since he last stood off the chain
 * (`timer` is that highest row + 1, 0 when none).
 */
function updateBell(w: World, p: Prop): void {
  if (p.state === 'triggered' && Math.abs(w.hero.body.x + (w.hero.body.w >> 1) - (p.tx * 2 + p.w) * (TILE >> 1)) > px(BELL_SWARM_LEASH)) {
    // The hero walked away: the swarm gives up, and the bell goes back to 12 tolls, as after a death.
    w.enemies = w.enemies.filter((e) => !(isSwarmBat(e) && e.aux[SWARM_OF] === p.id + 1));
    p.state = 'idle';
    p.hp = BELL_TOLLS - 1;
    return;
  }
  const chain = bellChain(w, p);
  const b = w.hero.body;
  const row = Math.floor((b.y + (b.h >> 1)) / TILE);
  const on = chain !== null && w.hero.state === 'climb' && Math.floor((b.x + (b.w >> 1)) / TILE) === chain.x && row >= chain.top && row <= chain.bottom;
  if (!on) {
    p.timer = 0;
    return;
  }
  if (p.timer !== 0 && row + 1 >= p.timer) return;
  p.timer = row + 1;
  tollBell(w, p);
}

/**
 * One toll of the bell (`toll`, data = tolls so far). The BELL_TOLLS-th toll releases the swarm
 * (`swarm`): BELL_SWARM Bellbats at the bell. Tolls while the swarm is out or after it is beaten do nothing.
 */
export function tollBell(w: World, p: Prop): void {
  if (p.state !== 'idle') return;
  p.hp++;
  const cx = (p.tx * 2 + p.w) * (TILE >> 1);
  const cy = (p.ty * 2 + p.h) * (TILE >> 1);
  emit(w, 'toll', cx, cy, p.hp);
  if (p.hp < BELL_TOLLS) return;
  p.state = 'triggered';
  emit(w, 'swarm', cx, cy, p.id);
  // The wave hangs at the throwing line of a hero standing at the foot of the bell's chain (the roof under it),
  // wherever on the chain the thirteenth toll comes.
  const chain = bellChain(w, p);
  const waveY = chain === null ? chestLineY(w.hero) : chestLineAt((chain.bottom + 1) * TILE);
  for (let i = 0; i < BELL_SWARM; i++) w.enemies.push(createSwarmBellbat(w, w.nextId++, cx, cy, i, p.id, waveY));
}

/** The rope is cut: the chandelier it is linked to is let go and falls as a trap projectile. */
function cutRope(w: World, rope: Prop): void {
  rope.state = 'gone';
  emit(w, 'ropeCut', rope.tx * TILE, rope.ty * TILE, rope.id);
  if (rope.link === -1) return;
  const lamp = w.props[rope.link];
  if (lamp.kind !== 'chandelier' || lamp.state !== 'idle') return;
  lamp.state = 'gone';
  spawnTrapProjectile(
    w,
    'chandelier',
    { x: lamp.tx * TILE, y: lamp.ty * TILE, w: lamp.w * TILE, h: lamp.h * TILE, vx: 0, vy: 0, onGround: false, onLadder: false },
    1,
  );
}

/**
 * Opens the gate a lever, wall switch or niche is linked to, once (emits `lever`, then `gateOpen`). A prop
 * with no link, or whose gate is open already, does nothing.
 */
function trigger(w: World, src: Prop): void {
  if (src.state !== 'idle' || src.link === -1) return;
  const gate = w.props[src.link];
  if (gate.kind !== 'gate' || gate.state !== 'idle') return;
  src.state = 'open';
  emit(w, 'lever', src.tx * TILE, src.ty * TILE, src.id);
  openProp(w, gate);
  emit(w, 'gateOpen', gate.tx * TILE, gate.ty * TILE, gate.id);
}

/**
 * The hero pulls the lever his body overlaps (Up, and no ladder at his centre; the hero decides that).
 * A lever without a link does nothing.
 */
export function pullLever(w: World): void {
  const body = w.hero.body;
  for (const p of w.props) {
    if (p.kind === 'lever' && p.state === 'idle' && p.tiles.some((i) => overlaps(body, tileRect(w, i)))) trigger(w, p);
  }
}

/** One hit on a cracked wall; the wall remembers the last volley (as timer, volley id + 1) so a fan counts once. */
function hitCracked(w: World, prop: Prop, p: Projectile): void {
  if (prop.timer === p.volley + 1) return;
  prop.timer = p.volley + 1;
  emit(w, 'wallHit', prop.tx * TILE, prop.ty * TILE, prop.id);
  if (--prop.hp <= 0) breakCracked(w, prop);
}

function tileRect(w: World, index: number): Rect {
  const tx = index % w.map.w;
  return { x: tx * TILE, y: ((index - tx) / w.map.w) * TILE, w: TILE, h: TILE };
}
