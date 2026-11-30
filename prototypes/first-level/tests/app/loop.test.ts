import { describe, expect, it } from 'vitest';
import { FixedLoop } from '../../src/app/loop';

describe('FixedLoop', () => {
  it('runs one step for a 60 Hz frame', () => {
    let n = 0;
    const loop = new FixedLoop(() => n++);
    expect(loop.advance(16.67)).toBe(1);
    expect(n).toBe(1);
  });

  it('runs one step over three 144 Hz frames, with alpha growing in between', () => {
    let n = 0;
    const loop = new FixedLoop(() => n++);
    const frame = 1000 / 144;
    expect(loop.advance(frame)).toBe(0);
    const a1 = loop.alpha;
    expect(loop.advance(frame)).toBe(0);
    const a2 = loop.alpha;
    expect(a1).toBeGreaterThan(0);
    expect(a2).toBeGreaterThan(a1);
    expect(loop.advance(frame)).toBe(1);
    expect(n).toBe(1);
    expect(loop.alpha).toBeGreaterThanOrEqual(0);
    expect(loop.alpha).toBeLessThan(1);
  });

  it('runs 60 steps for 60 frames of 1000/60 ms', () => {
    let n = 0;
    const loop = new FixedLoop(() => n++);
    for (let i = 0; i < 60; i++) loop.advance(1000 / 60);
    expect(n).toBe(60);
  });

  it('caps a long pause at maxSteps and drops the rest', () => {
    let n = 0;
    const loop = new FixedLoop(() => n++);
    expect(loop.advance(10000)).toBe(5);
    expect(n).toBe(5);
    expect(loop.alpha).toBeGreaterThanOrEqual(0);
    expect(loop.alpha).toBeLessThan(1);
    // Nothing is owed from the pause: a small frame runs no catch-up steps.
    expect(loop.advance(1)).toBe(0);
  });
});
