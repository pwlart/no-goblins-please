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
 *   A armour pickup, k knives, f fire flask, s sickle, R rubber chicken,
 *   W boss start (bottom centre of the tile), L arena lock line, G arena gate.
 *
 * The boss arena: the hero's centre reaching the `L` column starts the fight, and the `G` tiles
 * become solid in the world's tile copy (`World.map`). The arena lies to the right of `L`, between
 * the gate columns left and right of `W`; put `L` at least one tile past the left gate.
 *
 * Render-only letters are decoration: their tile is empty and they go to `Level.decor`, never to
 * `entities`, so the simulation never sees them (and the indices of the entities stay the same):
 *   i wall torch (with a light), u candles (with a light), g gravestone, n chain link (a vertical run
 *   of `n` is one hanging chain).
 *
 * Optional header keys: `zones: name:startTx, ...` and `rain: tile column`.
 * Later milestones add more letters; any other character is an entity too.
 */

export const T = { Empty: 0, Solid: 1, OneWay: 2, Ladder: 3 } as const;

/** The render-only letters (see the top of this file). */
const DECOR_LETTERS = 'iugn';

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
  /** The render-only letters `i u g n`, in reading order. The simulation never reads them. */
  decor: LevelEntity[];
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
      else if (DECOR_LETTERS.includes(c)) decor.push({ kind: c, tx, ty });
      else if (c !== '.') entities.push({ kind: c, tx, ty });
    }
  }
  return { name: meta.name ?? '', w, h, tiles, entities, decor, meta };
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
