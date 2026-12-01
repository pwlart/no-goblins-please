import { expect, test } from '@playwright/test';
import { openLab } from './helpers';

/** Colours of the greybox boxes of enemies, boss, pickups and projectiles (0xRRGGBB). */
const BOX_COLOURS = new Set([
  0x6f8f6a, 0x7a5a8c, 0x4a8a8c, 0xd05a5a, 0x6a5a40, 0xc07a30, 0x4a2f3a, 0xff6a3a, 0xf0d060, 0xf0e040,
]);
/** Colours of the level boxes: backdrop, solid tiles, one-way surfaces, rungs and the hero boxes. */
const LEVEL_COLOURS = new Set([0x0b0e1a, 0x3a3f55, 0x6b7394, 0x8a6a3a, 0xc8ccd8, 0xe8d2b0]);

interface Layer {
  w: number;
  h: number;
  data: number[];
}

/** Pixels right of the hero's start area, by 0xRRGGBB colour. */
function colours(layer: Layer): Map<number, number> {
  const m = new Map<number, number>();
  for (let y = 0; y < layer.h; y++) {
    for (let x = 48; x < layer.w; x++) {
      const i = (y * layer.w + x) * 4;
      if (layer.data[i + 3] !== 255) continue;
      const c = (layer.data[i] << 16) | (layer.data[i + 1] << 8) | layer.data[i + 2];
      m.set(c, (m.get(c) ?? 0) + 1);
    }
  }
  return m;
}

async function drawnAt(page: import('@playwright/test').Page, ticks: number): Promise<Layer> {
  return page.evaluate((n) => {
    window.lab!.step(n);
    window.lab!.render();
    return window.lab!.pixels();
  }, ticks);
}

test('enemies, boss and pickups are sprites, not greybox boxes', async ({ page }) => {
  const errors = await openLab(page, '&level=sprite-test');
  const found = colours(await drawnAt(page, 150));
  let sprite = 0;
  let box = 0;
  for (const [c, n] of found) {
    if (BOX_COLOURS.has(c)) box += n;
    else if (!LEVEL_COLOURS.has(c)) sprite += n;
  }
  // Boss, three pickups and enemies make up thousands of sprite pixels.
  expect(sprite).toBeGreaterThan(1500);
  expect(box).toBe(0);
  expect(errors).toEqual([]);
});

test('?greybox still draws the boxes', async ({ page }) => {
  await openLab(page, '&level=sprite-test&greybox');
  const found = colours(await drawnAt(page, 150));
  for (const c of [0x4a2f3a, 0xf0d060, 0x7a5a8c, 0xc07a30, 0x4a8a8c]) {
    expect(found.get(c) ?? 0, `box colour ${c.toString(16)}`).toBeGreaterThan(20);
  }
});

/** Centroid of the sprite pixels (neither level boxes nor black) right of x >= minX, in layer pixels. */
function centroid(layer: Layer, minX: number): { x: number; y: number; n: number } {
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let y = 0; y < layer.h; y++) {
    for (let x = minX; x < layer.w; x++) {
      const i = (y * layer.w + x) * 4;
      const c = (layer.data[i] << 16) | (layer.data[i + 1] << 8) | layer.data[i + 2];
      if (layer.data[i + 3] !== 255 || LEVEL_COLOURS.has(c)) continue;
      sx += x;
      sy += y;
      n++;
    }
  }
  return { x: sx / n, y: sy / n, n };
}

test('at grid=640 the enemy sprites sit at twice the layer position of the 320 render', async ({ page, browser, browserName }) => {
  // Two lit pages in software GL (SwiftShader): about 10 s alone, close to 30 s beside three other workers.
  test.slow(browserName === 'chromium', 'SwiftShader renders the lit scene on the CPU');
  await openLab(page, '&level=sprite-test');
  const one = centroid(await drawnAt(page, 150), 48);
  const page2 = await browser.newPage();
  await openLab(page2, '&level=sprite-test&grid=640');
  const two = centroid(await drawnAt(page2, 150), 96);
  await page2.close();
  expect(one.n).toBeGreaterThan(1500);
  // The x2 art is drawn from the raw image, so it differs a little in shape: allow a few layer pixels.
  expect(Math.abs(two.x - 2 * one.x)).toBeLessThan(6);
  expect(Math.abs(two.y - 2 * one.y)).toBeLessThan(6);
  expect(two.n).toBeGreaterThan(3 * one.n);
});
