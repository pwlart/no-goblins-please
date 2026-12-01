import { describe, expect, it } from 'vitest';
import { crimsonCape } from '../../src/render/assets';

const run = (...px: number[]): number[] => {
  const d = new Uint8ClampedArray(px);
  crimsonCape(d);
  return Array.from(d);
};

describe('crimsonCape', () => {
  it('takes the blue out of the cape pinks, so they read crimson', () => {
    const [r, g, b, a] = run(211, 52, 81, 255);
    expect(a).toBe(255);
    expect(r).toBeGreaterThan(180);
    expect(b).toBeLessThan(g);
    expect(run(218, 55, 98, 255)[2]).toBeLessThan(55);
  });
  it('leaves brown, skin, steel, transparent pixels and the dark cape lining in their hue', () => {
    expect(run(100, 54, 48, 255)).toEqual([100, 54, 48, 255]);
    expect(run(230, 175, 150, 255)).toEqual([230, 175, 150, 255]);
    expect(run(120, 130, 170, 255)).toEqual([120, 130, 170, 255]);
    expect(run(211, 52, 81, 0)).toEqual([211, 52, 81, 0]);
  });
  it('keeps the shading order of the cape: lighter stays lighter', () => {
    const light = run(211, 52, 81, 255);
    const dark = run(78, 18, 41, 255);
    expect(light[0]).toBeGreaterThan(dark[0]);
  });
});
