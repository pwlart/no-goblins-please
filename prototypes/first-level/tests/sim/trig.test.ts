import { describe, expect, it } from 'vitest';
import { isin, SIN64 } from '../../src/sim/trig';

describe('trig table', () => {
  it('has the quarter points of a sine wave scaled to 256', () => {
    expect(SIN64.length).toBe(64);
    expect(SIN64[0]).toBe(0);
    expect(SIN64[16]).toBe(256);
    expect(SIN64[32]).toBe(0);
    expect(SIN64[48]).toBe(-256);
  });

  it('is antisymmetric over the half turn', () => {
    for (let i = 0; i < 32; i++) expect(SIN64[i + 32]).toBe(0 - SIN64[i]);
  });

  it('wraps the phase with & 63, also for negative phases', () => {
    expect(isin(64 + 16)).toBe(256);
    expect(isin(-16)).toBe(-256);
    expect(isin(5)).toBe(SIN64[5]);
  });
});
