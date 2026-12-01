import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { noAssets } from '../../src/render/assets';
import { decorFor, drawDecor, type Decor } from '../../src/render/decor';
import type { Renderer, Tex } from '../../src/render/gl';
import { LIGHT_SOURCES } from '../../src/render/light';
import { autotile, buildTileset, drawTiles, EDGE_BOTTOM, EDGE_LEFT, EDGE_RIGHT, EDGE_TOP } from '../../src/render/tiles';
import { A } from '../../src/sim/input';
import { parseLevel, T, zoneAt, type Level } from '../../src/sim/level';
import { createWorld, hashWorld, step } from '../../src/sim/world';

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
const LEVEL1 = read('../../levels/level1.txt');
const ZONES = ['gate', 'cloister', 'shrine', 'cliff', 'bridge', 'arena'];

/** The level text with every render-only letter turned into an empty tile. */
function withoutDecor(text: string): string {
  const [head, grid] = text.replace(/\r\n?/g, '\n').split('\n---\n');
  return `${head}\n---\n${grid.replace(/[iugn]/g, '.')}`;
}

function level(rows: string[], header: string[] = []): Level {
  return parseLevel([...header, '---', ...rows].join('\n'));
}

describe('buildTileset', () => {
  it('is deterministic per seed, for every zone and both densities', () => {
    for (const zone of ZONES) {
      for (const d of [1, 2] as const) {
        const a = buildTileset(zone, d, 7);
        const b = buildTileset(zone, d, 7);
        expect(a.width, zone).toBeGreaterThan(0);
        expect(Buffer.from(a.data).equals(Buffer.from(b.data)), `${zone} x${d}`).toBe(true);
      }
    }
  });

  it('changes with the seed', () => {
    const a = buildTileset('gate', 1, 7);
    const b = buildTileset('gate', 1, 8);
    expect(Buffer.from(a.data).equals(Buffer.from(b.data))).toBe(false);
  });

  it('draws x2 at twice the size with its own detail, not enlarged from x1', () => {
    for (const zone of ZONES) {
      const one = buildTileset(zone, 1, 7);
      const two = buildTileset(zone, 2, 7);
      expect([two.width, two.height]).toEqual([one.width * 2, one.height * 2]);
      // An enlarged x1 would make every 2 x 2 block one colour.
      let blocks = 0;
      let mixed = 0;
      for (let y = 0; y < two.height; y += 2) {
        for (let x = 0; x < two.width; x += 2) {
          const at = (dx: number, dy: number): number => {
            const i = ((y + dy) * two.width + x + dx) * 4;
            return (two.data[i] << 24) | (two.data[i + 1] << 16) | (two.data[i + 2] << 8) | two.data[i + 3];
          };
          if (at(0, 0) === 0 && at(1, 1) === 0) continue;
          blocks++;
          if (at(1, 0) !== at(0, 0) || at(0, 1) !== at(0, 0) || at(1, 1) !== at(0, 0)) mixed++;
        }
      }
      expect(mixed / blocks, zone).toBeGreaterThan(0.15);
    }
  });

  it('uses a limited palette', () => {
    for (const zone of ZONES) {
      const img = buildTileset(zone, 2, 7);
      const colours = new Set<number>();
      for (let i = 0; i < img.data.length; i += 4) {
        if (img.data[i + 3] > 0) colours.add((img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2]);
      }
      expect(colours.size, zone).toBeLessThanOrEqual(32);
    }
  });
});

describe('autotile', () => {
  // Columns 1 to 3 a solid block with a single pillar at column 6, a ladder at column 8 and a
  // one-way ledge at columns 10 to 12.
  const map = level([
    '..............',
    '.###..#.H.===.',
    '.###....H.....',
    '.###....H.....',
    '..............',
  ]);
  const at = (tx: number, ty: number): number => autotile(map, map.tiles, tx, ty);

  it('marks the open sides of solid tiles: inner, top edge, sides, corners, single', () => {
    expect(at(2, 2)).toBe(0);
    expect(at(2, 1)).toBe(EDGE_TOP);
    expect(at(1, 2)).toBe(EDGE_LEFT);
    expect(at(3, 2)).toBe(EDGE_RIGHT);
    expect(at(2, 3)).toBe(EDGE_BOTTOM);
    expect(at(1, 1)).toBe(EDGE_TOP | EDGE_LEFT);
    expect(at(3, 3)).toBe(EDGE_BOTTOM | EDGE_RIGHT);
    expect(at(6, 1)).toBe(EDGE_TOP | EDGE_RIGHT | EDGE_BOTTOM | EDGE_LEFT);
  });

  it('marks the ends of ladders and ledges', () => {
    expect(at(8, 1) & (EDGE_TOP | EDGE_BOTTOM)).toBe(EDGE_TOP);
    expect(at(8, 2) & (EDGE_TOP | EDGE_BOTTOM)).toBe(0);
    expect(at(8, 3) & (EDGE_TOP | EDGE_BOTTOM)).toBe(EDGE_BOTTOM);
    expect(at(10, 1) & (EDGE_LEFT | EDGE_RIGHT)).toBe(EDGE_LEFT);
    expect(at(11, 1) & (EDGE_LEFT | EDGE_RIGHT)).toBe(0);
    expect(at(12, 1) & (EDGE_LEFT | EDGE_RIGHT)).toBe(EDGE_RIGHT);
  });

  it('continues tiles beyond the map edge', () => {
    const edge = level(['##', '##']);
    for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) expect(autotile(edge, edge.tiles, tx, ty)).toBe(0);
  });

  it('reads the given tiles, not the level copy (closed gates)', () => {
    const tiles = Uint8Array.from(map.tiles);
    tiles[2 * map.w + 4] = T.Solid;
    expect(autotile(map, tiles, 3, 2)).toBe(0);
  });
});

describe('render-only letters', () => {
  it('stay out of the entities and go to the decoration markers', () => {
    const plain = level(['#....#', '#P.S.#', '######']);
    const decorated = level(['#iun.#', '#PgS.#', '######']);
    expect(decorated.entities).toEqual(plain.entities);
    expect(Array.from(decorated.tiles)).toEqual(Array.from(plain.tiles));
    expect(decorated.decor.map((m) => m.kind)).toEqual(['i', 'u', 'n', 'g']);
  });

  it('do not change the simulation: a checkpoint behind them hashes the same after 600 ticks', () => {
    const plain = level(['#.........#', '#.........#', '#P...S....#', '###########']);
    const decorated = level(['#.i..n....#', '#..u.n....#', '#Pg..S....#', '###########']);
    const a = createWorld(plain, 1, { jumpMode: 'fixed' });
    const b = createWorld(decorated, 1, { jumpMode: 'fixed' });
    for (let t = 0; t < 600; t++) {
      step(a, A.Right);
      step(b, A.Right);
    }
    expect(a.checkpointsReached.length).toBe(1);
    expect(hashWorld(b)).toBe(hashWorld(a));
  });

  it('do not change level1: the hash with and without them is equal after 600 ticks of the same input', () => {
    const a = createWorld(parseLevel(withoutDecor(LEVEL1)), 1, { jumpMode: 'fixed' });
    const b = createWorld(parseLevel(LEVEL1), 1, { jumpMode: 'fixed' });
    expect(b.level.decor.length).toBeGreaterThan(10);
    for (let t = 0; t < 600; t++) {
      // Running right with a jump every second.
      const input = A.Right | (t % 60 < 12 ? A.Jump : 0);
      step(a, input);
      step(b, input);
    }
    expect(hashWorld(b)).toBe(hashWorld(a));
  });
});

describe('decorFor', () => {
  const map = level(
    [
      '#...................#',
      '#i.......n.......i..#',
      '#........n..........#',
      '#..u.g...........u..#',
      '######......####.####',
      '######......####.####',
    ],
    ['zones: gate:0, bridge:12'],
  );
  const decor = decorFor(map);
  const kinds = (k: string): Decor[] => decor.filter((d) => d.kind === k);

  it('is pure and deterministic', () => {
    expect(decorFor(map)).toEqual(decor);
  });

  it('turns the markers into torches and candles with light, gravestones and chains', () => {
    const torches = kinds('torch');
    expect(torches).toHaveLength(2);
    for (const t of torches) expect(t.light).toEqual(LIGHT_SOURCES.torch);
    // The first hangs on the wall to its left, its flame above the tile; the second stands free.
    expect(Math.floor(torches[0].x / 16)).toBe(1);
    expect(torches[0].flip).toBe(false);
    expect(torches[0].y).toBeLessThan(2 * 16);
    const candles = kinds('candle');
    expect(candles).toHaveLength(2);
    for (const c of candles) expect(c.light).toEqual(LIGHT_SOURCES.candle);
    expect(kinds('grave')).toHaveLength(1);
    expect(kinds('grave')[0]).toMatchObject({ x: 5 * 16 + 8, y: 4 * 16 });
    const chains = kinds('chain');
    expect(chains).toHaveLength(2);
    // The lower link is the end of the chain.
    expect(chains.map((c) => c.variant & 1)).toEqual([0, 1]);
    for (const d of decor) if (d.kind !== 'torch' && d.kind !== 'candle') expect(d.light).toBeUndefined();
  });

  it('places grass on graveyard floors, puddles on the bridge deck and cracks in walls, from the tile hash', () => {
    const tileOf = (d: Decor): { tx: number; ty: number } => ({ tx: Math.floor(d.x / 16), ty: Math.floor((d.y - 1) / 16) });
    for (const g of kinds('grass')) {
      const { tx, ty } = tileOf(g);
      expect(zoneAt(map, tx)).toBe('gate');
      // It stands on a floor: the tile under its feet is solid, its own tile is empty.
      expect(map.tiles[(ty + 1) * map.w + tx]).toBe(T.Solid);
      expect(map.tiles[ty * map.w + tx]).toBe(T.Empty);
    }
    for (const p of kinds('puddle')) {
      const { tx, ty } = tileOf(p);
      expect(zoneAt(map, tx)).toBe('bridge');
      expect(map.tiles[(ty + 1) * map.w + tx]).toBe(T.Solid);
    }
    for (const c of kinds('crack')) expect(map.tiles[Math.floor(c.y / 16) * map.w + Math.floor(c.x / 16)]).toBe(T.Solid);
    // On a long floor some tiles get each, never all.
    const long = level(['.'.repeat(80), '#'.repeat(80), '#'.repeat(80)], ['zones: gate:0, bridge:40']);
    const many = decorFor(long);
    const count = (k: string): number => many.filter((d) => d.kind === k).length;
    expect(count('grass')).toBeGreaterThan(4);
    expect(count('grass')).toBeLessThan(40);
    expect(count('puddle')).toBeGreaterThan(2);
    expect(count('puddle')).toBeLessThan(40);
    expect(count('crack')).toBeGreaterThan(0);
  });
});

/** A renderer that only records sprites; textures keep their size. */
function recorder(density: 1 | 2): { r: Renderer; sprites: { tex: Tex; sx: number; sy: number; sw: number; sh: number }[] } {
  const sprites: { tex: Tex; sx: number; sy: number; sw: number; sh: number }[] = [];
  const r = {
    density,
    grid: { w: 320 * density, h: 180 * density },
    view: { w: 320, h: 180 },
    createTexture: (img: ImageData): Tex => ({ tex: {} as WebGLTexture, w: img.width, h: img.height }),
    sprite: (tex: Tex, sx: number, sy: number, sw: number, sh: number) => sprites.push({ tex, sx, sy, sw, sh }),
    rect: () => undefined,
  } as unknown as Renderer;
  return { r, sprites };
}

describe('drawing', () => {
  const map = level(
    [
      '#...................#',
      '#i.......n.......i..#',
      '#........n..........#',
      '#P.u.g...........u..#',
      '######......####.####',
      '######......####.####',
    ],
    ['zones: gate:0, bridge:12'],
  );

  it('draws every visible tile once, from inside its atlas', () => {
    for (const d of [1, 2] as const) {
      const { r, sprites } = recorder(d);
      drawTiles(r, createWorld(map, 1, { jumpMode: 'fixed' }), 0, 0);
      const railings = [12, 13, 14, 15, 17, 18, 19].length;
      expect(sprites).toHaveLength(map.tiles.filter((t) => t !== T.Empty).length + railings);
      for (const s of sprites) {
        expect(s.sx + s.sw).toBeLessThanOrEqual(s.tex.w);
        expect(s.sy + s.sh).toBeLessThanOrEqual(s.tex.h);
      }
    }
  });

  it('draws torches, candles and gravestones without the items sheet, with their flames', () => {
    for (const d of [1, 2] as const) {
      const { r, sprites } = recorder(d);
      drawDecor(r, map, noAssets(d), decorFor(map), 0, 0, 0);
      const sheet = sprites.filter((s) => s.tex.w === 8 * 16 * d);
      const row = (n: number): number => sheet.filter((s) => s.sy >= n * 16 * d && s.sy < (n + 1) * 16 * d).length;
      // Two torches, two candle groups and a gravestone from the fallback row; a flame per torch and three per candle group.
      expect(row(2)).toBe(5);
      expect(row(0)).toBe(2 + 3 * 2);
      for (const s of sprites) {
        expect(s.sx + s.sw).toBeLessThanOrEqual(s.tex.w);
        expect(s.sy + s.sh).toBeLessThanOrEqual(s.tex.h);
      }
    }
  });
});
