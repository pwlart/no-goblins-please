import { describe, expect, it } from 'vitest';
import { noAssets } from '../../src/render/assets';
import { createStatueMemory, decorFor, drawDecor, fireflyPositions, statueLook, updateStatues, windowLit, type Decor } from '../../src/render/decor';
import type { Renderer, Tex } from '../../src/render/gl';
import { drawTiles } from '../../src/render/tiles';
import { parseLevel, T } from '../../src/sim/level';
import { createWorld, type World } from '../../src/sim/world';

/** The render-only places: false wall, statue, picture window, fireflies (the dark rooms are in light.test.ts). */

interface Recording {
  r: Renderer;
  rects: [number, number, number, number, number][];
  cells: { x: number; y: number; sx: number; sy: number }[];
}

function recorder(density: 1 | 2 = 1): Recording {
  const rects: Recording['rects'] = [];
  const cells: Recording['cells'] = [];
  const r = {
    density,
    grid: { w: 320 * density, h: 180 * density },
    view: { w: 320, h: 180 },
    createTexture: (img: ImageData): Tex => ({ tex: {} as WebGLTexture, w: img.width, h: img.height }),
    sprite: (_t: Tex, sx: number, sy: number, _sw: number, _sh: number, x: number, y: number) => cells.push({ x, y, sx, sy }),
    rect: (x: number, y: number, w: number, h: number, c: number) => rects.push([x, y, w, h, c]),
  } as unknown as Renderer;
  return { r, rects, cells };
}

const placeWorld = (rows: string[]): World => createWorld(parseLevel(['zones: cloister:0', '---', ...rows].join('\n')), 1, { jumpMode: 'fixed' });

describe('the false wall', () => {
  const tileCells = (rows: string[]): Recording['cells'] => {
    const rec = recorder();
    drawTiles(rec.r, placeWorld(rows), 0, 0);
    return rec.cells;
  };

  it('looks like the wall next to it, and is not solid', () => {
    const real = ['########', '#......#', '#P.....#', '#...####', '########'];
    const fake = ['########', '#......#', '#P.....#', '#...w###', '########'];
    expect(tileCells(fake)).toEqual(tileCells(real));
    const w = placeWorld(fake);
    expect(w.level.tiles[3 * 8 + 4]).toBe(T.Empty);
    expect(w.level.decor.some((m) => m.kind === 'w')).toBe(true);
    expect(w.level.entities.some((e) => e.kind === 'w')).toBe(false);
  });
});

describe('the statue', () => {
  // The statue stands at column 10; a cracked wall lies to its right at column 20.
  const plain = parseLevel(['zones: cloister:0', '---', '#'.repeat(30), '.'.repeat(30), '.'.repeat(10) + 'm' + '.'.repeat(19), '#'.repeat(30)].join('\n'));
  const cracked = parseLevel(
    ['zones: cloister:0', '---', '#'.repeat(30), '.'.repeat(20) + '%' + '.'.repeat(9), '.'.repeat(10) + 'm' + '.'.repeat(19), '#'.repeat(30)].join('\n'),
  );
  const hero = (tx: number, facing: 1 | -1): { x: number; facing: 1 | -1 } => ({ x: tx * 16 + 8, facing });
  const statues = decorFor(cracked);
  const [s] = statues.filter((o) => o.kind === 'statue');
  const feed = (mem: ReturnType<typeof createStatueMemory>, tx: number, facing: 1 | -1): void => updateStatues(mem, statues, cracked, hero(tx, facing));

  it('is a render-only letter with its own decor', () => {
    const d = decorFor(plain).filter((o) => o.kind === 'statue');
    expect(d).toHaveLength(1);
    expect(d[0].x).toBe(10 * 16 + 8);
    expect(plain.entities.some((e) => e.kind === 'm')).toBe(false);
  });

  it('turns when the hero walks away from it, and the third time points at the cracked wall', () => {
    const mem = createStatueMemory();
    const look = (): { facing: number; pointing: boolean; turns: number } => statueLook(mem, s);
    feed(mem, 4, 1);
    expect(look()).toEqual({ facing: 1, pointing: false, turns: 0 });
    // The hero's back is towards the statue (it faces left, the statue is on its right): the statue turns to look at it.
    feed(mem, 4, -1);
    expect(look()).toEqual({ facing: -1, pointing: false, turns: 1 });
    // Staying so does not count again.
    feed(mem, 4, -1);
    expect(look().turns).toBe(1);
    // Facing it turns the statue back.
    feed(mem, 4, 1);
    expect(look()).toEqual({ facing: 1, pointing: false, turns: 1 });
    feed(mem, 4, -1);
    expect(look().turns).toBe(2);
    feed(mem, 4, 1);
    feed(mem, 4, -1);
    // The third time it points at the cracked wall (to its right) and stays so.
    expect(look()).toEqual({ facing: 1, pointing: true, turns: 3 });
    feed(mem, 4, 1);
    feed(mem, 4, -1);
    expect(look()).toEqual({ facing: 1, pointing: true, turns: 3 });
  });

  it('does not turn for a hero far away, or one whose face is towards it', () => {
    const mem = createStatueMemory();
    feed(mem, 29, 1);
    expect(statueLook(mem, s).turns).toBe(0);
    // Standing right of it and facing left is facing the statue.
    feed(mem, 14, -1);
    expect(statueLook(mem, s).turns).toBe(0);
    // Facing right, away from it: the statue turns round to the hero (on its right, where it already looks).
    feed(mem, 14, 1);
    expect(statueLook(mem, s)).toEqual({ facing: 1, pointing: false, turns: 1 });
  });

  it('draws it differently when it points', () => {
    const draw = (pointing: boolean): string => {
      const mem = createStatueMemory();
      if (pointing) for (let i = 0; i < 3; i++) for (const f of [1, -1] as const) feed(mem, 4, f);
      const rec = recorder();
      drawDecor(rec.r, cracked, noAssets(1), [s], 0, 0, 0, mem);
      return JSON.stringify(rec.rects);
    };
    expect(draw(true)).not.toBe(draw(false));
    expect(draw(false).length).toBeGreaterThan(10);
  });
});

describe('the picture window', () => {
  const level = parseLevel(['zones: cloister:0', '---', '#'.repeat(40), '.'.repeat(10) + 'q' + '.'.repeat(29), '.'.repeat(40), '#'.repeat(40)].join('\n'));
  const win = decorFor(level).find((o) => o.kind === 'window')!;
  const torchAt = (dx: number): Decor => ({
    kind: 'torch',
    x: win.x + dx,
    y: win.y,
    variant: 0,
    flip: false,
    light: { radius: 112, color: 0xff9c20, intensity: 1.9, flicker: 0.25 },
  });

  it('is lit only by a torch or candle that reaches it', () => {
    expect(windowLit(win, [])).toBe(false);
    expect(windowLit(win, [torchAt(40)])).toBe(true);
    expect(windowLit(win, [torchAt(300)])).toBe(false);
    expect(windowLit(win, [{ ...torchAt(40), kind: 'grave' }])).toBe(false);
  });

  it('shows its picture only in torchlight: the same frame, more colours', () => {
    const colours = (decor: Decor[]): number => {
      const rec = recorder();
      drawDecor(rec.r, level, noAssets(1), decor, 0, 0, 0);
      return new Set(rec.rects.map((q) => q[4])).size;
    };
    const dark = colours([win]);
    const lit = colours([win, torchAt(40)]);
    expect(dark).toBeGreaterThan(1);
    expect(lit).toBeGreaterThan(dark + 2);
  });
});

describe('the fireflies', () => {
  const level = parseLevel(['zones: gate:0', '---', '#'.repeat(20), '.'.repeat(10) + 'z' + '.'.repeat(9), '.'.repeat(20), '#'.repeat(20)].join('\n'));
  const fl = decorFor(level).find((o) => o.kind === 'fireflies')!;

  it('keeps a few flies near its tile that drift deterministically', () => {
    const a = fireflyPositions(fl, 100);
    expect(a.length).toBeGreaterThanOrEqual(3);
    expect(fireflyPositions(fl, 100)).toEqual(a);
    expect(fireflyPositions(fl, 160)).not.toEqual(a);
    for (let tick = 0; tick < 600; tick += 7) {
      for (const f of fireflyPositions(fl, tick)) {
        expect(Math.abs(f.x - fl.x)).toBeLessThanOrEqual(32);
        expect(Math.abs(f.y - fl.y)).toBeLessThanOrEqual(24);
      }
    }
  });

  it('blinks: some ticks show a fly, some hide it', () => {
    const shown = new Set<number>();
    for (let tick = 0; tick < 300; tick++) shown.add(fireflyPositions(fl, tick).filter((f) => f.glow).length);
    expect(shown.size).toBeGreaterThan(1);
  });

  it('draws small glowing dots as rects', () => {
    let drawn = 0;
    for (let tick = 0; tick < 120; tick += 3) {
      const rec = recorder();
      drawDecor(rec.r, level, noAssets(1), [fl], 0, 0, tick);
      drawn += rec.rects.length;
      for (const q of rec.rects) expect(q[2] * q[3]).toBeLessThanOrEqual(4);
    }
    expect(drawn).toBeGreaterThan(10);
  });
});
