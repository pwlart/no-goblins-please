import { describe, expect, it } from 'vitest';
import { ARRIVAL_TICKS, arrivalHeroHidden, arrivalLevel } from '../../src/render/arrival';

describe('the hero arrives in a flash', () => {
  it('starts white and clears over 30 ticks', () => {
    expect(arrivalLevel(0)).toBe(1);
    expect(arrivalLevel(30)).toBe(0);
    expect(ARRIVAL_TICKS).toBe(30);
    for (let a = 1; a <= 30; a++) expect(arrivalLevel(a)).toBeLessThan(arrivalLevel(a - 1));
    expect(arrivalLevel(500)).toBe(0);
  });

  it('skips the hero sprite for the first 8 ticks only', () => {
    for (let a = 0; a < 8; a++) expect(arrivalHeroHidden(a)).toBe(true);
    expect(arrivalHeroHidden(8)).toBe(false);
    expect(arrivalHeroHidden(100)).toBe(false);
    expect(arrivalHeroHidden(undefined)).toBe(false);
  });
});
