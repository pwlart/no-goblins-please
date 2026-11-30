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
