import { describe, expect, it } from 'vitest';
import { SUB, px, toPx } from '../../src/sim/fixed';
import { createRng, nextInt, nextU32 } from '../../src/sim/rng';
import { Hasher } from '../../src/sim/hash';

describe('fixed', () => {
  it('converts pixels to sub-units and back', () => {
    expect(SUB).toBe(256);
    expect(px(1.5)).toBe(384);
    expect(toPx(384)).toBe(1);
    expect(toPx(-1)).toBe(-1);
  });
});

describe('rng', () => {
  it('starts xorshift32 from seed 1 with 270369', () => {
    expect(nextU32(createRng(1))).toBe(270369);
  });
  it('turns seed 0 into 1', () => {
    expect(nextU32(createRng(0))).toBe(270369);
  });
  it('is deterministic for equal seeds', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 1000; i++) expect(nextU32(a)).toBe(nextU32(b));
  });
  it('yields integers in [0, 2^32)', () => {
    const r = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const v = nextU32(r);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(2 ** 32);
    }
  });
  it('keeps nextInt within [0, n)', () => {
    const r = createRng(3);
    for (let i = 0; i < 1000; i++) {
      const v = nextInt(r, 6);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
    }
  });
});

describe('hasher', () => {
  const hash = (xs: number[]) => {
    const h = new Hasher();
    for (const x of xs) h.add(x);
    return h.get();
  };
  it('is stable and order sensitive', () => {
    expect(hash([1, 2, 3])).toBe(hash([1, 2, 3]));
    expect(hash([1, 2, 3])).not.toBe(hash([3, 2, 1]));
  });
  it('returns the FNV-1a offset basis when empty', () => {
    expect(hash([])).toBe(0x811c9dc5);
  });
  it('matches FNV-1a over little-endian bytes', () => {
    // single value 0 -> four zero bytes
    let h = 0x811c9dc5;
    for (let i = 0; i < 4; i++) h = Math.imul(h ^ 0, 0x01000193) >>> 0;
    expect(hash([0])).toBe(h);
  });
});
