import type { Rect } from './physics';
import type { WeaponKind } from './projectiles';

/**
 * Level file format (plain text, one file per level):
 *
 *   key: value        header lines (e.g. `name: Test room`), until a line `---`
 *   ---
 *   <grid rows>       all rows have the same length
 *
 * Tile characters:
 *   .  empty
 *   #  solid
 *   =  one-way platform (solid only from above)
 *   H  ladder
 *
 * Entity characters are stored as entities and their tile is empty:
 *   P player start, S checkpoint, E level end, h Hollow spawner, v Bellbat, c Censer, F Spire Fiend,
 *   M mimic, T treasure guardian, j thief,
 *   A armour pickup, k knives, f fire flask, s sickle, R rubber chicken,
 *   (the second R, counted from the left, is the second rubber chicken), $ relic, * coin, K key, Y golden spear,
 *   W boss start (bottom centre of the tile), L arena lock line, G arena gate.
 *
 * The boss arena: the hero's centre reaching the `L` column starts the fight, and the `G` tiles
 * become solid in the world's tile copy (`World.map`). The arena lies to the right of `L`, between
 * the gate columns left and right of `W`; put `L` at least one tile past the left gate.
 *
 * Render-only letters are decoration: their tile is empty and they go to `Level.decor`, never to
 * `entities`, so the simulation never sees them (and the indices of the entities stay the same):
 *   i wall torch (with a light), u candles (with a light), g gravestone, n chain link (a vertical run
 *   of `n` is one hanging chain), w false wall, m statue, q picture window, z fireflies.
 * Nod letters (also render-only; the sim never sees them):
 *   a owl on a gravestone, J black slugs, d drainpipe, e door left ajar, I crumbling statue, U runes,
 *   y mirror in a niche, Q gold behind bars, O wobbling rock, V pulley.
 *
 * Climbing chain: `|` is the tile `T.Chain`; the hero climbs it like a ladder and its top tile is one-way.
 *
 * Prop letters are stateful level objects. They never reach `entities`: adjacent tiles with the same
 * letter (4-connected) form one group in `Level.props`, and the world turns each group into a prop that
 * owns its tiles (see `props.ts`). The tiles of a group are empty in the level itself.
 *   + hidden ladder, ~ breaking floor, _ crumbling ledge, % cracked wall, X barricade, D door (key),
 *   p portcullis or slab opened by a link, l lever, ^ spikes, t arrow-trap slab, < > arrow shooter
 *   facing left or right, B dynamite barrel, o falling rock, x wall switch, N niche, r cuttable rope,
 *   @ chandelier, b bell, C chest.
 *
 * Optional header keys (all coordinates are file tiles):
 *   zones: name:startTx, ...      rain: tile column
 *   links: sx,sy>tx,ty; ...       the prop at the source tile opens or fires the prop at the target tile
 *   chests: x,y=points:N; x,y=armour; x,y=relic; x,y=weapon:<kind>; ...
 *   secrets: n=x,y,w,h; ...       the trigger area of hidden place n (1 to 13), in tiles
 *   dark: x,y,w,h; ...            dark rooms, read only by the renderer
 *   inscriptions: x,y=Text; ...   short lines shown while the hero stands near the tile, read only by the
 *                                 renderer; the text runs to the next `;`, so it may not contain one
 *   thief: armour | weapon:<kind> what the thief drops (required when the level has a `j`)
 * Later milestones add more letters; any other character is an entity too.
 */

export const T = { Empty: 0, Solid: 1, OneWay: 2, Ladder: 3, Chain: 4 } as const;

/** The render-only letters (see the top of this file). */
const DECOR_LETTERS = 'iugnwmqzaJdeIUyQOV';

/**
 * Prop letter to prop kind. The kinds are the entries of `PROP_KINDS` in `props.ts` (a test keeps the two
 * in step; this file cannot import them without a cycle).
 */
export const PROP_LETTERS: Readonly<Record<string, string>> = {
  '+': 'hiddenLadder',
  '~': 'breaking',
  _: 'crumbling',
  '%': 'cracked',
  X: 'barricade',
  D: 'door',
  p: 'gate',
  l: 'lever',
  '^': 'spikes',
  t: 'slab',
  '<': 'shooter',
  '>': 'shooter',
  B: 'barrel',
  o: 'rock',
  x: 'switch',
  N: 'niche',
  r: 'rope',
  '@': 'chandelier',
  b: 'bell',
  C: 'chest',
};

/** A group of 4-connected tiles with the same prop letter, before the world makes a prop of it. */
export interface PropGroup {
  letter: string;
  kind: string;
  /** Bounding box in tiles. */
  tx: number;
  ty: number;
  w: number;
  h: number;
  /** Tile indices (`ty * level.w + tx`) in reading order. */
  tiles: number[];
}

export interface LevelEntity {
  kind: string;
  tx: number;
  ty: number;
}

/** A tile grid: `w` x `h` tile codes, row by row. */
export interface TileMap {
  w: number;
  h: number;
  tiles: Uint8Array;
}

/** A parsed level. It is shared and never changed by the simulation; each world copies its tiles. */
export interface Level extends TileMap {
  name: string;
  entities: LevelEntity[];
  /** The render-only letters `i u g n w m q z`, in reading order. The simulation never reads them. */
  decor: LevelEntity[];
  /** The prop groups, ordered by the first tile in reading order. A prop's id is its index here. */
  props: PropGroup[];
  meta: Record<string, string>;
}

export function parseLevel(text: string): Level {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const sep = lines.indexOf('---');
  if (sep < 0) throw new Error('Level has no "---" separator line');

  const meta: Record<string, string> = {};
  for (const line of lines.slice(0, sep)) {
    if (line.trim() === '') continue;
    const colon = line.indexOf(':');
    if (colon < 0) throw new Error(`Bad header line: "${line}"`);
    meta[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }

  const rows = lines.slice(sep + 1);
  while (rows.length > 0 && rows[rows.length - 1] === '') rows.pop();
  if (rows.length === 0) throw new Error('Level has no grid rows');

  const w = rows[0].length;
  const h = rows.length;
  const tiles = new Uint8Array(w * h);
  const entities: LevelEntity[] = [];
  const decor: LevelEntity[] = [];
  const letters: (string | null)[] = new Array<string | null>(w * h).fill(null);
  for (let ty = 0; ty < h; ty++) {
    const row = rows[ty];
    if (row.length !== w) {
      throw new Error(`Row ${ty + 1} has length ${row.length}, expected ${w}`);
    }
    for (let tx = 0; tx < w; tx++) {
      const c = row[tx];
      if (c === '#') tiles[ty * w + tx] = T.Solid;
      else if (c === '=') tiles[ty * w + tx] = T.OneWay;
      else if (c === 'H') tiles[ty * w + tx] = T.Ladder;
      else if (c === '|') tiles[ty * w + tx] = T.Chain;
      else if (PROP_LETTERS[c] !== undefined) letters[ty * w + tx] = c;
      else if (DECOR_LETTERS.includes(c)) decor.push({ kind: c, tx, ty });
      else if (c !== '.') entities.push({ kind: c, tx, ty });
    }
  }
  return { name: meta.name ?? '', w, h, tiles, entities, decor, props: groupProps(letters, w, h), meta };
}

/** Groups equal prop letters that touch on a side. */
function groupProps(letters: (string | null)[], w: number, h: number): PropGroup[] {
  const seen = new Uint8Array(w * h);
  const groups: PropGroup[] = [];
  for (let start = 0; start < w * h; start++) {
    const letter = letters[start];
    if (letter === null || seen[start] === 1) continue;
    const tiles: number[] = [];
    const stack = [start];
    seen[start] = 1;
    while (stack.length > 0) {
      const i = stack.pop() as number;
      tiles.push(i);
      const x = i % w;
      const y = (i - x) / w;
      const next = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
      for (const n of next) {
        if (n >= 0 && seen[n] === 0 && letters[n] === letter) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    tiles.sort((a, b) => a - b);
    const xs = tiles.map((i) => i % w);
    const ys = tiles.map((i) => Math.floor(i / w));
    const tx = Math.min(...xs);
    const ty = Math.min(...ys);
    groups.push({ letter, kind: PROP_LETTERS[letter], tx, ty, w: Math.max(...xs) - tx + 1, h: Math.max(...ys) - ty + 1, tiles });
  }
  return groups;
}

/** Tile code at tile coordinates. Left, right and top outside the map are solid, below is empty. */
export function tileAt(map: TileMap, tx: number, ty: number): number {
  if (tx < 0 || tx >= map.w || ty < 0) return T.Solid;
  if (ty >= map.h) return T.Empty;
  return map.tiles[ty * map.w + tx];
}

interface Zone {
  name: string;
  start: number;
}

const DEFAULT_ZONE = 'gate';

/** Parses the `zones` header, sorted by start. Malformed entries are skipped. */
function parseZones(level: Level): Zone[] {
  const zones: Zone[] = [];
  for (const part of (level.meta.zones ?? '').split(',')) {
    const colon = part.lastIndexOf(':');
    if (colon < 0) continue;
    const name = part.slice(0, colon).trim();
    const start = Number(part.slice(colon + 1).trim());
    if (name === '' || !Number.isInteger(start)) continue;
    zones.push({ name, start });
  }
  zones.sort((a, b) => a.start - b.start);
  return zones;
}

/** The zone at tile column `tx`: the last one starting at or before it, else the first. Default `gate`. */
export function zoneAt(level: Level, tx: number): string {
  const zones = parseZones(level);
  if (zones.length === 0) return DEFAULT_ZONE;
  let name = zones[0].name;
  for (const z of zones) if (z.start <= tx) name = z.name;
  return name;
}

/** Tile column where rain starts, or null for a dry level. */
export function rainStart(level: Level): number | null {
  const v = level.meta.rain;
  if (v === undefined || !/^-?\d+$/.test(v)) return null;
  return Number(v);
}

/** True for the tiles the hero climbs: ladders and chains. */
export function isClimbTile(code: number): boolean {
  return code === T.Ladder || code === T.Chain;
}

/** What a chest holds. */
export type ChestContent =
  | { kind: 'points'; points: number }
  | { kind: 'armour' }
  | { kind: 'relic' }
  | { kind: 'weapon'; weapon: WeaponKind };

const CHEST_WEAPONS: readonly string[] = ['spear', 'knives', 'flask', 'sickle', 'golden'];

/** The `;`-separated entries of a header value; no key gives none. */
function entries(level: Level, key: string): string[] {
  const v = level.meta[key];
  if (v === undefined) return [];
  return v.split(';').map((e) => e.trim()).filter((e) => e !== '');
}

function bad(key: string, entry: string, why: string): Error {
  return new Error(`Bad "${key}" header entry "${entry}": ${why}`);
}

function ints(key: string, entry: string, text: string, count: number): number[] {
  const parts = text.split(',').map((t) => t.trim());
  if (parts.length !== count || !parts.every((t) => /^\d+$/.test(t))) throw bad(key, entry, `expected ${count} whole numbers`);
  return parts.map(Number);
}

function insideLevel(level: Level, key: string, entry: string, x: number, y: number): void {
  if (x >= level.w || y >= level.h) throw bad(key, entry, 'tile outside the level');
}

/** The `links` header: source and target tile of each link, in file order. */
export function parseLinks(level: Level): [number, number, number, number][] {
  return entries(level, 'links').map((e) => {
    const sides = e.split('>');
    if (sides.length !== 2) throw bad('links', e, 'expected sx,sy>tx,ty');
    const [sx, sy] = ints('links', e, sides[0], 2);
    const [tx, ty] = ints('links', e, sides[1], 2);
    insideLevel(level, 'links', e, sx, sy);
    insideLevel(level, 'links', e, tx, ty);
    return [sx, sy, tx, ty];
  });
}

/** The `chests` header: contents by the chest tile, keyed `"x,y"`. */
export function parseChests(level: Level): Map<string, ChestContent> {
  const chests = new Map<string, ChestContent>();
  for (const e of entries(level, 'chests')) {
    const eq = e.indexOf('=');
    if (eq < 0) throw bad('chests', e, 'expected x,y=content');
    const [x, y] = ints('chests', e, e.slice(0, eq), 2);
    insideLevel(level, 'chests', e, x, y);
    const what = e.slice(eq + 1).trim();
    let content: ChestContent;
    if (what === 'armour') content = { kind: 'armour' };
    else if (what === 'relic') content = { kind: 'relic' };
    else if (what.startsWith('points:') && /^\d+$/.test(what.slice(7))) content = { kind: 'points', points: Number(what.slice(7)) };
    else if (what.startsWith('weapon:') && CHEST_WEAPONS.includes(what.slice(7))) {
      content = { kind: 'weapon', weapon: what.slice(7) as WeaponKind };
    } else throw bad('chests', e, 'unknown content');
    const key = `${x},${y}`;
    if (chests.has(key)) throw bad('chests', e, 'chest listed twice');
    chests.set(key, content);
  }
  return chests;
}

/** The `thief` header: what the thief drops, `armour` or `weapon:<kind>`; null without the key. */
export function parseThief(level: Level): 'armour' | WeaponKind | null {
  const v = level.meta.thief;
  if (v === undefined) return null;
  const what = v.trim();
  if (what === 'armour') return 'armour';
  if (what.startsWith('weapon:') && CHEST_WEAPONS.includes(what.slice(7))) return what.slice(7) as WeaponKind;
  throw bad('thief', what, 'expected armour or weapon:<kind>');
}

/** The `secrets` header: the trigger area (tiles) of each hidden place 1 to 13. */
export function parseSecrets(level: Level): Map<number, Rect> {
  const secrets = new Map<number, Rect>();
  for (const e of entries(level, 'secrets')) {
    const eq = e.indexOf('=');
    if (eq < 0 || !/^\d+$/.test(e.slice(0, eq).trim())) throw bad('secrets', e, 'expected n=x,y,w,h');
    const n = Number(e.slice(0, eq).trim());
    if (n < 1 || n > 13) throw bad('secrets', e, 'place number must be 1 to 13');
    const [x, y, w, h] = ints('secrets', e, e.slice(eq + 1), 4);
    if (w < 1 || h < 1) throw bad('secrets', e, 'empty area');
    if (secrets.has(n)) throw bad('secrets', e, 'place listed twice');
    secrets.set(n, { x, y, w, h });
  }
  return secrets;
}

/** The `dark` header: dark rooms in tiles. Only the renderer reads them. */
export function parseDark(level: Level): Rect[] {
  return entries(level, 'dark').map((e) => {
    const [x, y, w, h] = ints('dark', e, e, 4);
    if (w < 1 || h < 1) throw bad('dark', e, 'empty area');
    return { x, y, w, h };
  });
}

/** One inscription: its file tile and its text. */
export interface Inscription {
  x: number;
  y: number;
  text: string;
}

/** The `inscriptions` header: lines of text at file tiles. Only the renderer reads them. */
export function parseInscriptions(level: Level): Inscription[] {
  return entries(level, 'inscriptions').map((e) => {
    const eq = e.indexOf('=');
    if (eq < 0) throw bad('inscriptions', e, 'expected x,y=Text');
    const [x, y] = ints('inscriptions', e, e.slice(0, eq), 2);
    insideLevel(level, 'inscriptions', e, x, y);
    const text = e.slice(eq + 1).trim();
    if (text === '') throw bad('inscriptions', e, 'empty text');
    return { x, y, text };
  });
}
