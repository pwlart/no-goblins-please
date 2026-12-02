import { expect, test, type Page } from '@playwright/test';
import { openLab } from './helpers';

interface Layer {
  w: number;
  h: number;
  data: number[];
}

/** Colours of the greybox boxes and the backdrop: what a tile shows when it has no art. */
const BOX_COLOURS = new Set([0x0b0e1a, 0x3a3f55, 0x6b7394, 0x8a6a3a, 0xc8ccd8, 0xe8d2b0, 0x9aa4b8, 0xb08a50, 0xc0c8d8, 0x8a90a8, 0xd0a040, 0x7a7a8a, 0xc08a30, 0xf0d870]);

/** Distinct colours of the 16 x 16 px tile (`tx`, `ty`) of a layer drawn with the camera at the world's left edge and top. */
function tileColours(layer: Layer, tx: number, ty: number): Set<number> {
  const found = new Set<number>();
  for (let y = ty * 16; y < ty * 16 + 16; y++) {
    for (let x = tx * 16; x < tx * 16 + 16; x++) {
      const i = (y * layer.w + x) * 4;
      if (layer.data[i + 3] !== 255) continue;
      found.add((layer.data[i] << 16) | (layer.data[i + 1] << 8) | layer.data[i + 2]);
    }
  }
  return found;
}

async function room(page: Page, query = ''): Promise<Layer> {
  await openLab(page, `&level=props-test${query}`);
  return page.evaluate(() => {
    window.lab!.step(2);
    window.lab!.renderAt(0, 0, 'all');
    return window.lab!.pixels();
  });
}

test('the new blocks are drawn in the zone palette, not as boxes', async ({ page }) => {
  const errors = await openLab(page, '&level=props-test');
  const layer = await page.evaluate(() => {
    window.lab!.step(2);
    window.lab!.renderAt(0, 0, 'all');
    return window.lab!.pixels();
  });
  // Spikes, barrel, barricade, the slab's shooter and the chest at the foot of the first screen: several shades each.
  for (const [name, tx, ty] of [
    ['spikes', 3, 9],
    ['barrel', 6, 9],
    ['barricade', 8, 9],
    ['shooter', 13, 9],
    ['chest', 19, 9],
  ] as const) {
    const colours = [...tileColours(layer, tx, ty)].filter((c) => !BOX_COLOURS.has(c));
    expect(colours.length, `${name} has art`).toBeGreaterThan(3);
  }
  expect(errors).toEqual([]);
});

test('?greybox still draws the new blocks as boxes', async ({ page }) => {
  const layer = await room(page, '&greybox');
  for (const [tx, ty] of [
    [3, 9],
    [19, 9],
  ]) {
    const colours = [...tileColours(layer, tx, ty)];
    expect(colours.some((c) => c === 0xc0c8d8 || c === 0xc08a30), `box at ${tx},${ty}`).toBe(true);
  }
});

test('the HUD shows the key and the relic count once the hero holds them', async ({ page }) => {
  await openLab(page, '&level=props-test');
  const ui = async (items: { key?: boolean; relics?: number }): Promise<number> =>
    page.evaluate((give) => {
      window.lab!.give(give);
      window.lab!.render();
      const layer = window.lab!.uiPixels();
      // The second HUD row at the top left: y 13 to 24, x 0 to 40.
      let n = 0;
      for (let y = 13; y < 24; y++) for (let x = 0; x < 40; x++) if (layer.data[(y * layer.w + x) * 4 + 3] > 0) n++;
      return n;
    }, items);
  const none = await ui({ key: false, relics: 0 });
  const key = await ui({ key: true, relics: 0 });
  const both = await ui({ key: true, relics: 3 });
  expect(none).toBe(0);
  expect(key).toBeGreaterThan(8);
  expect(both).toBeGreaterThan(key + 20);
});
