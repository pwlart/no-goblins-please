import { describe, expect, it } from 'vitest';
import {
  createFigureMemory,
  drawFarFigures,
  drawFigure,
  GIANT_PIXELS,
  peakWatcherFacing,
  shrineThiefAt,
  stepFigureMemory,
  stormGiantAt,
  THIEF_PIXELS,
  WATCHER_PIXELS,
  type Figure,
} from '../../src/render/figures';
import type { Renderer } from '../../src/render/gl';

/** A sample figure: walks right along a line, two frames, gone in the second half of its loop. */
const sample = (tick: number): Figure | null => {
  const t = tick % 200;
  return t < 100 ? { x: 10 + (t >> 1), y: 40, frame: (t >> 3) & 1, flip: false } : null;
};

describe('figures', () => {
  it('a figure is a function of the tick', () => {
    for (const t of [0, 7, 99, 100, 345]) expect(sample(t)).toEqual(sample(t));
    for (const t of [0, 7, 99, 100, 345]) {
      expect(stormGiantAt(t, 1)).toEqual(stormGiantAt(t, 1));
      expect(shrineThiefAt(t, 300)).toEqual(shrineThiefAt(t, 300));
    }
  });

  it('drawFigure draws its pixels on the far layer, mirrored when flipped', () => {
    const rects: number[][] = [];
    const r = { density: 2, rect: (...a: number[]) => rects.push(a) } as unknown as Renderer;
    const pixels = ['##.', '#..'];
    const at = (flip: boolean): number[][] => {
      rects.length = 0;
      drawFigure(r, 0, 0, { x: 5, y: 6, frame: 0, flip }, pixels, 0x808080, 0.5);
      return rects.map((q) => q.slice(0, 2)).sort((p, q) => p[1] - q[1] || p[0] - q[0]);
    };
    // Density 2, figure at (5, 6): column c lands at x = (5 + c) * 2, row k at y = (6 + k) * 2.
    expect(at(false)).toEqual([[10, 12], [12, 12], [10, 14]]);
    expect(at(true)).toEqual([[12, 12], [14, 12], [14, 14]]);
  });

  it('draws nothing at weight 0', () => {
    const rects: number[][] = [];
    const r = { density: 1, rect: (...a: number[]) => rects.push(a) } as unknown as Renderer;
    drawFigure(r, 0, 0, { x: 0, y: 0, frame: 0, flip: false }, ['#'], 0xffffff, 0);
    expect(rects).toHaveLength(0);
  });
});

type Rect = [number, number, number, number, number];
function recorder(density: 1 | 2 = 1): { r: Renderer; rects: Rect[] } {
  const rects: Rect[] = [];
  const r = { density, grid: { w: 320 * density, h: 180 * density }, view: { w: 320, h: 180 }, rect: (...a: Rect) => rects.push(a) } as unknown as Renderer;
  return { r, rects };
}
const IDLE = { restingTicks: 0, stillTicks: 0, shrineX: null };

describe('the shrine thief', () => {
  it('walks only while the hero rests: null before 120 ticks of rest, across the far layer within 600, null afterwards', () => {
    for (const rest of [0, 1, 60, 119]) expect(shrineThiefAt(1000, rest)).toBeNull();
    const first = shrineThiefAt(1000, 120)!;
    expect(first).not.toBeNull();
    let last = first;
    let end = -1;
    for (let rest = 120; rest < 1200; rest++) {
      const f = shrineThiefAt(1000 + rest, rest);
      if (f === null) {
        end = rest;
        break;
      }
      last = f;
    }
    expect(end).toBeGreaterThan(120);
    expect(end - 120).toBeLessThanOrEqual(600);
    // It crosses a good part of one screen (320 px) and then stays gone until the next rest.
    expect(Math.abs(last.x - first.x)).toBeGreaterThan(200);
    for (const rest of [end, end + 1, end + 500, 5000]) expect(shrineThiefAt(1000, rest)).toBeNull();
  });
  it('is a small hunched figure with a sack, at most 10 x 10 pixels, in two walking poses', () => {
    expect(THIEF_PIXELS).toHaveLength(2);
    for (const pose of THIEF_PIXELS) {
      expect(pose.length).toBeLessThanOrEqual(10);
      expect(Math.max(...pose.map((row) => row.length))).toBeLessThanOrEqual(10);
      expect(pose.join('')).toContain('#');
    }
    expect(new Set([0, 16, 32, 48].map((t) => shrineThiefAt(t, 130)!.frame)).size).toBe(2);
  });
});

describe('the storm giant', () => {
  it('shows only in lightning', () => {
    expect(stormGiantAt(100, 0)).toBeNull();
    expect(stormGiantAt(100, 0.49)).toBeNull();
    expect(stormGiantAt(100, 0.5)).not.toBeNull();
    expect(stormGiantAt(100, 1)).not.toBeNull();
  });
  it('is tall, with two stride poses', () => {
    expect(GIANT_PIXELS).toHaveLength(2);
    for (const pose of GIANT_PIXELS) expect(pose.length).toBeGreaterThanOrEqual(24);
    expect(new Set([0, 32, 64, 96].map((t) => stormGiantAt(t, 1)!.frame)).size).toBe(2);
  });
  it('is drawn as a silhouette: one dark body colour (and its rim), nothing else', () => {
    const { r, rects } = recorder();
    drawFarFigures(r, 'storm', 0, 0, 480, 100, 1, IDLE, 1);
    expect(rects.length).toBeGreaterThan(50);
    expect(new Set(rects.map((q) => q[4])).size).toBeLessThanOrEqual(2);
    const counts = new Map<number, number>();
    for (const q of rects) counts.set(q[4], (counts.get(q[4]) ?? 0) + 1);
    const body = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    expect(((body >>> 24) & 0xff) + ((body >>> 16) & 0xff) + ((body >>> 8) & 0xff)).toBeLessThan(120);
  });
  it('is not drawn without lightning', () => {
    const { r, rects } = recorder();
    drawFarFigures(r, 'storm', 0, 0, 480, 100, 1, IDLE, 0);
    expect(rects).toEqual([]);
  });
});

describe('the peak watcher', () => {
  it('turns while the hero stands still: one step every 90 still ticks, 0 to 7', () => {
    expect(peakWatcherFacing(0)).toBe(0);
    expect(peakWatcherFacing(89)).toBe(0);
    expect(peakWatcherFacing(90)).toBe(1);
    expect(peakWatcherFacing(179)).toBe(1);
    expect(peakWatcherFacing(180)).toBe(2);
    expect(peakWatcherFacing(630)).toBe(7);
    expect(peakWatcherFacing(100000)).toBe(7);
  });
  it('resets when the hero moves (the render memory counts still ticks)', () => {
    const m = createFigureMemory();
    for (let t = 0; t <= 200; t++) stepFigureMemory(m, t, 500, null);
    expect(m.stillTicks).toBe(200);
    expect(peakWatcherFacing(m.stillTicks)).toBe(2);
    stepFigureMemory(m, 201, 501, null);
    expect(m.stillTicks).toBe(0);
    expect(peakWatcherFacing(m.stillTicks)).toBe(0);
  });
  it('has eight different poses of a tall statue', () => {
    expect(WATCHER_PIXELS).toHaveLength(8);
    expect(new Set(WATCHER_PIXELS.map((p) => p.join('\n'))).size).toBe(8);
    for (const p of WATCHER_PIXELS) expect(p.length).toBeGreaterThanOrEqual(12);
    // The turn changes the silhouette too, not only the eyes: the head sits further left when it looks away.
    const dark = (p: readonly string[]): string => p.map((row) => row.replace(/o/g, '#')).join('|');
    expect(dark(WATCHER_PIXELS[0])).not.toEqual(dark(WATCHER_PIXELS[4]));
    expect(WATCHER_PIXELS[0].join('')).not.toContain('o');
    expect(WATCHER_PIXELS[7].join('')).toContain('o');
  });
  it('is drawn in the monastery set, and turns with the still ticks', () => {
    const a = recorder();
    const b = recorder();
    drawFarFigures(a.r, 'monastery', 0, 0, 480, 100, 1, { ...IDLE, stillTicks: 0 }, 0);
    drawFarFigures(b.r, 'monastery', 0, 0, 480, 100, 1, { ...IDLE, stillTicks: 400 }, 0);
    expect(a.rects.length).toBeGreaterThan(20);
    expect(b.rects).not.toEqual(a.rects);
  });
});

describe('the render memory', () => {
  it('counts rest only within 3 tiles of the shrine checkpoint, once per tick', () => {
    const m = createFigureMemory();
    stepFigureMemory(m, 0, 1000, 1010);
    for (let t = 1; t <= 150; t++) stepFigureMemory(m, t, 1000, 1010);
    stepFigureMemory(m, 150, 1000, 1010);
    expect(m.restingTicks).toBe(150);
    expect(m.stillTicks).toBe(150);
    // 3 tiles are 48 px: standing 60 px away is no rest.
    const far = createFigureMemory();
    for (let t = 0; t <= 150; t++) stepFigureMemory(far, t, 1000, 1060);
    expect(far.restingTicks).toBe(0);
    expect(far.stillTicks).toBe(150);
    // Walking resets the rest.
    stepFigureMemory(m, 151, 1003, 1010);
    expect(m.restingTicks).toBe(0);
    const none = createFigureMemory();
    for (let t = 0; t <= 20; t++) stepFigureMemory(none, t, 1000, null);
    expect(none.restingTicks).toBe(0);
  });
  it('draws the thief only with rest, on the far layer of the monastery', () => {
    const quiet = recorder();
    const rest = recorder();
    // A shift of 0 shows picture columns 0 to 320; the thief walks across the view of a camera at the checkpoint.
    const shrineX = 160 / 0.15;
    drawFarFigures(quiet.r, 'monastery', 0, 0, 480, 100, 1, { restingTicks: 0, stillTicks: 0, shrineX }, 0);
    drawFarFigures(rest.r, 'monastery', 0, 0, 480, 100, 1, { restingTicks: 300, stillTicks: 0, shrineX }, 0);
    expect(rest.rects.length).toBeGreaterThan(quiet.rects.length);
  });
});
