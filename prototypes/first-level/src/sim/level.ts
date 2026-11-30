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
 *   A armour pickup, k knives, f fire flask, s sickle.
 * Later milestones add more letters; any other character is an entity too.
 */

export const T = { Empty: 0, Solid: 1, OneWay: 2, Ladder: 3 } as const;

export interface LevelEntity {
  kind: string;
  tx: number;
  ty: number;
}

export interface Level {
  name: string;
  w: number;
  h: number;
  tiles: Uint8Array;
  entities: LevelEntity[];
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
      else if (c !== '.') entities.push({ kind: c, tx, ty });
    }
  }
  return { name: meta.name ?? '', w, h, tiles, entities, meta };
}

/** Tile code at tile coordinates. Left, right and top outside the map are solid, below is empty. */
export function tileAt(level: Level, tx: number, ty: number): number {
  if (tx < 0 || tx >= level.w || ty < 0) return T.Solid;
  if (ty >= level.h) return T.Empty;
  return level.tiles[ty * level.w + tx];
}
