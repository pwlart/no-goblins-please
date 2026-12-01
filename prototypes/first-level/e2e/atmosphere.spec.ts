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
  const [once, again] = await page.evaluate(() => {
    const hash = (): number => {
      window.lab!.render();
      return window.lab!.canvas().hash;
    };
    return [hash(), hash()];
  });
  // Drawing the same tick again gives the same picture. Two later frames are compared: ANGLE's D3D11
  // backend (Firefox and WebKit on Windows) draws the first lit frame of this scene one bit off in a
  // single pixel, from the same GL calls, buffers and uniforms.
  expect(again).toBe(once);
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

test('fog and moonbeams lie behind the playfield: tiles reach the canvas under one flat light, the sky is veiled', async ({ page }) => {
  // Without post-processing: the canvas is the layers under one flat light, which is what is measured.
  const errors = await openLab(page, `${LEVEL}&norain&nopost`);
  // The dry cloister at the start: the moon, the mid layer's arches, and the level's left wall
  // (tile column 0, world x 0 to 15), all above the ground mist.
  const { world, wall, wallPoints, sky, skyPoints } = await page.evaluate(() => {
    const lab = window.lab!;
    lab.renderAt(0, 12, 'all');
    const wallPoints: [number, number][] = [];
    for (let y = 2; y < 130; y += 4) for (let x = 1; x < 15; x += 3) wallPoints.push([x, y]);
    const skyPoints: [number, number][] = [];
    for (let y = 2; y < 100; y += 3) for (let x = 20; x < 320; x += 3) skyPoints.push([x, y]);
    return { world: lab.pixels(), wall: lab.canvasAt(wallPoints), wallPoints, sky: lab.canvasAt(skyPoints), skyPoints };
  });
  const at = (x: number, y: number): number[] => world.data.slice((y * world.w + x) * 4, (y * world.w + x) * 4 + 3);
  // No fog's noise over the wall: every pixel reaches the canvas as the layer holds it times one
  // light, the zone's dim, cold ambient (no torch in this room).
  const gain = [0, 1, 2].map((c) => {
    let lit = 0;
    let layer = 0;
    wallPoints.forEach(([x, y], i) => {
      lit += wall[i][c];
      layer += at(x, y)[c];
    });
    return lit / layer;
  });
  wallPoints.forEach(([x, y], i) => {
    const tile = at(x, y);
    for (let c = 0; c < 3; c++) expect(Math.abs(wall[i][c] - tile[c] * gain[c]), `wall at ${x}, ${y}`).toBeLessThanOrEqual(2);
  });
  for (let c = 0; c < 3; c++) expect(gain[c]).toBeLessThan(1);
  expect(gain[2]).toBeGreaterThan(gain[0]);
  // The sky and the background behind the playfield are lighter on the canvas than in the layers.
  let layers = 0;
  let canvas = 0;
  skyPoints.forEach(([x, y], i) => {
    layers += at(x, y).reduce((s, v) => s + v, 0);
    canvas += sky[i][0] + sky[i][1] + sky[i][2];
  });
  expect(canvas).toBeGreaterThan(layers * 1.05);
  expect(errors).toEqual([]);
});

test('the quality can change at run time', async ({ page }) => {
  const errors = await openLab(page, `${LEVEL}&norain`);
  const [high, low, highAgain] = await page.evaluate(() => {
    const lab = window.lab!;
    const draw = (): number => {
      lab.renderAt(0, 12, 'all');
      return lab.canvas().hash;
    };
    const first = draw();
    lab.setQuality('low');
    const second = draw();
    lab.setQuality('high');
    return [first, second, draw()];
  });
  // Low drops the moonbeams and the third fog layer; back on High the frame is the same again.
  expect(low).not.toBe(high);
  expect(highAgain).toBe(high);
  expect(errors).toEqual([]);
});
