import { expect, test, type Page } from '@playwright/test';
import { openLab } from './helpers';

/**
 * `levels/weather-test.txt`: a dry cloister, then cliff and bridge with rain from column 24. The hero
 * starts on the bridge at column 48; a Hollow rises at tick 39 and breaks his armour at tick 248.
 */
const LEVEL = '&level=weather-test';

/** Steps `ticks`, draws, and digests the canvas in the same task (the drawing buffer is not kept). */
async function drawn(page: Page, ticks: number): Promise<{ mean: number; hash: number; particles: number }> {
  return page.evaluate((n) => {
    window.lab!.step(n);
    window.lab!.render();
    const c = window.lab!.canvas();
    return { mean: c.mean, hash: c.hash, particles: window.lab!.fx().particles };
  }, ticks);
}

test('rain streaks change the canvas in a rain zone; ?norain draws none', async ({ page }) => {
  const errors = await openLab(page, LEVEL);
  const wet = await drawn(page, 30);
  const again = await page.evaluate(() => {
    window.lab!.render();
    return window.lab!.canvas().hash;
  });
  // Drawing the same tick twice gives the same picture.
  expect(again).toBe(wet.hash);
  expect(errors).toEqual([]);

  const dryErrors = await openLab(page, `${LEVEL}&norain`);
  const dry = await drawn(page, 30);
  expect(dry.hash).not.toBe(wet.hash);
  // The streaks add light.
  expect(wet.mean).toBeGreaterThan(dry.mean);
  expect(dryErrors).toEqual([]);
});

test('the armour bursts into particles, and every quality draws without errors', async ({ page }) => {
  for (const quality of ['high', 'standard', 'low']) {
    const errors = await openLab(page, `${LEVEL}&quality=${quality}`);
    const before = await drawn(page, 247);
    const after = await drawn(page, 2);
    expect(after.particles, quality).toBeGreaterThanOrEqual(before.particles + 12);
    expect(errors, quality).toEqual([]);
  }
});
