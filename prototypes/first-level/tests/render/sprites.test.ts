import { describe, expect, it } from 'vitest';
import { animFrame, frameRect, parseSheetMeta, type SheetMeta } from '../../src/render/sprites';

const META: SheetMeta = {
  cell: [48, 48],
  anchor: [24, 46],
  grid: { columns: 8, rows: 4 },
  animations: {},
};

describe('frameRect', () => {
  it('counts cells left to right, top to bottom in an 8 x 4 grid', () => {
    expect(frameRect(META, 0)).toEqual({ sx: 0, sy: 0 });
    expect(frameRect(META, 7)).toEqual({ sx: 7 * 48, sy: 0 });
    expect(frameRect(META, 8)).toEqual({ sx: 0, sy: 48 });
    expect(frameRect(META, 21)).toEqual({ sx: 5 * 48, sy: 2 * 48 });
    expect(frameRect(META, 31)).toEqual({ sx: 7 * 48, sy: 3 * 48 });
  });
});

describe('animFrame', () => {
  const loop = { frames: [10, 11, 12], fps: 12, loop: true };
  const once = { frames: [20, 21, 22], fps: 12, loop: false };

  it('advances one frame every 60 / fps ticks (5 ticks at 12 fps)', () => {
    expect(animFrame(loop, 0)).toBe(10);
    expect(animFrame(loop, 4)).toBe(10);
    expect(animFrame(loop, 5)).toBe(11);
    expect(animFrame(loop, 9)).toBe(11);
    expect(animFrame(loop, 10)).toBe(12);
  });

  it('wraps a looping animation', () => {
    expect(animFrame(loop, 14)).toBe(12);
    expect(animFrame(loop, 15)).toBe(10);
    expect(animFrame(loop, 15 * 7 + 5)).toBe(11);
  });

  it('holds the last frame of a non-looping animation', () => {
    expect(animFrame(once, 10)).toBe(22);
    expect(animFrame(once, 15)).toBe(22);
    expect(animFrame(once, 100000)).toBe(22);
  });

  it('handles slow fps and a single frame', () => {
    const slow = { frames: [1, 2], fps: 1, loop: true };
    expect(animFrame(slow, 59)).toBe(1);
    expect(animFrame(slow, 60)).toBe(2);
    expect(animFrame(slow, 120)).toBe(1);
    expect(animFrame({ frames: [5], fps: 1, loop: false }, 500)).toBe(5);
  });
});

describe('parseSheetMeta', () => {
  const file = {
    cell: { x1: [48, 48], x2: [96, 96] },
    anchor: { x1: [24, 46], x2: [48, 92] },
    grid: { columns: 8, rows: 4 },
    variants: { armour: 'hero-armour' },
    animations: { idle: { frames: [8, 9], fps: 6, loop: true, spawnFrame: 1 } },
    weakSpot: { x1: [5, -58], x2: [11, -114] },
    notes: ['ignored'],
  };

  it('picks the values of the density and ignores extra keys', () => {
    const m1 = parseSheetMeta(file, 1);
    expect(m1?.cell).toEqual([48, 48]);
    expect(m1?.anchor).toEqual([24, 46]);
    expect(m1?.grid).toEqual({ columns: 8, rows: 4 });
    expect(m1?.animations.idle).toMatchObject({ frames: [8, 9], fps: 6, loop: true });
    expect(parseSheetMeta(file, 2)?.cell).toEqual([96, 96]);
    expect(parseSheetMeta(file, 2)?.anchor).toEqual([48, 92]);
  });

  it('returns undefined for something that is not a sheet description', () => {
    expect(parseSheetMeta(null, 1)).toBeUndefined();
    expect(parseSheetMeta({ cell: 3 }, 1)).toBeUndefined();
    expect(parseSheetMeta({ ...file, grid: undefined }, 1)).toBeUndefined();
  });
});
