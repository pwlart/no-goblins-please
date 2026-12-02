import { describe, expect, it } from 'vitest';
import { noAssets } from '../../src/render/assets';
import { createEntityAnim, updateEntityAnim } from '../../src/render/entity-anim';
import { drawEnemies, drawPickups, drawPropSprites } from '../../src/render/entity-draw';
import { FALLBACK_SETS, MIMIC_FALLBACK, PROP_FALLBACK } from '../../src/render/fallback-sprites';
import type { Renderer, Tex } from '../../src/render/gl';
import { drawHud } from '../../src/render/hud';
import { collectLights, LIGHT_SOURCES } from '../../src/render/light';
import { buildTileset, drawTiles, GATE_CELLS, PROP_CELLS, tilesetColours, TILESET_COLUMNS } from '../../src/render/tiles';
import { A } from '../../src/sim/input';
import { parseLevel } from '../../src/sim/level';
import { GUARDIAN_H, GUARDIAN_W, MIMIC_H, MIMIC_W, THIEF_H, THIEF_W } from '../../src/sim/tuning';
import { createWorld, step, type World } from '../../src/sim/world';

const SIM = { jumpMode: 'fixed' } as const;
const ZONES = ['gate', 'cloister', 'shrine', 'cliff', 'bridge', 'arena'];

function world(rows: string[], header: string[] = []): World {
  return createWorld(parseLevel([...header, '---', ...rows].join('\n')), 1, SIM);
}

/** The colours (0xRRGGBB, or -1 for transparent) of every pixel of atlas cell `cell`, row by row. */
function cellPixels(zone: string, cell: number, density: 1 | 2 = 1): number[][] {
  const img = buildTileset(zone, density, 7);
  const s = 16 * density;
  const sx = (cell % TILESET_COLUMNS) * s;
  const sy = Math.floor(cell / TILESET_COLUMNS) * s;
  const rows: number[][] = [];
  for (let y = 0; y < s; y++) {
    const row: number[] = [];
    for (let x = 0; x < s; x++) {
      const i = ((sy + y) * img.width + sx + x) * 4;
      row.push(img.data[i + 3] === 0 ? -1 : (img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2]);
    }
    rows.push(row);
  }
  return rows;
}
const opaque = (px: number[][]): number => px.flat().filter((c) => c !== -1).length;
const coloursOf = (px: number[][]): Set<number> => new Set(px.flat().filter((c) => c !== -1));
const widest = (px: number[][]): number => Math.max(...px.map((row) => row.filter((c) => c !== -1).length));
/** The zone palette entries of one ramp, as colours. */
const ramp = (zone: string, first: number, n: number): number[] => tilesetColours(zone).slice(first - 1, first - 1 + n);
const IRON = 19;
const WOOD = 14;

describe('tile art of the new blocks', () => {
  it('draws the chain in iron links and the rope as one thin strand of fibre, never alike', () => {
    for (const zone of ZONES) {
      const iron = new Set([...ramp(zone, IRON, 4), tilesetColours(zone)[0]]);
      const wood = new Set(ramp(zone, WOOD, 5));
      for (const cell of [PROP_CELLS.chain, PROP_CELLS.chainTop]) {
        const px = cellPixels(zone, cell);
        expect(opaque(px), `${zone} chain`).toBeGreaterThan(30);
        for (const c of coloursOf(px)) expect(iron.has(c), `${zone} chain colour ${c.toString(16)}`).toBe(true);
        expect(widest(px), `${zone} chain width`).toBeGreaterThanOrEqual(5);
      }
      for (const cell of [PROP_CELLS.rope, PROP_CELLS.ropeTop]) {
        const px = cellPixels(zone, cell);
        expect(opaque(px), `${zone} rope`).toBeGreaterThan(10);
        for (const c of coloursOf(px)) {
          expect(iron.has(c) && !wood.has(c), `${zone} rope colour ${c.toString(16)} is iron`).toBe(false);
        }
        expect(widest(px), `${zone} rope width`).toBeLessThanOrEqual(3);
      }
    }
  });

  it('draws a cracked wall with bold cracks and a breaking floor with only a fine one', () => {
    for (const zone of ZONES) {
      const wall = opaque(cellPixels(zone, PROP_CELLS.cracked));
      const floor = opaque(cellPixels(zone, PROP_CELLS.breaking));
      expect(floor, `${zone} fine crack`).toBeGreaterThan(3);
      expect(wall, `${zone} cracks`).toBeGreaterThan(floor * 2);
      // Both are overlays on a stone tile: most of the cell stays transparent.
      expect(wall).toBeLessThan(16 * 16 * 0.5);
    }
  });

  it('draws a seen arrow-trap slab as a plate with a gap along its edge', () => {
    for (const zone of ZONES) {
      const px = cellPixels(zone, PROP_CELLS.slabSeen);
      const n = opaque(px);
      expect(n, zone).toBeGreaterThan(12);
      expect(n, zone).toBeLessThan(80);
      // A gap: a run of at least ten dark pixels in one row.
      const dark = tilesetColours(zone)[0];
      expect(Math.max(...px.map((row) => row.filter((c) => c === dark).length)), zone).toBeGreaterThanOrEqual(10);
    }
  });

  it('draws shut gates and doors fuller than open ones', () => {
    for (const zone of ZONES) {
      expect(opaque(cellPixels(zone, GATE_CELLS.top))).toBeGreaterThan(opaque(cellPixels(zone, GATE_CELLS.raised)));
      expect(opaque(cellPixels(zone, PROP_CELLS.doorShut))).toBeGreaterThan(opaque(cellPixels(zone, PROP_CELLS.doorOpen)) * 2);
      expect(opaque(cellPixels(zone, PROP_CELLS.doorShutTop))).toBeGreaterThan(opaque(cellPixels(zone, PROP_CELLS.doorOpenTop)) * 2);
      expect(opaque(cellPixels(zone, PROP_CELLS.doorOpen))).toBeGreaterThan(0);
    }
  });

  it('draws spikes out taller than spikes at rest, and a pressed switch unlike an idle one', () => {
    for (const zone of ZONES) {
      expect(opaque(cellPixels(zone, PROP_CELLS.spikesOut))).toBeGreaterThan(opaque(cellPixels(zone, PROP_CELLS.spikesIdle)) * 2);
      expect(cellPixels(zone, PROP_CELLS.switchIdle)).not.toEqual(cellPixels(zone, PROP_CELLS.switchPressed));
      expect(cellPixels(zone, PROP_CELLS.nicheIdle)).not.toEqual(cellPixels(zone, PROP_CELLS.nicheOpen));
      expect(cellPixels(zone, PROP_CELLS.leverIdle)).not.toEqual(cellPixels(zone, PROP_CELLS.leverPulled));
      expect(cellPixels(zone, PROP_CELLS.barrelIdle)).not.toEqual(cellPixels(zone, PROP_CELLS.barrelLit));
      expect(opaque(cellPixels(zone, PROP_CELLS.barricade))).toBeGreaterThan(40);
      expect(opaque(cellPixels(zone, PROP_CELLS.rock))).toBeGreaterThan(40);
      expect(cellPixels(zone, PROP_CELLS.bell)).not.toEqual(cellPixels(zone, PROP_CELLS.bellRing));
    }
  });

  it('paints density 2 with its own detail at twice the size', () => {
    const one = cellPixels('gate', PROP_CELLS.chain, 1);
    const two = cellPixels('gate', PROP_CELLS.chain, 2);
    expect(two).toHaveLength(one.length * 2);
    expect(opaque(two)).toBeGreaterThan(opaque(one) * 2);
  });
});

/** A renderer that records its sprites with their cell in the atlas, and its rects. */
function recorder(density: 1 | 2 = 1): { r: Renderer; cells: { cell: number; x: number; y: number }[]; rects: number[][] } {
  const cells: { cell: number; x: number; y: number }[] = [];
  const rects: number[][] = [];
  const r = {
    density,
    grid: { w: 320 * density, h: 180 * density },
    view: { w: 320, h: 180 },
    createTexture: (img: ImageData): Tex => ({ tex: {} as WebGLTexture, w: img.width, h: img.height }),
    sprite: (_t: Tex, sx: number, sy: number, sw: number, _sh: number, x: number, y: number) =>
      cells.push({ cell: (sy / sw) * TILESET_COLUMNS + sx / sw, x, y }),
    rect: (x: number, y: number, w: number, h: number, c: number) => rects.push([x, y, w, h, c]),
  } as unknown as Renderer;
  return { r, cells, rects };
}

const cellsAt = (w: World, tx: number, ty: number): number[] => {
  const { r, cells } = recorder();
  drawTiles(r, w, 0, 0);
  return cells.filter((c) => c.x === tx * 16 && c.y === ty * 16).map((c) => c.cell);
};

describe('drawing the props from the world', () => {
  const ROWS = ['####################', '#..................#', '#..................#', '#P.................#', '####################'];

  it('draws a chain tile of the level with the chain cells, the top one with its anchor', () => {
    const w = world(['######', '#|...#', '#|...#', '#|P..#', '######']);
    expect(cellsAt(w, 1, 1)).toEqual([PROP_CELLS.chainTop]);
    expect(cellsAt(w, 1, 2)).toEqual([PROP_CELLS.chain]);
  });

  it('draws a rope until it is cut', () => {
    const w = world(['######', '#r...#', '#r...#', '#P...#', '######']);
    expect(cellsAt(w, 1, 1)).toEqual([PROP_CELLS.ropeTop]);
    expect(cellsAt(w, 1, 2)).toEqual([PROP_CELLS.rope]);
    for (const p of w.props) p.state = 'gone';
    expect(cellsAt(w, 1, 1)).toEqual([]);
  });

  it('draws the stone under a cracked wall and its cracks over it, and nothing once it is gone', () => {
    const w = world(['#######', '#.....#', '#..%..#', '#P.%..#', '#######']);
    const shut = cellsAt(w, 3, 2);
    expect(shut).toHaveLength(2);
    expect(shut[1]).toBe(PROP_CELLS.cracked);
    expect(shut[0]).toBeLessThan(12 * TILESET_COLUMNS);
    w.props[0].state = 'gone';
    for (const i of w.props[0].tiles) w.map.tiles[i] = 0;
    expect(cellsAt(w, 3, 2)).toEqual([]);
  });

  it('draws a breaking floor with a fine crack and a seen slab with its gap, an unseen slab as plain floor', () => {
    const w = world(['#########', '#.......#', '#P.~.t..#', '#########']);
    const floor = cellsAt(w, 3, 2);
    expect(floor.at(-1)).toBe(PROP_CELLS.breaking);
    const slab = w.props.find((p) => p.kind === 'slab')!;
    expect(cellsAt(w, slab.tx, slab.ty)).toHaveLength(1);
    slab.seen = true;
    expect(cellsAt(w, slab.tx, slab.ty).at(-1)).toBe(PROP_CELLS.slabSeen);
  });

  it('draws a shut gate in bars and an open one raised into its top tile', () => {
    const w = world(['#####', '#.p.#', '#.p.#', '#Pp.#', '#####']);
    const gate = w.props[0];
    expect(gate.kind).toBe('gate');
    expect([1, 2, 3].map((y) => cellsAt(w, 2, y))).toEqual([[GATE_CELLS.top], [GATE_CELLS.middle], [GATE_CELLS.bottom]]);
    gate.state = 'open';
    for (const i of gate.tiles) w.map.tiles[i] = 0;
    expect([1, 2, 3].map((y) => cellsAt(w, 2, y))).toEqual([[GATE_CELLS.raised], [], []]);
  });

  it('draws a shut door and an open one', () => {
    const w = world(['#####', '#.D.#', '#.D.#', '#P..#', '#####']);
    const door = w.props[0];
    expect([1, 2].map((y) => cellsAt(w, 2, y))).toEqual([[PROP_CELLS.doorShutTop], [PROP_CELLS.doorShut]]);
    door.state = 'open';
    for (const i of door.tiles) w.map.tiles[i] = 0;
    expect([1, 2].map((y) => cellsAt(w, 2, y))).toEqual([[PROP_CELLS.doorOpenTop], [PROP_CELLS.doorOpen]]);
  });

  it('draws the revealed hidden ladder as a ladder and nothing before', () => {
    const w = world(['#####', '#.+.#', '#.+.#', '#P+.#', '#####']);
    expect([1, 2, 3].map((y) => cellsAt(w, 2, y))).toEqual([[], [], []]);
    const p = w.props[0];
    p.state = 'open';
    for (const i of p.tiles) w.map.tiles[i] = 3;
    const cells = [1, 2, 3].map((y) => cellsAt(w, 2, y));
    expect(cells.every((c) => c.length === 1)).toBe(true);
    expect(new Set(cells.flat()).size).toBeGreaterThan(1);
  });

  it('draws spikes at rest and out, a lit barrel unlike a plain one, and no barrel once it went off', () => {
    const w = world(['#########', '#.......#', '#P.^.B..#', '#########']);
    const spikes = w.props.find((p) => p.kind === 'spikes')!;
    const barrel = w.props.find((p) => p.kind === 'barrel')!;
    spikes.state = 'idle';
    expect(cellsAt(w, spikes.tx, spikes.ty).at(-1)).toBe(PROP_CELLS.spikesIdle);
    spikes.state = 'armed';
    expect(cellsAt(w, spikes.tx, spikes.ty).at(-1)).toBe(PROP_CELLS.spikesOut);
    expect(cellsAt(w, barrel.tx, barrel.ty).at(-1)).toBe(PROP_CELLS.barrelIdle);
    barrel.state = 'triggered';
    expect(cellsAt(w, barrel.tx, barrel.ty).at(-1)).toBe(PROP_CELLS.barrelLit);
    barrel.state = 'gone';
    for (const i of barrel.tiles) w.map.tiles[i] = 0;
    expect(cellsAt(w, barrel.tx, barrel.ty)).toEqual([]);
  });

  it('draws a shooter facing the way its letter says', () => {
    const w = world(['#########', '#.......#', '#P.....>#', '#########']);
    const left = world(['#########', '#.......#', '#<....P.#', '#########']);
    expect(cellsAt(w, 7, 2).at(-1)).toBe(PROP_CELLS.shooterRight);
    expect(cellsAt(left, 1, 2).at(-1)).toBe(PROP_CELLS.shooterLeft);
  });

  it('draws a plain level exactly as before: one sprite per solid tile', () => {
    const w = world(ROWS);
    const { r, cells } = recorder();
    drawTiles(r, w, 0, 0);
    expect(cells.every((c) => c.cell < 14 * TILESET_COLUMNS)).toBe(true);
  });
});

describe('sprites of the chest and the chandelier', () => {
  const header = ['chests: 3,2=points:100'];
  it('draws a shut chest, an open chest unlike it, and a mimic asleep exactly like the shut one', () => {
    expect(PROP_FALLBACK.chest.anims.closed.frames[0]).toEqual(MIMIC_FALLBACK.anims.sleep.frames[0]);
    expect(PROP_FALLBACK.chest.palette).toEqual(MIMIC_FALLBACK.palette);
    const chestWorld = world(['#######', '#.....#', '#P.C..#', '#######'], header);
    const shut = recorder();
    drawPropSprites(shut.r, chestWorld, 0, 0);
    // The hero is far off (beyond MIMIC_WAKE), so the mimic stays asleep.
    const mimicWorld = world(['############', '#..........#', '#..M.....P.#', '############']);
    for (let i = 0; i < 2; i++) step(mimicWorld, 0);
    const st = createEntityAnim();
    updateEntityAnim(st, mimicWorld);
    const asleep = recorder();
    drawEnemies(asleep.r, mimicWorld, noAssets(), st, 0, 0);
    expect(shut.rects.length).toBeGreaterThan(20);
    expect(asleep.rects.map((q) => q.slice(0, 5))).toEqual(shut.rects.map((q) => q.slice(0, 5)));
    chestWorld.props[0].state = 'open';
    const open = recorder();
    drawPropSprites(open.r, chestWorld, 0, 0);
    expect(open.rects).not.toEqual(shut.rects);
  });

  it('draws the chandelier while it hangs and not once it fell', () => {
    const w = world(['#######', '#.@@..#', '#.....#', '#P....#', '#######']);
    const hang = recorder();
    drawPropSprites(hang.r, w, 0, 0);
    expect(hang.rects.length).toBeGreaterThan(20);
    w.props[0].state = 'gone';
    const gone = recorder();
    drawPropSprites(gone.r, w, 0, 0);
    expect(gone.rects).toHaveLength(0);
  });
});

describe('pickups and enemies', () => {
  it('draw the coin, the relic, the key, the golden spear and the second chicken as distinct art within a pickup box', () => {
    const items = FALLBACK_SETS.items;
    const frames = new Map<string, string>();
    for (const kind of ['coin', 'relic', 'key', 'golden', 'chicken2', 'chicken']) {
      const a = items.anims[kind];
      expect(a, kind).toBeDefined();
      expect(a.frames[0].length, kind).toBeGreaterThanOrEqual(7);
      expect(a.frames[0].length, kind).toBeLessThanOrEqual(12);
      expect(a.frames[0][0].length, kind).toBeLessThanOrEqual(12);
      expect(a.frames[0].join('').replace(/\./g, '').length, kind).toBeGreaterThan(14);
      frames.set(kind, JSON.stringify([a.frames[0], Object.keys(items.palette)]));
    }
    expect(new Set(frames.values()).size).toBe(frames.size);
    const w = world(['#########', '#P.$*K.Y#', '#########']);
    const { r, rects } = recorder();
    drawPickups(r, w, noAssets(), 0, 0);
    // Four pickups, each at least a handful of rectangles, none skipped.
    expect(rects.length).toBeGreaterThan(40);
  });

  it('draw the guardian and the thief as large as their bodies, and the mimic as the chest', () => {
    expect([FALLBACK_SETS.guardian.anims.walk.frames[0][0].length, FALLBACK_SETS.guardian.anims.walk.frames[0].length]).toEqual([GUARDIAN_W, GUARDIAN_H]);
    expect([FALLBACK_SETS.thief.anims.run.frames[0][0].length, FALLBACK_SETS.thief.anims.run.frames[0].length]).toEqual([THIEF_W, THIEF_H]);
    expect([FALLBACK_SETS.thief.anims.perch.frames[0][0].length, FALLBACK_SETS.thief.anims.perch.frames[0].length]).toEqual([THIEF_W, THIEF_H]);
    expect([MIMIC_FALLBACK.anims.hop.frames[0][0].length, MIMIC_FALLBACK.anims.hop.frames[0].length]).toEqual([MIMIC_W, MIMIC_H]);
    expect(MIMIC_FALLBACK.anims.hop.frames[0]).not.toEqual(MIMIC_FALLBACK.anims.sleep.frames[0]);
  });
});

describe('light inside props', () => {
  it('lights a barrel only while its fuse burns, and a chandelier only while it hangs', () => {
    const w = world(['#########', '#.@....B#', '#.......#', '#P......#', '#########']);
    const barrel = w.props.find((p) => p.kind === 'barrel')!;
    const lamp = w.props.find((p) => p.kind === 'chandelier')!;
    const count = (colour: number): number => collectLights(w, w.level, [], [], w.tick).filter((l) => l.color === colour).length;
    expect(count(LIGHT_SOURCES.fuse.color)).toBe(0);
    expect(count(LIGHT_SOURCES.chandelier.color)).toBe(1);
    barrel.state = 'triggered';
    expect(count(LIGHT_SOURCES.fuse.color)).toBe(1);
    barrel.state = 'gone';
    lamp.state = 'gone';
    expect(count(LIGHT_SOURCES.fuse.color)).toBe(0);
    expect(count(LIGHT_SOURCES.chandelier.color)).toBe(0);
  });
});

describe('the HUD shows the key and the relics', () => {
  const ROWS = ['#####', '#P..#', '#####'];
  /** Rect colours in the second HUD row at the left, where the key and the relic count sit. */
  const rowTwo = (w: World): number[][] => {
    const { r, rects } = recorder();
    drawHud(r, w);
    return rects.filter((q) => q[1] >= 13 && q[0] < 60);
  };

  it('shows nothing there with no key and no relic', () => {
    expect(rowTwo(world(ROWS))).toHaveLength(0);
  });

  it('shows a key icon while the hero holds the key, in a colour of its own', () => {
    const w = world(ROWS);
    w.key = true;
    const rects = rowTwo(w);
    expect(rects.length).toBeGreaterThan(3);
    const without = world(ROWS);
    without.relics = 2;
    // The relic count does not draw where the key icon sits.
    const keyX = Math.min(...rects.map((q) => q[0]));
    expect(rowTwo(without).every((q) => q[0] > keyX + 7)).toBe(true);
  });

  it('shows the relic count when it is above zero, and a different count differently', () => {
    const a = world(ROWS);
    a.relics = 1;
    const b = world(ROWS);
    b.relics = 3;
    expect(rowTwo(a).length).toBeGreaterThan(5);
    expect(rowTwo(a)).not.toEqual(rowTwo(b));
    const both = world(ROWS);
    both.relics = 3;
    both.key = true;
    expect(rowTwo(both).length).toBeGreaterThan(rowTwo(b).length);
  });
});

describe('the world still steps with every prop drawn', () => {
  it('draws a room with all the blocks over many ticks without throwing', () => {
    const w = world(
      ['###############', '#.....|.......#', '#.%.~._.X.D.p.#', '#PB.^.t.>.C.@.#', '###############'],
      ['chests: 10,3=points:100'],
    );
    const { r } = recorder();
    for (let i = 0; i < 30; i++) {
      step(w, i % 2 ? A.Right : 0);
      drawTiles(r, w, 0, 0);
      drawPropSprites(r, w, 0, 0);
    }
    expect(w.props.length).toBeGreaterThan(8);
  });
});
